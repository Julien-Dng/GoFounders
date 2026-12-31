-- « Associé investisseur » : rejoindre un projet avec un apport, sans compétence obligatoire. À exécuter après
-- 2026-12-31-nom-foundeel.sql. Rejouable.
--   - Associé : nouveau rôle souhaité 'investisseur' (associate_details.role) et manière de s'impliquer
--     (associate_details.involvement, liste fermée, src/app/core/config/associate-details.ts). Pour lui, l'apport remplace
--     la compétence exigée pour écrire à un porteur et pour apparaître ; intitulé, présentation et photo restent exigés.
--   - Son apport ne peut pas être « Non » : sans réponse, il vaut « À discuter » (keep_investor_contribution).
--   - Projet : nouveau rôle recherché « Associé investisseur » (src/app/core/config/project-details.ts). Pour publier,
--     ce rôle demande la place au capital et l'apport ; compétence, temps et rémunération sont facultatifs.
-- Toujours sans montant ni rendement, et sans argent reçu par Foundeel : les conditions se discutent entre les membres.

begin;

-- 1. Associé --------------------------------------------------------------------------------------------------------
create or replace function public.associate_details_valid(details jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(details) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(details) as detail_key
      where detail_key not in ('wanted_project', 'role', 'sectors', 'mobility', 'involvement')
    )
    and (not details ? 'wanted_project'
      or (jsonb_typeof(details->'wanted_project') = 'string' and length(details->>'wanted_project') <= 300))
    and (not details ? 'role' or details->'role' = 'null'::jsonb
      or details->>'role' in ('technique', 'commercial', 'marketing', 'produit', 'operations', 'finance', 'expert', 'investisseur'))
    and (not details ? 'sectors' or (jsonb_typeof(details->'sectors') = 'array'
      and jsonb_array_length(details->'sectors') <= 4
      and not exists (
        select 1 from jsonb_array_elements_text(details->'sectors') as sector
        where sector not in ('saas', 'ecommerce', 'services_b2b', 'commerce', 'restauration', 'artisanat',
                             'industrie', 'sante', 'education', 'finance', 'immobilier', 'impact')
      )))
    and (not details ? 'mobility' or details->'mobility' = 'null'::jsonb
      or details->>'mobility' in ('sur_place', 'distance', 'mixte'))
    and (not details ? 'involvement' or details->'involvement' = 'null'::jsonb
      or details->>'involvement' in ('conseil', 'decisions', 'quotidien', 'a_discuter'));
$$;

-- Associé investisseur : l'apport est « Prêt à investir » ou « À discuter », jamais « Non » ni vide.
create or replace function public.keep_investor_contribution()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.associate_details ->> 'role' = 'investisseur' and coalesce(new.investment_readiness, 'no') = 'no' then
    new.investment_readiness := 'discuss';
  end if;
  return new;
end;
$$;

drop trigger if exists keep_investor_contribution on public.profiles;
create trigger keep_investor_contribution
  before insert or update of associate_details, investment_readiness on public.profiles
  for each row execute function public.keep_investor_contribution();

-- Écrire à un porteur de projet : intitulé, présentation, et une compétence ou le rôle d'associé investisseur.
create or replace function public.associate_profile_complete(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles profile
    where profile.id = target_user
      and profile.role::text <> 'pro'
      and length(btrim(coalesce(profile.title, ''))) > 0
      and (cardinality(coalesce(profile.skills, '{}')) > 0 or profile.associate_details ->> 'role' = 'investisseur')
      and length(btrim(coalesce(profile.bio, ''))) >= 50
  );
$$;

-- Apparaître dans la recherche : profil proposé, photo, et une compétence ou le rôle d'associé investisseur.
create or replace function public.is_associate(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles profile
    where profile.id = target_user
      and profile.role::text <> 'pro'
      and profile.associate_offered_at is not null
      and (cardinality(coalesce(profile.skills, '{}')) > 0 or profile.associate_details ->> 'role' = 'investisseur')
      and length(btrim(coalesce(profile.photo_url, ''))) > 0
  );
$$;

-- 2. Projet ---------------------------------------------------------------------------------------------------------
create or replace function public.project_role_valid(role jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select jsonb_typeof(role) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(role) as role_key
      where role_key not in ('role', 'skills', 'responsibilities', 'commitment', 'start', 'remuneration', 'equity', 'contribution')
    )
    and role ->> 'role' in ('Associé technique', 'Associé commercial', 'Associé marketing', 'Associé produit',
                            'Associé opérations', 'Associé finance', 'Expert métier', 'Associé investisseur')
    and (not role ? 'skills' or (jsonb_typeof(role -> 'skills') = 'array'
      and jsonb_array_length(role -> 'skills') <= 5
      and not exists (
        select 1 from jsonb_array_elements(role -> 'skills') as skill
        where jsonb_typeof(skill) <> 'string' or length(skill #>> '{}') > 40
      )))
    and (not role ? 'responsibilities'
      or (jsonb_typeof(role -> 'responsibilities') = 'string' and length(role ->> 'responsibilities') <= 300))
    and (not role ? 'commitment' or role -> 'commitment' = 'null'::jsonb
      or role ->> 'commitment' in ('quelques_heures', 'temps_partiel', 'temps_plein'))
    and (not role ? 'start' or role -> 'start' = 'null'::jsonb
      or role ->> 'start' in ('des_que_possible', 'trois_mois', 'six_mois', 'a_definir'))
    and (not role ? 'remuneration' or role -> 'remuneration' = 'null'::jsonb
      or role ->> 'remuneration' in ('aucune', 'apres_revenus', 'des_depart', 'a_discuter'))
    and (not role ? 'equity' or role -> 'equity' = 'null'::jsonb
      or role ->> 'equity' in ('moins_10', '10_25', '25_50', 'plus_50', 'a_discuter'))
    and (not role ? 'contribution' or role -> 'contribution' = 'null'::jsonb
      or role ->> 'contribution' in ('non', 'oui', 'a_discuter'));
$$;

-- Rôle publiable. Associé investisseur : place au capital et apport ; les autres : une compétence, le temps attendu,
-- la rémunération et la place au capital.
create or replace function public.project_role_complete(role jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(role ->> 'equity', '') <> ''
    and case when role ->> 'role' = 'Associé investisseur'
      then coalesce(role ->> 'contribution', '') in ('oui', 'a_discuter')
      else coalesce(jsonb_typeof(role -> 'skills') = 'array' and jsonb_array_length(role -> 'skills') > 0, false)
        and coalesce(role ->> 'commitment', '') <> ''
        and coalesce(role ->> 'remuneration', '') <> ''
    end;
$$;

-- Écrire à un associé : projet présenté, avec une compétence recherchée ou un associé investisseur recherché.
create or replace function public.project_presented(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects project
    where project.owner_id = target_user
      and length(btrim(coalesce(project.name, ''))) > 0
      and length(btrim(coalesce(project.description, ''))) >= 50
      and (cardinality(coalesce(project.skills_needed, '{}')) > 0
        or 'Associé investisseur' = any(coalesce(project.looking_for, '{}')))
  );
$$;

commit;
