-- IA de la reprise : analyse de dossier partagée et « Améliorer mon annonce » limité par annonce.
-- À exécuter après 2026-12-21-suivi-prive-disponibilite.sql. Rejouable.
--
-- 1. ma_listing_analyses : une analyse par annonce, générée une seule fois par le back Python et montrée à chaque
--    repreneur qui a débloqué le dossier (incluse dans les 50 €). Refaite seulement quand les données du dossier
--    changent (input_hash). Aucun accès direct : le back Python vérifie le déblocage (has_unlocked_listing_access)
--    avant de la lire ou de l'écrire avec la clé service_role.
-- 2. ma_listing_ai_uses : générations de l'IA pour le cédant, 5 par annonce (consume_listing_ai_use, back Python),
--    rendue si l'IA échoue (refund_listing_ai_use), nombre utilisé lisible par le propriétaire (get_listing_ai_uses).
-- 3. ai_daily_usage : plafond quotidien d'appels à l'IA pour tout le site (consume_ai_budget), en plus du plafond
--    de dépense à fixer chez le fournisseur d'IA.
-- L'ancien quota de 3 analyses par mois (consume_ai_analysis, ai_usage) n'est plus utilisé ; il reste en place.

create table if not exists public.ma_listing_analyses (
  listing_id uuid primary key references public.ma_listings (id) on delete cascade,
  input_hash text not null,
  metrics jsonb not null default '{}'::jsonb,
  analysis jsonb not null,
  generated_at timestamptz not null default now()
);

alter table public.ma_listing_analyses enable row level security;
revoke all on public.ma_listing_analyses from anon, authenticated;

create table if not exists public.ma_listing_ai_uses (
  listing_id uuid primary key references public.ma_listings (id) on delete cascade,
  uses integer not null default 0 check (uses >= 0),
  updated_at timestamptz not null default now()
);

alter table public.ma_listing_ai_uses enable row level security;
revoke all on public.ma_listing_ai_uses from anon, authenticated;

create table if not exists public.ai_daily_usage (
  day date not null,
  kind text not null check (kind in ('analysis', 'listing')),
  calls integer not null default 0 check (calls >= 0),
  primary key (day, kind)
);

alter table public.ai_daily_usage enable row level security;
revoke all on public.ai_daily_usage from anon, authenticated;

-- Génération pour le cédant : seulement le propriétaire, sur une annonce qui peut encore être modifiée.
-- Renvoie le nombre de générations utilisées après celle-ci, ou -1 si la limite est atteinte.
create or replace function public.consume_listing_ai_use(p_listing uuid, p_user uuid, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
begin
  if not exists (
    select 1 from public.ma_listings listing
    where listing.id = p_listing
      and listing.owner_id = p_user
      and listing.status in ('draft', 'active', 'changes_requested', 'withdrawn')
  ) then
    raise exception 'ANNONCE_INTROUVABLE';
  end if;

  insert into public.ma_listing_ai_uses as usage (listing_id, uses, updated_at)
  values (p_listing, 1, now())
  on conflict (listing_id) do update set uses = usage.uses + 1, updated_at = now()
  where usage.uses < p_limit
  returning usage.uses into used;

  return coalesce(used, -1);
end;
$$;

revoke all on function public.consume_listing_ai_use(uuid, uuid, integer) from public, anon, authenticated;

-- Génération qui a échoué (IA indisponible ou réponse inutilisable) : rendue au cédant.
create or replace function public.refund_listing_ai_use(p_listing uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.ma_listing_ai_uses set uses = greatest(uses - 1, 0), updated_at = now() where listing_id = p_listing;
$$;

revoke all on function public.refund_listing_ai_use(uuid) from public, anon, authenticated;

-- Nombre de générations déjà utilisées sur son annonce (0 pour toute autre personne).
create or replace function public.get_listing_ai_uses(p_listing uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select usage.uses
    from public.ma_listing_ai_uses usage
    join public.ma_listings listing on listing.id = usage.listing_id
    where usage.listing_id = p_listing and listing.owner_id = auth.uid()
  ), 0);
$$;

revoke all on function public.get_listing_ai_uses(uuid) from public, anon;
grant execute on function public.get_listing_ai_uses(uuid) to authenticated;

-- Plafond quotidien pour tout le site : true si l'appel est permis (et décompté).
create or replace function public.consume_ai_budget(p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
begin
  insert into public.ai_daily_usage as usage (day, kind, calls)
  values (current_date, p_kind, 1)
  on conflict (day, kind) do update set calls = usage.calls + 1
  where usage.calls < p_limit
  returning usage.calls into used;

  return used is not null;
end;
$$;

revoke all on function public.consume_ai_budget(text, integer) from public, anon, authenticated;

-- Droits du back Python (clé service_role).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.ma_listing_analyses to service_role;
    grant select on public.ma_listing_ai_uses to service_role;
    grant execute on function public.consume_listing_ai_use(uuid, uuid, integer) to service_role;
    grant execute on function public.refund_listing_ai_use(uuid) to service_role;
    grant execute on function public.consume_ai_budget(text, integer) to service_role;
    grant execute on function public.has_unlocked_listing_access(uuid, uuid) to service_role;
  end if;
end;
$$;
