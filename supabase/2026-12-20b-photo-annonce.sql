-- Photo de l'annonce (V8) : une photo publique facultative choisie par le cédant, affichée sur les cartes et la fiche.
-- Sans photo, le site affiche une photo d'illustration du secteur (« Photo illustrative », src/app/core/ma/listing-cover.ts).
-- À exécuter après 2026-12-20-dossiers-renforces-delais-credit.sql. Relançable.
-- Fichiers dans le bucket public « listing-covers », rangés dans un dossier au nom du cédant : <id>/<annonce>-<date>.jpg.
-- L'appli réencode la photo (sans les métadonnées du fichier d'origine), garde une seule photo par annonce et efface
-- les photos du cédant quand il supprime son compte. Une photo ajoutée, changée ou retirée repasse l'annonce en relecture.
-- (Le bucket « listing-photos » des anciennes versions reste abandonné : 2026-12-15b-retrait-photos-annonces.sql.)

alter table public.ma_listings add column if not exists cover_photo_url text;
alter table public.ma_listings drop constraint if exists ma_listings_cover_photo_url_valid;
alter table public.ma_listings add constraint ma_listings_cover_photo_url_valid
  check (cover_photo_url is null or (length(cover_photo_url) <= 500 and cover_photo_url like 'https://%'));
grant select (cover_photo_url) on public.ma_listings to anon, authenticated;
grant insert (cover_photo_url), update (cover_photo_url) on public.ma_listings to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-covers', 'listing-covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "listing_covers_insert_own" on storage.objects;
create policy "listing_covers_insert_own" on storage.objects for insert to authenticated
with check (bucket_id = 'listing-covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "listing_covers_update_own" on storage.objects;
create policy "listing_covers_update_own" on storage.objects for update to authenticated
using (bucket_id = 'listing-covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "listing_covers_select_own" on storage.objects;
create policy "listing_covers_select_own" on storage.objects for select to authenticated
using (bucket_id = 'listing-covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "listing_covers_delete_own" on storage.objects;
create policy "listing_covers_delete_own" on storage.objects for delete to authenticated
using (bucket_id = 'listing-covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- Relecture : version de 2026-12-15b-retrait-photos-annonces.sql, la photo comptant parmi les champs relus.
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
      new.team_size, new.owner_hours_per_week, new.growth_notes, new.cover_photo_url)
     is distinct from
     (old.sector, old.region, old.type, old.revenue, old.margin, old.age, old.price_min, old.price_max,
      old.public_summary, old.public_title, old.sale_reason, old.confidential_description, old.contact_info,
      old.revenue_year, old.revenue_history, old.included_assets, old.monthly_visitors, old.acquisition_channels,
      old.team_size, old.owner_hours_per_week, old.growth_notes, old.cover_photo_url) then
    new.reviewed_at := null;
  end if;

  return new;
end;
$$;
