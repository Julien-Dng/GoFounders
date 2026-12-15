-- Photo des associés sur la vitrine publique /associes, seulement avec leur accord explicite. Relançable.
-- (Les photos des annonces ont été abandonnées : aucune migration à exécuter pour elles.)

-- Associés : photo sur la vitrine publique /associes, avec accord explicite ----------------------------------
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
