-- Indique quelles migrations récentes (V6 depuis le 18 octobre, puis refonte-reprise) sont déjà passées dans cette base.
-- À lancer dans le SQL Editor de Supabase : lecture seule, ne modifie rien.
-- Ensuite, exécuter dans l'ordre toutes les migrations à partir de la première marquée « à exécuter ».

select migration, case when passee then 'déjà passée' else 'À EXÉCUTER' end as etat
from (values
  (-1, '2026-10-18-projets-entree-capital.sql',       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'open_to_equity')),
  (0, '2026-10-19-projets-confidentiels-nda.sql',     exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'nda_required')),
  (1, '2026-10-20a-role-pro.sql',                     exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'profile_role' and e.enumlabel = 'pro')),
  (2, '2026-10-20b-offres-reprise.sql',               exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'buyer_plus_until')),
  (3, '2026-10-21-moderation-verification-stats.sql', exists (select 1 from pg_proc where proname = 'moderate_ma_listing')),
  (4, '2026-10-22-reprise-moderation-stats-pros.sql', exists (select 1 from pg_proc where proname = 'get_my_pro_stats')),
  (5, '2026-10-23-ventes-reussies.sql',               to_regclass('public.ma_success_stories') is not null),
  (6, '2026-10-24-paiements-stripe.sql',              to_regclass('public.payments') is not null),
  (7, '2026-10-25-contact.sql',                       to_regclass('public.contact_messages') is not null),
  (8, '2026-10-26-annonces-enrichies.sql',            exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ma_listings' and column_name = 'revenue_history')),
  (9, '2026-10-27-vitrine-associes.sql',              exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'public_listing')),
  (10, '2026-10-28-lancement.sql',                    to_regclass('public.ma_access_requests') is not null),
  (11, '2026-11-05-associes-offres.sql',              exists (select 1 from pg_proc where proname = 'free_quota_limits')),
  (12, '2026-11-05e-mise-en-relation-directe.sql',    exists (select 1 from pg_proc where proname = 'unlock_listing_contact')),
  (13, '2026-11-05f-inviter-associe.sql',             exists (select 1 from pg_proc where proname = 'invite_to_project')),
  (14, '2026-11-05g-paiements-colonnes.sql',          exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'payments' and column_name = 'listing_id')),
  (15, '2026-11-11-titre-annonce.sql',                exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ma_listings' and column_name = 'public_title')),
  (16, '2026-11-13-compte-multi-usages.sql',          exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'usages')),
  (17, '2026-11-15-objectifs-automatiques.sql',      exists (select 1 from pg_proc where proname = 'set_associate_offer')),
  (18, '2026-11-16-favoris.sql',                     exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'listing_favorites')),
  (19, '2026-11-17-visibilite-contact.sql',          exists (select 1 from pg_proc where proname = 'project_presented')),
  (20, '2026-11-24-favoris-membres.sql',             exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'member_favorites')),
  (21, '2026-11-25-apport-associe.sql',              exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'investment_readiness')),
  (22, '2026-11-26-profil-associe-commence.sql',     exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'associate_started_at')),
  (23, '2026-12-05-0-statuts-annonces.sql (seul)',  not exists (select 1 from pg_type where typname = 'ma_listing_status')
                                                     or exists (select 1 from pg_enum value join pg_type type on type.oid = value.enumtypid where type.typname = 'ma_listing_status' and value.enumlabel = 'refused')),
  (23.5, '2026-12-05-annonces-brouillons-corrections.sql', exists (select 1 from pg_constraint where conname = 'ma_listings_submitted_fields')),
  (24, '2026-12-05b-recherche-reprise-cession.sql',  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'ma_fields_purpose')),
  (25, '2026-12-06-inscription-reprise-et-cession.sql', exists (select 1 from pg_proc where proname = 'route_signup_ma_fields' and prosrc like '%cession_sector%')),
  (26, '2026-12-09-conservation-donnees.sql',          exists (select 1 from pg_proc where proname = 'purge_expired_data')),
  (27, '2026-12-09b-options-nda.sql',                  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ma_listings' and column_name = 'nda_options')),
  (28, '2026-12-10-photo-associes.sql',                exists (select 1 from pg_proc where proname = 'has_profile_photo')),
  (29, '2026-12-10b-fiche-pro.sql',                   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'pro_details')),
  (30, '2026-12-10c-fiche-associe.sql',               exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'associate_details')),
  (31, '2026-12-10d-inscription-fiches.sql',           exists (select 1 from pg_proc where proname = 'handle_new_auth_user' and prosrc like '%associate_details_valid%')),
  (32, '2026-12-14-pro-modes-intervention.sql',       exists (select 1 from pg_proc where proname = 'pro_details_valid' and prosrc like '%on_site%')),
  (33, '2026-12-15-photo-vitrine-associes.sql',       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'public_photo')),
  (34, '2026-12-15b-retrait-photos-annonces.sql (si besoin)', not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ma_listings' and column_name in ('photo_paths', 'public_photo_paths'))),
  (35, '2026-12-15c-verification-nouvel-essai.sql',   exists (select 1 from pg_proc where proname = 'resubmit_listing_verification')),
  (36, '2026-12-15d-verification-explicite.sql',      exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ma_listings' and column_name = 'verified_checks')),
  (37, '2026-12-15e-indicateurs-secteur.sql',         exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ma_listings' and column_name = 'sector_metrics')),
  (38, '2026-12-16-fiche-projet.sql',                exists (select 1 from pg_proc where proname = 'project_role_complete')),
  (39, '2026-12-16b-logo-projet.sql',                 exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'projects' and column_name = 'logo_url')),
  (40, '2026-12-16c-vitrine-associes-visibles.sql',   exists (select 1 from pg_proc where proname = 'list_public_marketplace' and prosrc like '%profile.is_visible%')),
  (41, '2026-12-16d-vitrine-prenom-associes.sql',     exists (select 1 from pg_proc where proname = 'short_display_name')),
  (42, '2026-12-16e-vitrine-projets.sql',              exists (select 1 from pg_proc where proname = 'list_public_marketplace' and prosrc like '%tagline%'))
) as check_list(ordre, migration, passee)
order by ordre;
