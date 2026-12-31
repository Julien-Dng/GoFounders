-- Foundeel : un cédant peut supprimer son brouillon ou son annonce (« Impossible de supprimer cette annonce »).
-- Ce projet Supabase n'a pas les droits par défaut habituels (voir 2026-10-12-service-role-grants.sql) : la règle
-- ma_listings_delete_own existait, mais le droit de supprimer n'avait jamais été accordé. Rejouable.
--
-- La règle d'accès limite la suppression à ses propres annonces ; le déclencheur protect_unlocked_listing refuse celle
-- d'une annonce déjà débloquée par un repreneur (elle se retire, elle ne se supprime pas).
grant delete on public.ma_listings to authenticated;

select case when has_table_privilege('authenticated', 'public.ma_listings', 'delete')
  then 'OK : suppression autorisée' else 'ÉCHEC : droit toujours absent' end as resultat;
