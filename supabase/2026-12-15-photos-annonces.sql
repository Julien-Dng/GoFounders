-- Photos du dossier confidentiel des annonces (8 au plus).
-- À exécuter après 2026-12-14-pro-modes-intervention.sql. Relançable.
--
-- Où sont les photos : bucket privé « listing-photos », un dossier par annonce (<id annonce>/<uuid>.jpg).
-- Quelles photos sont montrées : ma_listings.photo_paths, enregistré avec l'annonce. Le fichier envoyé n'est montré aux
-- repreneurs et aux admins qu'une fois dans photo_paths, et toute modification de la liste renvoie l'annonce en
-- relecture (même règle que le texte du dossier).
-- Qui les voit : le propriétaire (tout son dossier), et ceux qui peuvent lire le dossier (get_ma_listing_detail :
-- admins hors brouillon, repreneurs qui ont débloqué), seulement les photos de photo_paths. Jamais les visiteurs.
-- Les photos sont recadrées et réencodées par le site avant l'envoi : les données du fichier (lieu GPS, appareil) ne
-- partent pas.

-- 1. Liste des photos de l'annonce -------------------------------------------------------------------------------
-- Pas de droit de lecture directe : la colonne passe par get_ma_listing_detail et get_my_ma_listings (setof ma_listings).
alter table public.ma_listings add column if not exists photo_paths text[] not null default '{}';

create or replace function public.listing_photo_paths_valid(p_listing uuid, p_paths text[])
returns boolean
language sql
immutable
as $$
  select coalesce(cardinality(p_paths), 0) <= 8
    and not exists (
      select 1 from unnest(coalesce(p_paths, '{}')) path
      where path is null or path !~ ('^' || p_listing::text || '/[0-9a-f-]{36}\.(jpg|webp)$')
    )
    and cardinality(p_paths) = (select count(distinct path) from unnest(p_paths) path);
$$;

alter table public.ma_listings drop constraint if exists ma_listings_photo_paths_valid;
alter table public.ma_listings add constraint ma_listings_photo_paths_valid
  check (public.listing_photo_paths_valid(id, photo_paths));

-- 2. Relecture : une modification des photos renvoie l'annonce en relecture -------------------------------------
-- Reprise de 2026-12-05-annonces-brouillons-corrections.sql, avec photo_paths dans les champs relus.
create or replace function public.enforce_ma_listing_moderation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'active') then
      raise exception 'STATUT_INVALIDE' using detail = 'Une nouvelle annonce est un brouillon ou part en relecture';
    end if;
    new.reviewed_at := null;
    new.moderation_note := null;
    new.withdrawn_by_admin := false;
    new.submitted_at := case when new.status = 'active' then now() end;
    return new;
  end if;

  new.reviewed_at := old.reviewed_at;
  new.moderation_note := old.moderation_note;
  new.withdrawn_by_admin := old.withdrawn_by_admin;
  new.submitted_at := old.submitted_at;

  -- Refusée : plus rien ne se modifie sans la modération.
  if old.status = 'refused' then
    raise exception 'ANNONCE_REFUSEE' using detail = 'Annonce refusée par la modération : contactez l''équipe GoFounders si vous pensez qu''il s''agit d''une erreur';
  end if;

  if new.status is distinct from old.status then
    if new.status in ('refused', 'changes_requested') then
      raise exception 'STATUT_RESERVE_MODERATION' using detail = 'Ce statut est posé par la modération';
    end if;
    if new.status = 'draft' then
      raise exception 'DEJA_ENVOYEE' using detail = 'Une annonce envoyée ne redevient pas un brouillon';
    end if;
    if old.status = 'draft' and new.status <> 'active' then
      raise exception 'STATUT_INVALIDE' using detail = 'Un brouillon s''envoie en relecture ou se supprime';
    end if;
    if old.withdrawn_by_admin and new.status = 'active' then
      raise exception 'Annonce retirée par la modération : contactez l''équipe GoFounders pour la remettre en ligne';
    end if;
    -- Envoi d'un brouillon ou renvoi après corrections : nouvelle relecture.
    if new.status = 'active' and old.status in ('draft', 'changes_requested') then
      new.reviewed_at := null;
      new.submitted_at := now();
      return new;
    end if;
  end if;

  if (new.sector, new.region, new.type, new.revenue, new.margin, new.age, new.price_min, new.price_max,
      new.public_summary, new.public_title, new.sale_reason, new.confidential_description, new.contact_info,
      new.revenue_year, new.revenue_history, new.included_assets, new.monthly_visitors, new.acquisition_channels,
      new.team_size, new.owner_hours_per_week, new.growth_notes, new.photo_paths)
     is distinct from
     (old.sector, old.region, old.type, old.revenue, old.margin, old.age, old.price_min, old.price_max,
      old.public_summary, old.public_title, old.sale_reason, old.confidential_description, old.contact_info,
      old.revenue_year, old.revenue_history, old.included_assets, old.monthly_visitors, old.acquisition_channels,
      old.team_size, old.owner_hours_per_week, old.growth_notes, old.photo_paths) then
    new.reviewed_at := null;
  end if;

  return new;
end;
$$;

-- 3. Bucket privé ------------------------------------------------------------------------------------------------
-- 5 Mo par fichier au plus (le site envoie des JPEG d'environ 300 Ko).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Annonce désignée par le dossier du fichier ; null si le nom n'a pas la bonne forme.
create or replace function public.listing_photo_listing_id(p_name text)
returns uuid
language sql
immutable
as $$
  select case
    when p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|webp)$' then split_part(p_name, '/', 1)::uuid
  end;
$$;

-- Envoi : propriétaire d'une annonce qui n'est ni refusée ni vendue, 16 fichiers au plus par annonce (8 montrées,
-- de la marge pour remplacer avant d'enregistrer ; les fichiers retirés sont effacés par le site à l'enregistrement).
create or replace function public.can_upload_listing_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ma_listings listing
    where listing.id = public.listing_photo_listing_id(p_name)
      and listing.owner_id = auth.uid()
      and listing.status not in ('refused', 'sold')
  )
  and (
    select count(*) from storage.objects object
    where object.bucket_id = 'listing-photos'
      and public.listing_photo_listing_id(object.name) = public.listing_photo_listing_id(p_name)
  ) < 16;
$$;

-- Lecture : le propriétaire voit tout le dossier ; les autres lecteurs du dossier, seulement les photos enregistrées.
create or replace function public.can_view_listing_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.get_ma_listing_detail(public.listing_photo_listing_id(p_name)) listing
    where listing.owner_id = auth.uid() or p_name = any(listing.photo_paths)
  );
$$;

-- Suppression : le propriétaire de l'annonce, ou l'auteur du fichier quand l'annonce n'existe plus (brouillon supprimé).
create or replace function public.can_delete_listing_photo(p_name text, p_file_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ma_listings listing
    where listing.id = public.listing_photo_listing_id(p_name) and listing.owner_id = auth.uid()
  )
  or (
    p_file_owner = auth.uid()
    and not exists (select 1 from public.ma_listings listing where listing.id = public.listing_photo_listing_id(p_name))
  );
$$;

revoke all on function public.can_upload_listing_photo(text) from public, anon;
revoke all on function public.can_view_listing_photo(text) from public, anon;
revoke all on function public.can_delete_listing_photo(text, uuid) from public, anon;
grant execute on function public.can_upload_listing_photo(text) to authenticated;
grant execute on function public.can_view_listing_photo(text) to authenticated;
grant execute on function public.can_delete_listing_photo(text, uuid) to authenticated;

drop policy if exists "listing_photos_insert" on storage.objects;
create policy "listing_photos_insert"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'listing-photos' and public.can_upload_listing_photo(name));

drop policy if exists "listing_photos_select" on storage.objects;
create policy "listing_photos_select"
on storage.objects
for select
to authenticated
using (bucket_id = 'listing-photos' and public.can_view_listing_photo(name));

drop policy if exists "listing_photos_delete" on storage.objects;
create policy "listing_photos_delete"
on storage.objects
for delete
to authenticated
using (bucket_id = 'listing-photos' and public.can_delete_listing_photo(name, owner));

-- 4. Admins : photos des annonces de la page de modération, en un appel -----------------------------------------
create or replace function public.admin_listing_photo_paths(p_ids uuid[])
returns table (listing_id uuid, photo_paths text[])
language sql
stable
security definer
set search_path = public
as $$
  select listing.id, listing.photo_paths
  from public.ma_listings listing
  where public.viewer_is_admin()
    and listing.id = any(p_ids)
    and listing.status <> 'draft'
    and cardinality(listing.photo_paths) > 0;
$$;
revoke all on function public.admin_listing_photo_paths(uuid[]) from public, anon;
grant execute on function public.admin_listing_photo_paths(uuid[]) to authenticated;

-- 5. Suppression du compte : annonces effacées (sans repreneur ayant payé), dont le site efface d'abord les photos --
create or replace function public.my_deletable_listing_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select listing.id
  from public.ma_listings listing
  where listing.owner_id = auth.uid() and not public.listing_has_unlocks(listing.id);
$$;
revoke all on function public.my_deletable_listing_ids() from public, anon;
grant execute on function public.my_deletable_listing_ids() to authenticated;
