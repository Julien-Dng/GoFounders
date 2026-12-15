-- Fiche d'un projet qui cherche des associés : qu'est-ce qu'on construit, où en est-on, quelle place puis-je prendre.
-- projects.project_details (jsonb, listes fermées identiques à src/app/core/config/project-details.ts) : accroche, ce qui
-- existe et ce qui reste à construire, premiers résultats, lieu de travail, équipe, motivation, et un à trois rôles
-- recherchés avec leurs compétences, responsabilités et conditions (temps, démarrage, rémunération, place au capital,
-- apport sans montant). Publier exige le stade et au moins un rôle complet (« À discuter » accepté). À exécuter après 2026-12-15e-indicateurs-secteur.sql. Rejouable.

alter table public.projects add column if not exists project_details jsonb not null default '{}'::jsonb;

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
                            'Associé opérations', 'Associé finance', 'Expert métier')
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

-- Rôle publiable : une compétence, le temps attendu, la rémunération et la place au capital.
create or replace function public.project_role_complete(role jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select jsonb_typeof(role -> 'skills') = 'array' and jsonb_array_length(role -> 'skills') > 0
    and coalesce(role ->> 'commitment', '') <> ''
    and coalesce(role ->> 'remuneration', '') <> ''
    and coalesce(role ->> 'equity', '') <> '';
$$;

create or replace function public.project_details_valid(details jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select jsonb_typeof(details) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(details) as detail_key
      where detail_key not in ('tagline', 'already_built', 'to_build', 'traction', 'work_mode', 'team', 'team_skills',
                               'motivation', 'roles')
    )
    and (not details ? 'tagline'
      or (jsonb_typeof(details -> 'tagline') = 'string' and length(details ->> 'tagline') <= 120))
    and not exists (
      select 1 from unnest(array['already_built', 'to_build', 'team', 'motivation']) as text_key
      where details ? text_key
        and (jsonb_typeof(details -> text_key) <> 'string' or length(details ->> text_key) > 300)
    )
    and (not details ? 'work_mode' or details -> 'work_mode' = 'null'::jsonb
      or details ->> 'work_mode' in ('sur_place', 'distance', 'mixte'))
    and (not details ? 'team_skills' or (jsonb_typeof(details -> 'team_skills') = 'array'
      and jsonb_array_length(details -> 'team_skills') <= 8
      and not exists (
        select 1 from jsonb_array_elements(details -> 'team_skills') as skill
        where jsonb_typeof(skill) <> 'string' or length(skill #>> '{}') > 40
      )))
    and (not details ? 'traction' or (jsonb_typeof(details -> 'traction') = 'object'
      and not exists (
        select 1 from jsonb_each(details -> 'traction') as entry
        where entry.key not in ('users', 'customers', 'monthly_revenue')
           or (entry.value <> 'null'::jsonb
               and (jsonb_typeof(entry.value) <> 'number'
                    or (entry.value #>> '{}')::numeric < 0
                    or (entry.value #>> '{}')::numeric > 1000000000))
      )))
    -- Un à trois rôles recherchés.
    and (not details ? 'roles' or (jsonb_typeof(details -> 'roles') = 'array'
      and jsonb_array_length(details -> 'roles') <= 3
      and not exists (
        select 1 from jsonb_array_elements(details -> 'roles') as role
        where not public.project_role_valid(role)
      )));
$$;

alter table public.projects drop constraint if exists projects_project_details_valid;
alter table public.projects add constraint projects_project_details_valid check (public.project_details_valid(project_details));

grant select (project_details), insert (project_details), update (project_details) on public.projects to authenticated;

-- Publier : présentation, stade et au moins un rôle complet (compétence, temps attendu, rémunération, place au capital ;
-- « À discuter » accepté). looking_for, skills_needed et open_to_equity suivent les rôles (recherche, filtres, matching).
create or replace function public.enforce_project_minimum()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  roles jsonb := coalesce(new.project_details -> 'roles', '[]'::jsonb);
begin
  if jsonb_array_length(roles) > 0 then
    new.looking_for := array(select distinct role ->> 'role' from jsonb_array_elements(roles) as role);
    new.skills_needed := array(
      select distinct skill from jsonb_array_elements(roles) as role, jsonb_array_elements_text(coalesce(role -> 'skills', '[]'::jsonb)) as skill
      limit 12
    );
    new.open_to_equity := exists (
      select 1 from jsonb_array_elements(roles) as role where role ->> 'contribution' in ('oui', 'a_discuter')
    );
  end if;

  if coalesce(new.is_active, false)
     and not (length(btrim(coalesce(new.name, ''))) > 0
              and length(btrim(coalesce(new.description, ''))) >= 50
              and coalesce(new.stage, '') in ('idea', 'mvp', 'growth', 'established')
              and jsonb_array_length(roles) > 0
              and not exists (select 1 from jsonb_array_elements(roles) as role where not public.project_role_complete(role))) then
    if current_user in ('authenticated', 'anon') then
      raise exception 'PROJET_INCOMPLET' using detail = 'Pour publier, indiquez la présentation (50 caractères au moins), le stade et, pour chaque rôle recherché, une compétence, le temps attendu, la rémunération et la place au capital';
    end if;
    if tg_op = 'INSERT' or not coalesce(old.is_active, false) then
      new.is_active := false;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_project_minimum on public.projects;
create trigger enforce_project_minimum
  before insert or update on public.projects
  for each row execute function public.enforce_project_minimum();
