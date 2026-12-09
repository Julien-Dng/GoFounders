-- Options de l'engagement de confidentialité (NDA), choisies par celui qui protège ses informations.
-- À exécuter après 2026-12-09-conservation-donnees.sql.
--
-- Le texte du NDA (src/app/core/legal/nda.ts) est un texte type complété par une liste fermée d'options :
--   duration_years   : 2, 3 ou 5 ans de confidentialité après la dernière communication (3 par défaut)
--   non_solicitation : interdiction de démarcher salariés, clients, fournisseurs ou partenaires pendant cette durée
--   mutual           : engagement réciproque
-- Projets : options du porteur, utilisées seulement s'il exige le NDA (nda_required). Annonces : options du cédant,
-- le NDA s'appliquant toujours avant le déblocage du dossier.
-- Au moment où un associé ou un repreneur accepte le NDA, les options en vigueur sont figées dans la preuve
-- (snapshot.nda_options) : une modification ultérieure par le porteur ou le cédant ne change pas un engagement déjà
-- accepté.

-- 1. Validation (liste fermée, jamais de texte libre) ------------------------------------------------------------------
create or replace function public.nda_options_valid(options jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(options) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(options) as option_key
      where option_key not in ('duration_years', 'non_solicitation', 'mutual')
    )
    and (not options ? 'duration_years' or options->'duration_years' in ('2'::jsonb, '3'::jsonb, '5'::jsonb))
    and (not options ? 'non_solicitation' or jsonb_typeof(options->'non_solicitation') = 'boolean')
    and (not options ? 'mutual' or jsonb_typeof(options->'mutual') = 'boolean');
$$;

-- Options complètes (valeurs par défaut comprises), telles qu'elles figurent dans la preuve.
create or replace function public.nda_options_normalized(options jsonb)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'duration_years', coalesce((options->>'duration_years')::int, 3),
    'non_solicitation', coalesce((options->>'non_solicitation')::boolean, false),
    'mutual', coalesce((options->>'mutual')::boolean, false)
  );
$$;

-- 2. Colonnes ------------------------------------------------------------------------------------------------------------
alter table public.projects add column if not exists nda_options jsonb not null default '{}'::jsonb;
alter table public.ma_listings add column if not exists nda_options jsonb not null default '{}'::jsonb;

alter table public.projects drop constraint if exists projects_nda_options_valid;
alter table public.projects add constraint projects_nda_options_valid check (public.nda_options_valid(nda_options));
alter table public.ma_listings drop constraint if exists ma_listings_nda_options_valid;
alter table public.ma_listings add constraint ma_listings_nda_options_valid check (public.nda_options_valid(nda_options));

-- Lecture : les options font partie du texte que l'associé ou le repreneur lit avant d'accepter.
grant select (nda_options) on public.projects to authenticated;
grant select (nda_options) on public.ma_listings to anon, authenticated;

-- 3. Options figées dans la preuve d'acceptation ----------------------------------------------------------------------
create or replace function public.freeze_project_nda_options()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.nda_accepted_at is not null
     and (tg_op = 'INSERT' or new.nda_accepted_at is distinct from old.nda_accepted_at)
     and new.project_id is not null then
    new.snapshot := coalesce(new.snapshot, '{}'::jsonb) || jsonb_build_object(
      'nda_options',
      (select public.nda_options_normalized(project.nda_options) from public.projects project where project.id = new.project_id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists project_access_requests_freeze_nda_options on public.project_access_requests;
create trigger project_access_requests_freeze_nda_options
  before insert or update of nda_accepted_at on public.project_access_requests
  for each row execute function public.freeze_project_nda_options();

create or replace function public.freeze_listing_nda_options()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.nda_accepted_at is not null
     and (tg_op = 'INSERT' or new.nda_accepted_at is distinct from old.nda_accepted_at)
     and new.listing_id is not null then
    new.snapshot := coalesce(new.snapshot, '{}'::jsonb) || jsonb_build_object(
      'nda_options',
      (select public.nda_options_normalized(listing.nda_options) from public.ma_listings listing where listing.id = new.listing_id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists ma_access_requests_freeze_nda_options on public.ma_access_requests;
create trigger ma_access_requests_freeze_nda_options
  before insert or update of nda_accepted_at on public.ma_access_requests
  for each row execute function public.freeze_listing_nda_options();

revoke all on function public.freeze_project_nda_options() from public, anon, authenticated;
revoke all on function public.freeze_listing_nda_options() from public, anon, authenticated;
