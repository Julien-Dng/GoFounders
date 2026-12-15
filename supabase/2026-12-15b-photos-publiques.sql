-- Photos publiques des annonces et photo des associés sur la vitrine, avec leur accord.
-- À exécuter après 2026-12-15-photos-annonces.sql. Relançable.

-- A. Annonces : photos publiques, au choix du cédant ------------------------------------------------------------
-- 3 au plus, montrées à tous (visiteurs compris) seulement tant que l'annonce est publiée et relue. Mêmes fichiers
-- que le dossier (bucket privé listing-photos), jamais les mêmes que les photos confidentielles. Toute modification
-- renvoie l'annonce en relecture ; l'admin vérifie qu'elles ne permettent pas de reconnaître l'entreprise.
alter table public.ma_listings add column if not exists public_photo_paths text[] not null default '{}';
grant select (public_photo_paths) on public.ma_listings to anon, authenticated;

alter table public.ma_listings drop constraint if exists ma_listings_public_photo_paths_valid;
alter table public.ma_listings add constraint ma_listings_public_photo_paths_valid
  check (public.listing_photo_paths_valid(id, public_photo_paths)
         and cardinality(public_photo_paths) <= 3
         and not (photo_paths && public_photo_paths));

-- Relecture : photos publiques comprises (reprise de 2026-12-15-photos-annonces.sql).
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
      new.team_size, new.owner_hours_per_week, new.growth_notes, new.photo_paths, new.public_photo_paths)
     is distinct from
     (old.sector, old.region, old.type, old.revenue, old.margin, old.age, old.price_min, old.price_max,
      old.public_summary, old.public_title, old.sale_reason, old.confidential_description, old.contact_info,
      old.revenue_year, old.revenue_history, old.included_assets, old.monthly_visitors, old.acquisition_channels,
      old.team_size, old.owner_hours_per_week, old.growth_notes, old.photo_paths, old.public_photo_paths) then
    new.reviewed_at := null;
  end if;

  return new;
end;
$$;

-- Envoi : 24 fichiers au plus par annonce (8 confidentielles, 3 publiques, de la marge pour remplacer).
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
  ) < 24;
$$;

-- Photo publique d'une annonce publiée et relue : lisible par tous.
create or replace function public.is_public_listing_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ma_listings listing
    where listing.id = public.listing_photo_listing_id(p_name)
      and listing.status = 'active'
      and listing.reviewed_at is not null
      and p_name = any(listing.public_photo_paths)
  );
$$;
revoke all on function public.is_public_listing_photo(text) from public;
grant execute on function public.is_public_listing_photo(text) to anon, authenticated;

-- Membres : dossier (propriétaire, admins, repreneurs qui ont débloqué) ou photo publique.
create or replace function public.can_view_listing_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_public_listing_photo(p_name)
    or exists (
      select 1 from public.get_ma_listing_detail(public.listing_photo_listing_id(p_name)) listing
      where listing.owner_id = auth.uid() or p_name = any(listing.photo_paths) or p_name = any(listing.public_photo_paths)
    );
$$;

drop policy if exists "listing_photos_select_public" on storage.objects;
create policy "listing_photos_select_public"
on storage.objects
for select
to anon
using (bucket_id = 'listing-photos' and public.is_public_listing_photo(name));

-- Modération : les deux listes, en un appel (type de retour changé : la fonction est recréée).
drop function if exists public.admin_listing_photo_paths(uuid[]);
create function public.admin_listing_photo_paths(p_ids uuid[])
returns table (listing_id uuid, photo_paths text[], public_photo_paths text[])
language sql
stable
security definer
set search_path = public
as $$
  select listing.id, listing.photo_paths, listing.public_photo_paths
  from public.ma_listings listing
  where public.viewer_is_admin()
    and listing.id = any(p_ids)
    and listing.status <> 'draft'
    and cardinality(listing.photo_paths) + cardinality(listing.public_photo_paths) > 0;
$$;
revoke all on function public.admin_listing_photo_paths(uuid[]) from public, anon;
grant execute on function public.admin_listing_photo_paths(uuid[]) to authenticated;

-- B. Associés : photo sur la vitrine publique /associes, avec accord explicite ----------------------------------
-- Décochée par défaut. Ne sert que si l'associé apparaît déjà sur la vitrine (public_listing) et a une photo.
-- Le nom et la localisation ne sont toujours jamais renvoyés.
alter table public.profiles add column if not exists public_photo boolean not null default false;
grant select (public_photo), update (public_photo) on public.profiles to authenticated;

-- Type de retour changé (photo_url) : la fonction est recréée.
drop function if exists public.list_public_marketplace();
create function public.list_public_marketplace()
returns table (kind text, profile_id uuid, title text, skills text[], availability text, sector text, stage text,
               looking_for text[], nda_required boolean, open_to_equity boolean, updated_at timestamptz, photo_url text)
language sql
stable
security definer
set search_path = public
as $$
  (
    select 'talent'::text, profile.id, nullif(btrim(profile.title), ''), coalesce(profile.skills, '{}'),
           nullif(btrim(profile.availability_label), ''), null::text, null::text, null::text[],
           null::boolean, null::boolean, profile.updated_at,
           case when profile.public_photo then nullif(btrim(profile.photo_url), '') end
    from public.profiles profile
    where profile.associate_offered_at is not null
      -- Photo obligatoire pour apparaître comme associé (2026-12-10-photo-associes.sql).
      and length(btrim(coalesce(profile.photo_url, ''))) > 0
      and profile.role::text <> 'pro'
      and profile.public_listing
      and (nullif(btrim(profile.title), '') is not null or cardinality(coalesce(profile.skills, '{}')) > 0)
    order by profile.updated_at desc
    limit 60
  )
  union all
  (
    select 'project'::text, owner.id, null::text, coalesce(project.skills_needed, '{}'),
           null::text, nullif(btrim(project.sector), ''), nullif(btrim(project.stage), ''), coalesce(project.looking_for, '{}'),
           coalesce(project.nda_required, false), coalesce(project.open_to_equity, false), owner.updated_at, null::text
    from public.projects project
    join public.profiles owner on owner.id = project.owner_id
    where project.is_active
      and project.public_listing
      and owner.role::text <> 'pro'
    order by owner.updated_at desc
    limit 60
  );
$$;
revoke all on function public.list_public_marketplace() from public;
grant execute on function public.list_public_marketplace() to anon, authenticated;
