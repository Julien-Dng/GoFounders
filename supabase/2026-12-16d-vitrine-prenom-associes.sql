-- Vitrine publique /associes : la carte d'un associé visible affiche « Prénom N. » (comme la recherche des membres),
-- jamais le nom complet ni la ville. Les projets restent anonymes (short_name nul).
-- Le type de retour change : la fonction est supprimée puis recréée. À exécuter après 2026-12-16c-vitrine-associes-visibles.sql.

-- « Thomas Dupont » → « Thomas D. » (première lettre du dernier mot) ; un seul mot → ce mot ; vide → null (même règle que shortDisplayName, user.model.ts).
create or replace function public.short_display_name(full_name text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when parts is null or cardinality(parts) = 0 or parts[1] = '' then null
    when cardinality(parts) = 1 or substring(parts[cardinality(parts)] from '[[:alpha:]]') is null then parts[1]
    else parts[1] || ' ' || upper(substring(parts[cardinality(parts)] from '[[:alpha:]]')) || '.'
  end
  from (select regexp_split_to_array(btrim(coalesce(full_name, '')), '\s+') as parts) split;
$$;

drop function if exists public.list_public_marketplace();

create function public.list_public_marketplace()
returns table (kind text, profile_id uuid, title text, skills text[], availability text, sector text, stage text,
               looking_for text[], nda_required boolean, open_to_equity boolean, updated_at timestamptz, photo_url text,
               short_name text)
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
           public.short_display_name(profile.display_name)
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
           nullif(btrim(project.logo_url), ''),
           null::text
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
