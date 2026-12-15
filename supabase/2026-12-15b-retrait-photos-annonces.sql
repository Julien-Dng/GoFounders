-- Retrait des photos des annonces (abandonnées). À exécuter SEULEMENT si 2026-12-15-photos-annonces.sql ou
-- 2026-12-15b-photos-publiques.sql (anciennes versions, supprimées du dépôt) ont été passées dans Supabase.
-- Sans effet sinon. Relançable. Ne touche pas à la photo des associés sur la vitrine (2026-12-15-photo-vitrine-associes.sql).
--
-- Après l'avoir exécutée : Supabase > Storage > listing-photos > vider le dossier puis supprimer le bucket
-- (Supabase interdit d'effacer les fichiers en SQL). Sans règles d'accès, plus personne ne peut les lire d'ici là.

-- 1. Règles d'accès aux fichiers
drop policy if exists "listing_photos_insert" on storage.objects;
drop policy if exists "listing_photos_select" on storage.objects;
drop policy if exists "listing_photos_select_public" on storage.objects;
drop policy if exists "listing_photos_delete" on storage.objects;

-- 2. Relecture : version d'avant les photos (reprise de 2026-12-05-annonces-brouillons-corrections.sql)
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
      new.team_size, new.owner_hours_per_week, new.growth_notes)
     is distinct from
     (old.sector, old.region, old.type, old.revenue, old.margin, old.age, old.price_min, old.price_max,
      old.public_summary, old.public_title, old.sale_reason, old.confidential_description, old.contact_info,
      old.revenue_year, old.revenue_history, old.included_assets, old.monthly_visitors, old.acquisition_channels,
      old.team_size, old.owner_hours_per_week, old.growth_notes) then
    new.reviewed_at := null;
  end if;

  return new;
end;
$$;

-- 3. Fonctions
drop function if exists public.admin_listing_photo_paths(uuid[]);
drop function if exists public.my_deletable_listing_ids();
drop function if exists public.can_upload_listing_photo(text);
drop function if exists public.can_view_listing_photo(text);
drop function if exists public.can_delete_listing_photo(text, uuid);
drop function if exists public.is_public_listing_photo(text);
drop function if exists public.listing_photo_listing_id(text);

-- 4. Colonnes et contraintes
alter table public.ma_listings drop constraint if exists ma_listings_public_photo_paths_valid;
alter table public.ma_listings drop constraint if exists ma_listings_photo_paths_valid;
alter table public.ma_listings drop column if exists public_photo_paths;
alter table public.ma_listings drop column if exists photo_paths;
drop function if exists public.listing_photo_paths_valid(uuid, text[]);
