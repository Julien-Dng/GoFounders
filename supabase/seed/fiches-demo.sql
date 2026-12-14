-- Fiches de démonstration pour les comptes de test (@gofounders.test). NE PAS exécuter en production.
-- Remplit, pour voir le rendu de /profil/:id et /pros/:id, trois niveaux de fiche :
--   complète (tout renseigné), inscription seulement (choix rapides de l'inscription), vide (rien en plus).
-- À lancer dans le SQL Editor de Supabase après 2026-12-10d-inscription-fiches.sql, pros-demo.sql et photos-demo.sql.
-- Relançable.

-- Associés.
update public.profiles profile
set associate_details = case account.email
  -- Complètes.
  when 'associe.commercial@gofounders.test' then '{"wanted_project":"Un projet B2B ou SaaS avec un produit déjà lancé, pour construire la stratégie commerciale avec les fondateurs","role":"commercial","sectors":["services_b2b","saas"],"mobility":"mixte"}'::jsonb
  when 'associe.cto@gofounders.test' then '{"wanted_project":"Une équipe qui a validé son marché et cherche un associé technique pour construire et faire grandir le produit","role":"technique","sectors":["saas","sante"],"mobility":"distance"}'::jsonb
  when 'associe.finance@gofounders.test' then '{"wanted_project":"Une PME ou un projet en croissance qui a besoin de structurer ses finances et de préparer une levée ou une reprise","role":"finance","sectors":["services_b2b","industrie","commerce"],"mobility":"sur_place"}'::jsonb
  -- Inscription seulement.
  when 'associe.design@gofounders.test' then '{"role":"produit","mobility":"mixte"}'::jsonb
  when 'talent.pro@gofounders.test' then '{"role":"marketing","mobility":"distance"}'::jsonb
  -- Vide : talent.free@gofounders.test.
  else '{}'::jsonb
end
from auth.users account
where account.id = profile.id
  and account.email like '%@gofounders.test'
  and profile.associate_offered_at is not null;

-- Pros de l'annuaire.
update public.profiles profile
set pro_details = case account.email
  -- Complètes.
  when 'pro.cession1@gofounders.test' then '{"tagline":"Conseil en cession et reprise de TPE et PME","services":["preparer_cession","valoriser","rechercher_repreneur","negociation"],"client_types":["tpe","pme","cession","reprise"],"coverage":"national","on_site":true,"remote":true}'::jsonb
  when 'pro.comptable1@gofounders.test' then '{"tagline":"Audit d’acquisition et accompagnement des repreneurs","services":["audit","valoriser","fiscalite","financement"],"client_types":["tpe","reprise","fonds_commerce"],"coverage":"regional","on_site":true,"remote":false}'::jsonb
  when 'pro.avocat1@gofounders.test' then '{"tagline":"Protocoles de cession et garanties d’actif et de passif","services":["juridique","negociation","audit"],"client_types":["pme","cession","reprise"],"coverage":"national","on_site":true,"remote":true}'::jsonb
  -- Inscription seulement.
  when 'pro.cession2@gofounders.test' then '{"services":["rechercher_repreneur","negociation"],"on_site":true,"remote":true}'::jsonb
  when 'pro.comptable2@gofounders.test' then '{"services":["fiscalite","valoriser"]}'::jsonb
  -- Vides : pro.avocat2, pro.notaire1, pro.autre1.
  else '{}'::jsonb
end
from auth.users account
where account.id = profile.id
  and account.email like '%@gofounders.test'
  and profile.role = 'pro';

-- Contrôle.
select account.email, profile.role, profile.associate_details, profile.pro_details
from public.profiles profile
join auth.users account on account.id = profile.id
where account.email like '%@gofounders.test' and (profile.associate_offered_at is not null or profile.role = 'pro')
order by profile.role, account.email;
