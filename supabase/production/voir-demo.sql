-- Avant l'ouverture au public : montre ce que supprimer-demo.sql va retirer et ce qui reste. Ne modifie RIEN.
-- À lancer dans le SQL Editor de Supabase, puis lire la colonne « action ».

with demo_users as (
  select id from auth.users where email like '%@gofounders.test'
),
demo_listings as (
  select id from public.ma_listings
  where owner_id in (select id from demo_users)
     or id::text ~ '^(b0|c0|c1)000000-0000-4000-8000-'
)
select
  case when users.id in (select id from demo_users) then 'SUPPRIMÉ' else 'gardé' end as action,
  'compte' as type,
  users.email::text as nom,
  case when profiles.is_admin then 'admin' else coalesce(profiles.plan::text, '') end as detail
from auth.users users
left join public.profiles profiles on profiles.id = users.id
union all
select
  case when listings.id in (select id from demo_listings) then 'SUPPRIMÉ' else 'gardé' end,
  'annonce',
  coalesce(listings.public_title, listings.sector, '') || ' · ' || coalesce(listings.region, ''),
  listings.status::text
from public.ma_listings listings
union all
select
  case when payments.stripe_session_id like 'cs_live_%' then 'gardé' else 'SUPPRIMÉ' end,
  'paiement',
  coalesce(payments.product, '') || ' · ' || coalesce(users.email::text, 'compte supprimé'),
  left(coalesce(payments.stripe_session_id, 'sans référence'), 8)
from public.payments payments
left join auth.users users on users.id = payments.user_id
order by 1 desc, 2, 3;
