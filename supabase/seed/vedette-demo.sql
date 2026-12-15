-- Plus d'annonces et de projets « En vedette », pour voir le carrousel « À la une » défiler sur /ma et /recherche.
-- NE PAS exécuter en production. À lancer dans le SQL Editor de Supabase APRÈS annonces-demo.sql et demo-complete.sql.
-- Relançable. Pour revenir à l'état d'origine : relancer annonces-demo.sql puis demo-complete.sql.
--
-- Annonces : 4 de plus en vedette parmi celles de vendeur.ma (agence, e-commerce, application, formation) et 2 de plus
--   parmi celles du jeu complet (salon de thé, garage), soit 10 en vedette (5 pages sur ordinateur, 10 sur mobile).
-- Projets : un projet est en vedette quand son porteur est en PRO ou PREMIUM ; Julien (Panier Local) et Hugo
--   (Atelier Réparable) passent en PRO, en plus de Nadia (Kinéo) et de Paul (comptes-test).

update public.ma_listings
set featured_until = now() + interval '30 days'
where id in (
  'c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000003',
  'c0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000009',
  'c1000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000006'
);

-- Exécuté en tant que postgres : autorisé par le trigger enforce_profile_entitlements.
update public.profiles
set plan = 'PRO', updated_at = now()
where id in ('a1000000-0000-4000-8000-000000000008', 'a1000000-0000-4000-8000-000000000009');

-- Contrôle : annonces publiées en vedette et projets dont le porteur est en PRO ou PREMIUM.
select 'annonces en vedette' as quoi, count(*) as nombre
from public.ma_listings
where featured_until > now() and status = 'active' and reviewed_at is not null
union all
select 'projets en vedette', count(*)
from public.projects project
join public.profiles owner on owner.id = project.owner_id
where project.is_active and owner.plan in ('PRO', 'PREMIUM');
