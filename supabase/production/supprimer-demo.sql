-- Avant l'ouverture au public : retire tous les contenus fictifs (comptes @gofounders.test, leurs annonces, projets,
-- conversations, faux témoignages de vente) et les paiements de test (tout ce qui n'est pas un vrai paiement Stripe,
-- « cs_live_… »). DÉFINITIF. Lancer d'abord voir-demo.sql pour vérifier la liste. Relançable sans risque.
-- Les vrais comptes, leurs annonces et leurs projets ne sont pas touchés ; les dossiers fictifs qu'ils avaient ouverts
-- et leurs conversations avec un compte fictif disparaissent.
-- Tout se fait en une fois : à la moindre erreur, rien n'est supprimé.

do $$
declare
  demo_ids uuid[] := array(select id from auth.users where email like '%@gofounders.test');
  demo_listings uuid[] := array(
    select id from public.ma_listings
    where owner_id = any(demo_ids) or id::text ~ '^(b0|c0|c1)000000-0000-4000-8000-'
  );
begin
  if not exists (select 1 from public.profiles where is_admin and not (id = any(demo_ids))) then
    raise exception 'Arrêt : aucun vrai compte admin ne resterait. Passez d''abord votre compte en admin (supabase/seed/promouvoir-admin.sql).';
  end if;

  delete from public.payments where stripe_session_id is null or stripe_session_id not like 'cs_live_%';
  delete from public.ma_access_requests
  where buyer_id = any(demo_ids) or owner_id = any(demo_ids) or listing_id = any(demo_listings);
  delete from public.project_access_requests where requester_id = any(demo_ids) or owner_id = any(demo_ids);
  delete from public.conversations
  where participant_a = any(demo_ids) or participant_b = any(demo_ids) or listing_id = any(demo_listings);
  delete from public.member_favorites
  where target_id = any(demo_ids) or target_id in (select id from public.projects where owner_id = any(demo_ids));
  delete from public.premium_requests where user_id = any(demo_ids);
  delete from public.contact_messages where user_id = any(demo_ids);
  -- Vues, favoris, suivis, analyses, demandes de vérification et témoignages liés partent avec l'annonce ou le compte.
  delete from public.ma_listings where id = any(demo_listings);
  delete from public.projects where owner_id = any(demo_ids);
  delete from public.profiles where id = any(demo_ids);
  delete from auth.users where id = any(demo_ids);
end;
$$;

-- Attendu : 0 partout, sauf « vrais comptes gardés ».
select
  (select count(*) from auth.users where email like '%@gofounders.test') as comptes_fictifs,
  (select count(*) from public.ma_listings where id::text ~ '^(b0|c0|c1)000000-0000-4000-8000-') as annonces_fictives,
  (select count(*) from public.payments where stripe_session_id is null or stripe_session_id not like 'cs_live_%') as paiements_de_test,
  (select count(*) from auth.users) as vrais_comptes_gardes;
