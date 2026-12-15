-- Fiches projet complètes pour les comptes de test (@gofounders.test). NE PAS exécuter en production.
-- Pour voir le rendu de /profil/:id (fiche projet), des cartes de /recherche et de « Mon projet ».
-- À lancer dans le SQL Editor de Supabase APRÈS 2026-12-16-fiche-projet.sql, comptes-test.sql et demo-complete.sql.
-- Relançable. Le déclencheur de 2026-12-16 recalcule looking_for, skills_needed et open_to_equity à partir des rôles.
--
--   Kinéo (porteur.sante@…)           Prototype, deux rôles (accordéon), équipe, premiers résultats, NDA
--   Panier Local (porteur.food@…)     Idée, porteur seul (pas d'équipe), deux rôles
--   Atelier Réparable (porteur.industrie@…)   Activité en croissance, un rôle (carte « Associé recherché »)
--   LogiFlow (entrepreneur.free@…)     Prototype, un rôle
--   GreenCart (entrepreneur.pro@…)     Produit lancé, trois rôles

-- Kinéo : le plus complet.
update public.projects set
  name = 'Kinéo', sector = 'Santé', stage = 'mvp', location = 'Paris',
  description = 'Kinéo aide les patients à faire leurs exercices de rééducation entre deux séances de kinésithérapie : '
    || 'programme envoyé par le kiné, vidéos courtes, rappels et suivi de la douleur. Le kiné voit qui décroche et adapte le programme.',
  project_details = '{
    "tagline": "Les exercices de rééducation suivis entre deux séances",
    "already_built": "Prototype mobile testé pendant trois mois avec douze cabinets parisiens et leurs patients.",
    "to_build": "Version publique sur les stores, tableau de bord des cabinets et abonnement mensuel.",
    "traction": {"users": 340, "customers": 12, "monthly_revenue": null},
    "work_mode": "mixte",
    "team": "Nadia, kinésithérapeute depuis dix ans, porte le projet et le lien avec les cabinets. Un développeur freelance a construit le prototype.",
    "team_skills": ["Kinésithérapie", "Relation patients", "Réseau de cabinets"],
    "motivation": "Un patient sur deux abandonne ses exercices entre deux séances : nous voulons l''aider à tenir jusqu''au bout.",
    "roles": [
      {"role": "Associé technique", "skills": ["React Native", "Node.js", "Données de santé"],
       "responsibilities": "Reprendre le prototype, construire la version publique et choisir un hébergeur de données de santé certifié.",
       "commitment": "temps_plein", "start": "des_que_possible", "remuneration": "apres_revenus", "equity": "10_25", "contribution": "a_discuter"},
      {"role": "Associé commercial", "skills": ["Vente B2B", "Santé"],
       "responsibilities": "Signer les cinquante premiers cabinets payants et construire les partenariats avec les écoles de kiné.",
       "commitment": "temps_partiel", "start": "trois_mois", "remuneration": "aucune", "equity": "moins_10", "contribution": "non"}
    ]}'::jsonb,
  nda_required = true, is_active = true,
  confidential_details = 'Prototype testé dans 12 cabinets parisiens, 340 patients actifs, 68 % encore actifs après six semaines. '
    || 'Discussion engagée avec une mutuelle pour un remboursement des abonnements. Prévisionnel : 1 200 cabinets abonnés à 39 € par mois d''ici trois ans.'
where owner_id = 'a1000000-0000-4000-8000-000000000007';

-- Panier Local : au stade de l'idée, porteur seul.
update public.projects set
  name = 'Panier Local', sector = 'Commerce', stage = 'idea', location = 'Lille',
  description = 'Plateforme de commande groupée entre producteurs locaux et épiceries indépendantes : une seule commande, '
    || 'une seule livraison par semaine, des prix négociés pour tous.',
  project_details = '{
    "tagline": "Les produits locaux commandés aussi simplement qu''au grossiste",
    "already_built": "Lettres d''intention signées par des épiceries et des producteurs de la métropole lilloise.",
    "to_build": "Outil de commande groupée et première tournée de livraison.",
    "work_mode": "sur_place",
    "motivation": "Rendre les produits locaux aussi simples à commander que ceux des grossistes.",
    "roles": [
      {"role": "Associé commercial", "skills": ["Négociation", "Vente B2B"],
       "responsibilities": "Signer les premières épiceries et animer le réseau de producteurs.",
       "commitment": "temps_plein", "start": "trois_mois", "remuneration": "aucune", "equity": "25_50", "contribution": "non"},
      {"role": "Associé opérations", "skills": ["Logistique", "Achats"],
       "responsibilities": "Organiser les tournées de livraison et le stockage.",
       "commitment": "temps_partiel", "start": "trois_mois", "remuneration": "aucune", "equity": "10_25", "contribution": "a_discuter"}
    ]}'::jsonb,
  is_active = true, public_listing = true,
  confidential_details = 'Lettres d''intention signées par 18 épiceries et 9 producteurs. Partenariat logistique en discussion avec une coopérative de transport.'
where owner_id = 'a1000000-0000-4000-8000-000000000008';

-- Atelier Réparable : un seul rôle.
update public.projects set
  name = 'Atelier Réparable', sector = 'Industrie', stage = 'established', location = 'Nantes',
  description = 'Atelier de reconditionnement d''électroménager vendu en ligne et en boutique avec une garantie de deux ans. '
    || 'Le second atelier et les contrats avec les bailleurs sociaux demandent de structurer les finances.',
  project_details = '{
    "tagline": "L''électroménager reconditionné, garanti deux ans",
    "already_built": "Atelier en activité depuis trois ans, ventes en ligne et en boutique.",
    "to_build": "Second atelier à Angers et contrats avec des bailleurs sociaux.",
    "traction": {"users": null, "customers": 1200, "monthly_revenue": 38000},
    "work_mode": "mixte",
    "team": "Hugo, fondateur, et deux techniciens réparateurs salariés.",
    "team_skills": ["Réparation", "Vente en ligne", "Gestion d''atelier"],
    "motivation": "Faire durer les appareils plutôt que les jeter.",
    "roles": [
      {"role": "Associé finance", "skills": ["Finance", "Levée de fonds", "Relations bancaires"],
       "responsibilities": "Piloter les finances, préparer la levée de fonds du second atelier et les relations bancaires.",
       "commitment": "temps_plein", "start": "six_mois", "remuneration": "des_depart", "equity": "moins_10", "contribution": "oui"}
    ]}'::jsonb,
  nda_required = false, is_active = true,
  confidential_details = 'Chiffre d''affaires 2025 : 456 000 €, marge brute 41 %. Devis du second atelier : 180 000 €.'
where owner_id = 'a1000000-0000-4000-8000-000000000009';

-- LogiFlow (entrepreneur.free) : un rôle.
update public.projects set
  stage = 'mvp',
  description = 'Logiciel de suivi des livraisons pour les transporteurs régionaux : tournées, preuves de livraison et alertes clients.',
  project_details = '{
    "tagline": "Le suivi des livraisons pensé pour les transporteurs régionaux",
    "already_built": "Version de test utilisée par deux transporteurs bretons.",
    "to_build": "Application chauffeur et facturation automatique.",
    "traction": {"users": 45, "customers": 2, "monthly_revenue": 600},
    "work_mode": "distance",
    "team": "Fondateur ancien exploitant transport, seul pour l''instant.",
    "team_skills": ["Transport", "Exploitation"],
    "motivation": "Les petits transporteurs n''ont pas d''outil à leur taille.",
    "roles": [
      {"role": "Associé technique", "skills": ["Angular", "Node.js", "Cartographie"],
       "responsibilities": "Construire l''application chauffeur et fiabiliser la plateforme.",
       "commitment": "temps_partiel", "start": "des_que_possible", "remuneration": "a_discuter", "equity": "a_discuter", "contribution": "non"}
    ]}'::jsonb,
  is_active = true
where owner_id = (select id from auth.users where email = 'entrepreneur.free@gofounders.test');

-- GreenCart (entrepreneur.pro) : trois rôles.
update public.projects set
  stage = 'growth',
  description = 'Boutique en ligne de produits ménagers écologiques livrés en vrac dans des contenants consignés, déjà rentable.',
  project_details = '{
    "tagline": "Les produits ménagers écologiques livrés en vrac",
    "already_built": "Boutique en ligne rentable, livraisons à Bordeaux et Toulouse.",
    "to_build": "Ouverture de Lyon et abonnement mensuel.",
    "traction": {"users": 5200, "customers": 1450, "monthly_revenue": 24000},
    "work_mode": "mixte",
    "team": "Deux fondatrices, une logisticienne et un préparateur de commandes.",
    "team_skills": ["E-commerce", "Logistique", "Sourcing"],
    "motivation": "Rendre le zéro déchet aussi pratique qu''une commande en ligne classique.",
    "roles": [
      {"role": "Associé marketing", "skills": ["SEO", "Acquisition", "CRM"],
       "responsibilities": "Faire grandir l''acquisition et lancer l''abonnement.",
       "commitment": "temps_plein", "start": "des_que_possible", "remuneration": "des_depart", "equity": "moins_10", "contribution": "a_discuter"},
      {"role": "Associé opérations", "skills": ["Logistique", "Supply chain"],
       "responsibilities": "Ouvrir l''entrepôt de Lyon et optimiser les tournées de consigne.",
       "commitment": "temps_plein", "start": "trois_mois", "remuneration": "des_depart", "equity": "moins_10", "contribution": "non"},
      {"role": "Associé finance", "skills": ["Finance", "Levée de fonds"],
       "responsibilities": "Préparer la levée de fonds de l''ouverture de Lyon.",
       "commitment": "quelques_heures", "start": "six_mois", "remuneration": "aucune", "equity": "moins_10", "contribution": "oui"}
    ]}'::jsonb,
  is_active = true
where owner_id = (select id from auth.users where email = 'entrepreneur.pro@gofounders.test');

-- Contrôle : projets publiés et leurs rôles.
select project.name, project.is_active, project.stage, project.looking_for,
       jsonb_array_length(project.project_details -> 'roles') as roles
from public.projects project
where project.project_details ? 'roles'
order by project.name;
