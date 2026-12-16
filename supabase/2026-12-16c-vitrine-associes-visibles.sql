-- Vitrine publique /associes : un associé visible y apparaît, avec sa photo (obligatoire), comme sur les places de marché
-- de freelances. Plus de case à part : « Rendre mon profil visible » (Mon profil d'associé) vaut pour la recherche des
-- membres et pour la vitrine, dont le texte de la case l'informe. Nom et ville ne sont jamais renvoyés.
-- Masquer son profil (Paramètres, is_visible = false) le retire aussi de la vitrine.
-- Les colonnes profiles.public_listing et public_photo restent, sans effet pour les associés ; public_listing des projets
-- (projects.public_listing) ne change pas. À exécuter après 2026-12-16b-logo-projet.sql.

create or replace function public.list_public_marketplace()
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
           nullif(btrim(profile.photo_url), '')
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
    select 'project'::text, owner.id, null::text, coalesce(project.skills_needed, '{}'),
           null::text, nullif(btrim(project.sector), ''), nullif(btrim(project.stage), ''), coalesce(project.looking_for, '{}'),
           coalesce(project.nda_required, false), coalesce(project.open_to_equity, false), owner.updated_at,
           nullif(btrim(project.logo_url), '')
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
