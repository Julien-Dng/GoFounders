-- Fiche d'un associé (/profil/:id). À exécuter après 2026-12-10b-fiche-pro.sql.
-- Sur « Mon profil d'associé », l'associé décrit le projet qu'il souhaite rejoindre : un court texte (300 caractères),
-- le rôle souhaité, jusqu'à 4 secteurs et sa mobilité, dans des listes fermées (src/app/core/config/associate-details.ts).
-- Lisible comme le reste du profil (membres connectés qui voient l'associé) ; jamais renvoyé par la vitrine publique.

begin;

alter table public.profiles add column if not exists associate_details jsonb not null default '{}'::jsonb;

create or replace function public.associate_details_valid(details jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(details) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(details) as detail_key
      where detail_key not in ('wanted_project', 'role', 'sectors', 'mobility')
    )
    and (not details ? 'wanted_project'
      or (jsonb_typeof(details->'wanted_project') = 'string' and length(details->>'wanted_project') <= 300))
    and (not details ? 'role' or details->'role' = 'null'::jsonb
      or details->>'role' in ('technique', 'commercial', 'marketing', 'produit', 'operations', 'finance', 'expert'))
    and (not details ? 'sectors' or (jsonb_typeof(details->'sectors') = 'array'
      and jsonb_array_length(details->'sectors') <= 4
      and not exists (
        select 1 from jsonb_array_elements_text(details->'sectors') as sector
        where sector not in ('saas', 'ecommerce', 'services_b2b', 'commerce', 'restauration', 'artisanat',
                             'industrie', 'sante', 'education', 'finance', 'immobilier', 'impact')
      )))
    and (not details ? 'mobility' or details->'mobility' = 'null'::jsonb
      or details->>'mobility' in ('sur_place', 'distance', 'mixte'));
$$;

alter table public.profiles drop constraint if exists profiles_associate_details_valid;
alter table public.profiles add constraint profiles_associate_details_valid check (public.associate_details_valid(associate_details));

grant select (associate_details), update (associate_details) on public.profiles to authenticated;

commit;
