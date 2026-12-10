-- Fiche d'un professionnel de l'annuaire (/pros/:id). À exécuter après 2026-12-10-photo-associes.sql.
-- Le pro renseigne, dans des listes fermées (src/app/core/config/pro-details.ts) : une accroche courte, ses domaines
-- d'intervention, les projets qu'il accompagne, sa zone (région ou toute la France) et s'il intervient à distance.
-- La fiche n'affiche que ce qui est renseigné ; l'annuaire (list_pro_directory) renvoie ces informations.

begin;

alter table public.profiles add column if not exists pro_details jsonb not null default '{}'::jsonb;

create or replace function public.pro_details_valid(details jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(details) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(details) as detail_key
      where detail_key not in ('tagline', 'services', 'client_types', 'coverage', 'remote')
    )
    and (not details ? 'tagline' or (jsonb_typeof(details->'tagline') = 'string' and length(details->>'tagline') <= 90))
    and (not details ? 'services' or (jsonb_typeof(details->'services') = 'array' and not exists (
      select 1 from jsonb_array_elements_text(details->'services') as service
      where service not in ('preparer_cession', 'valoriser', 'rechercher_repreneur', 'negociation', 'audit', 'juridique', 'fiscalite', 'financement')
    )))
    and (not details ? 'client_types' or (jsonb_typeof(details->'client_types') = 'array' and not exists (
      select 1 from jsonb_array_elements_text(details->'client_types') as client_type
      where client_type not in ('tpe', 'pme', 'cession', 'reprise', 'fonds_commerce', 'en_ligne')
    )))
    and (not details ? 'coverage' or details->'coverage' = 'null'::jsonb or details->>'coverage' in ('regional', 'national'))
    and (not details ? 'remote' or jsonb_typeof(details->'remote') = 'boolean');
$$;

alter table public.profiles drop constraint if exists profiles_pro_details_valid;
alter table public.profiles add constraint profiles_pro_details_valid check (public.pro_details_valid(pro_details));

grant select (pro_details), update (pro_details) on public.profiles to authenticated;

drop function if exists public.list_pro_directory(text);

create function public.list_pro_directory(p_category text default null)
returns table (
  id uuid,
  display_name text,
  title text,
  pro_category text,
  location text,
  bio text,
  website_url text,
  linkedin_url text,
  photo_url text,
  has_pro_account boolean,
  pro_details jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select profile.id, profile.display_name, profile.title, profile.pro_category, profile.location, profile.bio,
         profile.website_url, profile.linkedin_url, profile.photo_url, coalesce(profile.pro_account_until > now(), false),
         profile.pro_details
  from public.profiles profile
  where public.is_listed_pro(profile.id)
    and (p_category is null or profile.pro_category = p_category)
  order by coalesce(profile.pro_account_until > now(), false) desc, profile.display_name;
$$;

revoke all on function public.list_pro_directory(text) from public;
grant execute on function public.list_pro_directory(text) to anon, authenticated;

commit;
