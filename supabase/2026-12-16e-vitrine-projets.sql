-- Vitrine publique /associes : les cartes de projets sont les mêmes que dans la recherche des membres (logo, nom du projet,
-- accroche, secteur, stade, rôles recherchés), projets en vedette « À la une » (featured). Un projet publié (is_active) y apparaît, comme un associé visible : plus de
-- case à part (projects.public_listing reste, sans effet). Un brouillon reste privé. Jamais la présentation détaillée,
-- le lieu, le nom du porteur ni la partie confidentielle.
-- Le type de retour change : la fonction est supprimée puis recréée. À exécuter après 2026-12-16d-vitrine-prenom-associes.sql.

drop function if exists public.list_public_marketplace();

create function public.list_public_marketplace()
returns table (kind text, profile_id uuid, title text, skills text[], availability text, sector text, stage text,
               looking_for text[], nda_required boolean, open_to_equity boolean, updated_at timestamptz, photo_url text,
               short_name text, tagline text, featured boolean)
language sql
stable
security definer
set search_path = public
as $$
  (
    select 'talent'::text, profile.id, nullif(btrim(profile.title), ''), coalesce(profile.skills, '{}'),
           nullif(btrim(profile.availability_label), ''), null::text, null::text, null::text[],
           null::boolean, null::boolean, profile.updated_at,
           nullif(btrim(profile.photo_url), ''),
           public.short_display_name(profile.display_name), null::text, false
    from public.profiles profile
    where profile.associate_offered_at is not null
      and profile.is_visible
      -- Photo obligatoire pour apparaître comme associé (2026-12-10-photo-associes.sql).
      and length(btrim(coalesce(profile.photo_url, ''))) > 0
      and profile.role::text <> 'pro'
      and (nullif(btrim(profile.title), '') is not null or cardinality(coalesce(profile.skills, '{}')) > 0)
    order by profile.updated_at desc
    limit 60
  )
  union all
  (
    select 'project'::text, owner.id, nullif(btrim(project.name), ''), coalesce(project.skills_needed, '{}'),
           null::text, nullif(btrim(project.sector), ''), nullif(btrim(project.stage), ''), coalesce(project.looking_for, '{}'),
           coalesce(project.nda_required, false), coalesce(project.open_to_equity, false), owner.updated_at,
           nullif(btrim(project.logo_url), ''),
           null::text, nullif(btrim(project.project_details ->> 'tagline'), ''),
           -- « En vedette » : porteur PRO ou PREMIUM, comme dans /recherche (isFeaturedProjectPlan).
           owner.plan::text in ('PRO', 'PREMIUM')
    from public.projects project
    join public.profiles owner on owner.id = project.owner_id
    where project.is_active
      and owner.role::text <> 'pro'
    order by owner.plan::text in ('PRO', 'PREMIUM') desc, owner.updated_at desc
    limit 60
  );
$$;
revoke all on function public.list_public_marketplace() from public;
grant execute on function public.list_public_marketplace() to anon, authenticated;
