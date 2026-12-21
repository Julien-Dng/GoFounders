-- IA de la reprise : protections contre les consignes glissées dans un dossier (« prompt injection »).
-- À exécuter après 2026-12-22-ia-analyse-partagee.sql. Rejouable.
--
-- Le back Python repère les consignes suspectes dans le dossier avant l'analyse et contrôle la réponse de l'IA
-- (adresses, téléphones, recommandations d'achat) avant de l'enregistrer. Ici :
-- 1. ma_listing_ai_flags : annonce signalée par le back Python (motif, date), sans accès direct ; montrée aux admins
--    pendant la relecture (admin_list_listing_ai_status).
-- 2. clear_listing_analysis : un admin efface l'analyse enregistrée d'une annonce (et son signalement) ; elle sera
--    refaite à la prochaine demande d'un repreneur, avec les mêmes contrôles.

create table if not exists public.ma_listing_ai_flags (
  listing_id uuid primary key references public.ma_listings (id) on delete cascade,
  reason text not null check (char_length(reason) <= 300),
  flagged_at timestamptz not null default now()
);

alter table public.ma_listing_ai_flags enable row level security;
revoke all on public.ma_listing_ai_flags from anon, authenticated;

-- Back Python : signale une annonce (le dernier motif remplace le précédent).
create or replace function public.flag_listing_for_ai(p_listing uuid, p_reason text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.ma_listing_ai_flags (listing_id, reason, flagged_at)
  values (p_listing, left(coalesce(p_reason, ''), 300), now())
  on conflict (listing_id) do update set reason = excluded.reason, flagged_at = excluded.flagged_at;
$$;

revoke all on function public.flag_listing_for_ai(uuid, text) from public, anon, authenticated;

-- Admins : état de l'IA pour les annonces qui ont une analyse ou un signalement.
create or replace function public.admin_list_listing_ai_status()
returns table (listing_id uuid, analysis_generated_at timestamptz, flag_reason text, flagged_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.viewer_is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;

  return query
  select coalesce(analysis.listing_id, flag.listing_id), analysis.generated_at, flag.reason, flag.flagged_at
  from public.ma_listing_analyses analysis
  full join public.ma_listing_ai_flags flag on flag.listing_id = analysis.listing_id;
end;
$$;

revoke all on function public.admin_list_listing_ai_status() from public, anon;
grant execute on function public.admin_list_listing_ai_status() to authenticated;

-- Admins : efface l'analyse enregistrée et le signalement d'une annonce.
create or replace function public.clear_listing_analysis(p_listing uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.viewer_is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;

  delete from public.ma_listing_analyses where listing_id = p_listing;
  delete from public.ma_listing_ai_flags where listing_id = p_listing;
end;
$$;

revoke all on function public.clear_listing_analysis(uuid) from public, anon;
grant execute on function public.clear_listing_analysis(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.flag_listing_for_ai(uuid, text) to service_role;
  end if;
end;
$$;
