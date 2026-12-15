-- Indicateurs propres au type d'activité : le cédant choisit un type d'activité (liste fermée) et renseigne, s'il
-- le souhaite, les indicateurs qui comptent pour ce type (bail, couverts, MRR…). Tout est facultatif, déclaré par le
-- cédant et public comme le CA et la marge. À exécuter après 2026-12-15d-verification-explicite.sql. Rejouable.
--
-- Clés et bornes identiques à src/app/core/ma/activity-kinds.ts (METRIC_DEFS, LICENCES, ACTIVITY_KINDS).

alter table public.ma_listings add column if not exists activity_kind text;
alter table public.ma_listings add column if not exists sector_metrics jsonb not null default '{}'::jsonb;

create or replace function public.valid_sector_metrics(metrics jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  with limits(key, max_value) as (
    values
      ('surface_m2', 1000000), ('monthly_rent', 10000000), ('lease_years_left', 99), ('daily_covers', 100000),
      ('average_basket', 10000000), ('order_book_months', 120), ('recurring_clients_pct', 100),
      ('top_client_pct', 100), ('contract_revenue_pct', 100), ('capacity_use_pct', 100),
      ('orders_per_month', 100000000), ('repeat_customers_pct', 100), ('mrr', 100000000),
      ('active_customers', 100000000), ('churn_pct', 100)
  )
  select jsonb_typeof(metrics) = 'object'
    and not exists (
      select 1
      from jsonb_each(metrics) entry
      left join limits on limits.key = entry.key
      where case
        when entry.key = 'licence' then
          jsonb_typeof(entry.value) <> 'string'
          or (entry.value #>> '{}') not in ('licence_iv', 'licence_iii', 'restauration', 'petite_restauration', 'aucune')
        when limits.key is null then true
        else jsonb_typeof(entry.value) <> 'number'
          or (entry.value #>> '{}')::numeric < 0
          or (entry.value #>> '{}')::numeric > limits.max_value
      end
    );
$$;

alter table public.ma_listings drop constraint if exists ma_listings_activity_kind_check;
alter table public.ma_listings add constraint ma_listings_activity_kind_check check (
  activity_kind is null
  or activity_kind in ('commerce', 'restauration', 'artisanat', 'services', 'industrie', 'ecommerce', 'abonnement', 'autre')
);

alter table public.ma_listings drop constraint if exists ma_listings_sector_metrics_check;
alter table public.ma_listings add constraint ma_listings_sector_metrics_check
check (public.valid_sector_metrics(sector_metrics));

-- Publics, comme les autres chiffres déclarés de l'annonce.
grant select (activity_kind, sector_metrics) on public.ma_listings to anon, authenticated;
