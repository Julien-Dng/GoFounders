#!/bin/bash
# Tests de sécurité du compte multi-usages (2026-11-13-compte-multi-usages.sql, 2026-11-15-objectifs-automatiques.sql,
# 2026-11-16-favoris.sql, 2026-11-17-visibilite-contact.sql, 2026-11-24-favoris-membres.sql,
# 2026-11-25-apport-associe.sql, 2026-11-26-profil-associe-commence.sql, 2026-12-10b-fiche-pro.sql, 2026-12-10c-fiche-associe.sql, 2026-12-10d-inscription-fiches.sql, 2026-12-14-pro-modes-intervention.sql), sur une base de test locale
# avec comptes-test.sql, annonces-demo.sql et demo-complete.sql. Chaque cas est annulé (ROLLBACK).
# Usage : D=<dossier du socket> bash supabase/tests/compte-multi-usages.sh
D=${D:-/var/tmp/pgtest}
# r : exécuté en tant que membre puis annulé (ROLLBACK) ; c : validé (COMMIT)
run() { out=$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL
begin; set local role authenticated; set local request.jwt.claim.sub = '$2';
$3;
$4;
SQL
); res=$(echo "$out" | grep -v '^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$' | tr '\n' ' ' | sed 's/psql:<stdin>:[0-9]*: //;s/CONTEXT.*//;s/DETAIL.*//' | cut -c1-90); ok=KO; [[ "$res" == $5* ]] && ok=ok; printf '%-3s %-62s -> %s\n' "$ok" "$1" "$res"; }
r() { run "$1" "$2" "$3" "rollback" "$4"; }
U=a1000000-0000-4000-8000-0000000000; L=c1000000-0000-4000-8000-0000000000
N=${U}07; JU=${U}08; A=${U}10; IN=${U}11; BR=${U}12; CA=${U}13; T=${U}06; SA=${U}05; LU=${U}04; M=${U}01; K=${U}02
BIO="Ancien directeur financier, j accompagne les petites entreprises dans leur croissance"
COMPLET="update profiles set title='Directeur financier', skills=array['Finance'], bio='$BIO', photo_url='https://exemple.fr/lu.jpg' where id='$LU'"
# Photo obligatoire pour apparaître comme associé (2026-12-10-photo-associes.sql) : les associés du jeu de test en ont une.
psql -h $D -p 5499 -U postgres -d tr -qtA -c "update profiles set photo_url = 'https://exemple.fr/' || id || '.jpg' where associate_offered_at is not null and coalesce(photo_url, '') = ''" > /dev/null
# Projet présenté (2026-12-16-fiche-projet.sql) : présentation, stade et un rôle complet, en brouillon.
ROLE='{"roles": [{"role": "Associé commercial", "skills": ["Commerce"], "commitment": "temps_partiel", "remuneration": "a_discuter", "equity": "a_discuter"}]}'
PROJET="insert into projects (owner_id, name, description, stage, project_details, is_active) values ('$LU','Atelier','$BIO','idea','$ROLE'::jsonb,false)"
echo "== Consulter : tout membre voit les associés visibles et les projets publiés"
r "Associé voit un porteur de projet"            $A  "select count(*) from profiles where id='$N'" 1
r "Associé voit un autre associé visible"        $A  "select count(*) from profiles where id='$BR'" 1
r "Repreneur voit un associé visible"            $LU "select count(*) from profiles where id='$A'" 1
r "Repreneur voit les projets publiés"           $T  "select count(*) > 0 from projects" t
r "Porteur ne voit pas un cédant"                $N  "select count(*) from profiles where id='$K'" 0
r "Repreneur ne voit pas un autre repreneur"     $LU "select count(*) from profiles where id='$SA'" 0
r "Repreneur voit le cédant avec qui il échange" $T  "select count(*) from profiles where id='$M'" 1
r "Profil retiré : plus visible des membres"     $A  "select set_associate_offer(false) is null; set local request.jwt.claim.sub = '$LU'; select count(*) from profiles where id='$A'" "t 0"
r "Visiteur : aucun profil"                      "" "select count(*) from profiles" 0
echo "== Visibilité : un seul réglage, la vitrine en option"
r "Objectif « associé » + compétence : pas visible" $LU "update profiles set usages = array['reprise','associe'], skills = array['Finance'] where id='$LU'; select is_associate('$LU')" f
r "Proposer un profil incomplet : refusé"        $LU "update profiles set skills = array['Finance'] where id='$LU'; select set_associate_offer(true)" "ERROR:  PROFIL_ASSOCIE_INCOMPLET"
r "Proposer un profil complet : visible"         $LU "$COMPLET; select set_associate_offer(true) is not null; select 'associe' = any(usages), is_associate('$LU') from profiles where id='$LU'" "t t|t"
r "Sans photo : proposer refusé"                 $LU "$COMPLET; update profiles set photo_url = null where id='$LU'; select set_associate_offer(true)" "ERROR:  PHOTO_REQUISE"
r "Photo supprimée : plus visible"               $A  "update profiles set photo_url = null where id='$A'; set local request.jwt.claim.sub = '$LU'; select is_associate('$A'), count(*) from profiles where id='$A'" "f|0"
r "Photo supprimée : absent de la vitrine"       $A  "update profiles set photo_url = null where id='$A'; select count(*) from list_public_marketplace() where profile_id='$A'" 0
r "Photo remise : de nouveau visible"            $A  "update profiles set photo_url = null where id='$A'; update profiles set photo_url = 'https://exemple.fr/a.jpg' where id='$A'; select is_associate('$A')" t
r "Sans photo : écrit quand même aux porteurs"   $A  "update profiles set photo_url = null where id='$A'; select associate_profile_complete('$A')" t
r "Date de proposition non modifiable en direct" $LU "update profiles set associate_offered_at = now() where id='$LU'" "ERROR:  permission denied"
r "Retirer l'objectif ne retire pas le profil"   $A  "update profiles set usages = array['reprise'] where id='$A'; select is_associate('$A')" t
r "Retirer la proposition retire la vitrine"     $A  "select set_associate_offer(false) is null; select is_associate('$A'), public_listing from profiles where id='$A'" "t f|f"
r "Vitrine impossible sans profil visible"       $LU "update profiles set public_listing = true where id='$LU'; select public_listing from profiles where id='$LU'" f
r "Vitrine d'un projet en brouillon : non"       $LU "$PROJET; update projects set public_listing = true where owner_id='$LU'; select public_listing from projects where owner_id='$LU'" f
echo "== Publier un projet : minimum exigé"
r "Projet en brouillon : aucun objectif"         $LU "insert into projects (owner_id, name, is_active) values ('$LU','T',false); select usages from profiles where id='$LU'" "{reprise}"
r "Projet incomplet publié : refusé"             $LU "insert into projects (owner_id, name, is_active) values ('$LU','T',true)" "ERROR:  PROJET_INCOMPLET"
r "Projet présenté publié : « Trouver des associés »" $LU "$PROJET; update projects set is_active = true where owner_id='$LU'; select usages from profiles where id='$LU'" "{reprise,projet}"
echo "== Objectifs ajoutés après une action"
r "Annonce déposée : « Vendre »"                 $A  "insert into ma_listings (owner_id, sector, region, public_summary) values ('$A','Services','Bretagne','Test de publication par un associé'); select 'cession' = any(usages) from profiles where id='$A'" t
r "Dossier débloqué : « Reprendre »"             $A  "select request_listing_access('${L}03','',true,'ma-v0-provisoire-2026-10-28'); select simulate_listing_purchase('INTRO','${L}03',null); select 'reprise' = any(usages) from profiles where id='$A'" "pending  t"
r "Fonction d'ajout non appelable"               $A  "select add_profile_usage('$A','projet')" "ERROR:  permission denied"
r "Usage inconnu refusé"                         $LU "update profiles set usages = array['admin'] where id='$LU'" "ERROR:  new row for relation \"profiles\" violates check"
r "Rôle toujours non modifiable par le membre"   $LU "update profiles set role='pro' where id='$LU'" ERROR
echo "== Contacter"
r "Porteur sans projet présenté → associé"       $LU "insert into conversations (participant_a, participant_b) values ('$LU','$A')" "ERROR:  PROJET_INCOMPLET"
r "Porteur, brouillon présenté → associé"        $LU "$PROJET; insert into conversations (participant_a, participant_b) values ('$LU','$A') returning context" projet
r "Brouillon lisible par l'associé contacté"     $LU "$PROJET; insert into conversations (participant_a, participant_b) values ('$LU','$A'); set local request.jwt.claim.sub = '$A'; select count(*) from projects where owner_id='$LU'" 1
r "… mais pas par les autres membres"            $LU "$PROJET; insert into conversations (participant_a, participant_b) values ('$LU','$A'); set local request.jwt.claim.sub = '$T'; select count(*) from projects where owner_id='$LU'" 0
r "… ni sa partie confidentielle"                $LU "$PROJET; update projects set confidential_details = 'Secret' where owner_id='$LU'; insert into conversations (participant_a, participant_b) values ('$LU','$A'); set local request.jwt.claim.sub = '$A'; select coalesce(get_project_confidential((select id from projects where owner_id='$LU')),'(rien)')" "(rien)"
r "Profil d'associé incomplet → porteur"         $T  "insert into conversations (participant_a, participant_b) values ('$T','$N')" "ERROR:  PROFIL_ASSOCIE_INCOMPLET"
r "Associé discret (complet, non visible) → porteur" $LU "$COMPLET; insert into conversations (participant_a, participant_b) values ('$LU','$N') returning context; set local request.jwt.claim.sub = '$N'; select count(*) from profiles where id='$LU'" "projet 1"
r "Associé → porteur : pas de quota"             $LU "$COMPLET; insert into conversations (participant_a, participant_b) values ('$LU','$N'); select coalesce((select contacts from usage_counters where user_id='$LU'),0)" "0"
r "Garde-fou : 21e conversation du jour refusée" $LU "reset role; set local request.jwt.claim.sub = ''; insert into conversations (participant_a, participant_b, context) select '$LU', id, 'pro' from profiles where id <> '$LU' limit 20; set local request.jwt.claim.sub = '$LU'; set local role authenticated; $COMPLET; insert into conversations (participant_a, participant_b) values ('$LU','$JU')" "ERROR:  LIMITE_CONTACTS_JOUR"
echo "== Projets"
r "Partie confidentielle toujours protégée"      $A  "select coalesce(get_project_confidential((select id from projects where owner_id='$N')),'(rien)')" "(rien)"
r "Demande d'accès : refusée sans profil complet" $T "select request_project_access((select id from projects where owner_id='$N'), true, 'v0-provisoire-2026-10-19')" "ERROR:  ACCES_RESERVE_ASSOCIES"
r "Demande d'accès : acceptée pour un associé"   $CA "select request_project_access((select id from projects where owner_id='$N'), true, 'v0-provisoire-2026-10-19')" pending
r "Invitation d'un non-associé refusée"          $N  "select invite_to_project('$T')" "ERROR:  ASSOCIE_INTROUVABLE"
r "Invitation d'un associé acceptée"             $N  "select invite_to_project('$CA')" nda_required
echo "== Reprise : tout membre paie 50 € par entreprise"
r "Cédante ouvre le dossier d'une autre entreprise" $M "select request_listing_access('${L}03','',true,'ma-v0-provisoire-2026-10-28'); select simulate_listing_purchase('INTRO','${L}03',null); select left(contact_info,13) from get_ma_listing_detail('${L}03')" "pending  Karim Rahmani"
r "Porteur de projet sans paiement : rien"       $N  "select count(*) from get_ma_listing_detail('${L}03')" 0
r "Repreneur avec dossier payé : dossier lisible" $T "select left(contact_info,15) from get_ma_listing_detail('${L}01')" "Martine Bernard"
r "Tout membre peut publier une annonce"         $A  "insert into ma_listings (owner_id, sector, region, public_summary) values ('$A','Services','Bretagne','Test de publication par un associé'); select 'ok'" ok
echo "== Messagerie et quotas"
r "Repreneur → cédant après paiement (contexte)" $T  "insert into conversations (participant_a, participant_b) values ('$T','$K') returning context" "ERROR:  ROLE_CONTACT_INTERDIT"
r "Repreneur → cédant dossier payé"              $T  "delete from conversations where participant_a='$T' or participant_b='$T'; insert into conversations (participant_a, participant_b) values ('$T','${U}03') returning context, listing_id" "annonce|${L}05"
r "Contexte « projet » falsifié refusé"          $T  "insert into conversations (participant_a, participant_b, context) values ('$T','${U}03','projet')" "ERROR:  ROLE_CONTACT_INTERDIT"
r "Entreprise falsifiée recalculée"              $T  "delete from conversations where participant_a='$T' or participant_b='$T'; insert into conversations (participant_a, participant_b, listing_id) values ('$T','${U}03','${L}03') returning listing_id" "${L}05"
r "Contexte non modifiable après coup"           $T  "update conversations set context='projet' where participant_a='$T'; select context from conversations where participant_a='$T' and participant_b='$M'" annonce
r "Associé → porteur : contexte projet, non compté" $BR "insert into conversations (participant_a, participant_b) values ('$BR','$JU') returning context; select coalesce((select contacts from usage_counters where user_id='$BR'),0)" "projet 0"
r "Porteur FREE → associé : compté"              $JU "insert into conversations (participant_a, participant_b) values ('$JU','$CA') returning context; select contacts from usage_counters where user_id='$JU'" "projet 1"
psql -h $D -p 5499 -U postgres -d tr -qc "insert into usage_counters (user_id, period, contacts) values ('$JU', current_quota_period(), 5) on conflict (user_id, period) do update set contacts = 5" >/dev/null
r "Porteur FREE : 6e contact du mois refusé"      $JU "insert into conversations (participant_a, participant_b) values ('$JU','$BR')" "ERROR:  FREE_QUOTA_CONTACTS"
psql -h $D -p 5499 -U postgres -d tr -qc "delete from usage_counters where user_id='$JU'" >/dev/null
r "Quota affiché : porteur PRO sans limite"       $N  "select contacts_limit is null from get_my_quota()" t
r "Quota affiché : porteur FREE limité à 5"       $JU "select contacts_limit from get_my_quota()" 5
r "Quota affiché : repreneur sans limite"         $T  "select contacts_limit is null from get_my_quota()" t
r "Associé et repreneur ne peuvent pas s'écrire" $A  "insert into conversations (participant_a, participant_b) values ('$A','$LU')" "ERROR:  ROLE_CONTACT_INTERDIT"
echo "== Vitrine publique"
run "Vitrine : associés et projets listés"       "" "set local role anon" "select string_agg(kind||':'||n, ' ') from (select kind, count(*) n from list_public_marketplace() group by kind order by kind) x; rollback" "project"
echo "== Favoris d'entreprises"
r "Ajouter une annonce publique en favori"      $LU "insert into listing_favorites (user_id, listing_id) values ('$LU','${L}03'); select count(*) from list_my_favorite_listings()" 1
r "Annonce non relue : refusée"                  $LU "insert into listing_favorites (user_id, listing_id) values ('$LU','${L}04')" "ERROR:  new row violates row-level security"
r "Favori au nom d'un autre membre : refusé"     $LU "insert into listing_favorites (user_id, listing_id) values ('$A','${L}03')" "ERROR:  new row violates row-level security"
r "Les favoris d'un autre restent invisibles"    $LU "insert into listing_favorites (user_id, listing_id) values ('$LU','${L}03'); set local request.jwt.claim.sub = '$A'; select count(*) from listing_favorites" 0
r "Le cédant ne voit pas qui suit son annonce"   $LU "insert into listing_favorites (user_id, listing_id) values ('$LU','${L}03'); set local request.jwt.claim.sub = '$K'; select count(*) from listing_favorites where listing_id = '${L}03'" 0
r "Annonce retirée : disparaît de la liste"      $LU "insert into listing_favorites (user_id, listing_id) values ('$LU','${L}03'); reset role; update ma_listings set status = 'withdrawn' where id = '${L}03'; set local role authenticated; select count(*) from list_my_favorite_listings()" 0
r "Retirer un favori"                            $LU "insert into listing_favorites (user_id, listing_id) values ('$LU','${L}03'); delete from listing_favorites where listing_id = '${L}03'; select count(*) from listing_favorites" 0
r "Favori : n'ajoute aucun objectif"             $LU "insert into listing_favorites (user_id, listing_id) values ('$LU','${L}03'); select usages from profiles where id = '$LU'" "{reprise}"
echo "== Offre et facturation"
r "Historique : ses propres paiements"           $T  "select count(*) > 0, bool_and(listing_title is not null) from list_my_payments()" "t|t"
r "Historique : rien pour un autre membre"       $N  "select count(*) from list_my_payments()" 0
r "Historique : visiteur refusé"                 "" "set local role anon; select count(*) from list_my_payments()" "ERROR:  permission denied"
echo "== Favoris de projets et d'associés"
r "Associé visible en favori"                    $LU "insert into member_favorites (user_id, kind, target_id) values ('$LU','associate','$A'); select count(*) from list_my_member_favorites()" 1
r "Projet publié en favori"                      $LU "insert into member_favorites (user_id, kind, target_id) values ('$LU','project',(select id from projects where owner_id='$N')); select kind from list_my_member_favorites()" project
r "Profil non associé : refusé"                  $LU "insert into member_favorites (user_id, kind, target_id) values ('$LU','associate','$K')" "ERROR:  new row violates row-level security"
r "Projet en brouillon : refusé"                 $LU "$PROJET; set local request.jwt.claim.sub = '$A'; insert into member_favorites (user_id, kind, target_id) values ('$A','project',(select id from projects where owner_id='$LU'))" "ERROR:  new row violates row-level security"
r "Au nom d'un autre : refusé"                   $LU "insert into member_favorites (user_id, kind, target_id) values ('$A','associate','$BR')" "ERROR:  new row violates row-level security"
r "Invisibles pour la personne enregistrée"      $LU "insert into member_favorites (user_id, kind, target_id) values ('$LU','associate','$A'); set local request.jwt.claim.sub = '$A'; select count(*) from member_favorites" 0
r "Associé retiré : disparaît de la liste"       $LU "insert into member_favorites (user_id, kind, target_id) values ('$LU','associate','$A'); set local request.jwt.claim.sub = '$A'; select set_associate_offer(false) is null; set local request.jwt.claim.sub = '$LU'; select count(*) from list_my_member_favorites()" "t 0"
echo "== Apport de l'associé"
r "L'associé indique son apport"                 $A  "update profiles set investment_readiness = 'yes' where id='$A'; select investment_readiness from profiles where id='$A'" yes
r "Valeur inconnue refusée"                      $A  "update profiles set investment_readiness = 'beaucoup' where id='$A'" "ERROR:  new row for relation \"profiles\" violates check"
r "Lisible par un membre qui voit le profil"     $A  "update profiles set investment_readiness = 'discuss' where id='$A'; set local request.jwt.claim.sub = '$N'; select investment_readiness from profiles where id='$A'" discuss
r "Jamais sur la vitrine publique"               $A  "select count(*) from information_schema.routines where routine_name = 'list_public_marketplace' and routine_definition ilike '%investment_readiness%'" 0
r "Pas modifiable pour un autre membre"          $N  "update profiles set investment_readiness = 'yes' where id='$A'; select coalesce(investment_readiness,'-') from profiles where id='$A'" "-"

echo "== Profil d'associé commencé (2026-11-26-profil-associe-commence.sql) =="
r "Le membre marque son profil d'associé commencé" $N  "update profiles set associate_started_at = now() where id='$N'; select associate_started_at is not null from profiles where id='$N'" t
r "Commencé n'ouvre aucun droit d'associé"        $N  "update profiles set associate_started_at = now(), skills = array['Vente'] where id='$N'; select public.is_associate('$N')" f
r "Pas modifiable pour un autre membre"          $N  "update profiles set associate_started_at = now() where id='$A' and associate_started_at is null; select count(*) from profiles where id='$A' and associate_started_at > now() - interval '1 minute'" 0

echo "== Fiche d'un pro (2026-12-10b-fiche-pro.sql, 2026-12-10c-fiche-associe.sql, 2026-12-10d-inscription-fiches.sql) =="
P=$(psql -h $D -p 5499 -U postgres -d tr -qtA -c "select id from profiles where role = 'pro' order by id limit 1")
FICHE="update profiles set pro_details = '{\"tagline\":\"Conseil en cession\",\"services\":[\"valoriser\",\"negociation\"],\"client_types\":[\"tpe\"],\"coverage\":\"national\",\"remote\":true}' where id='$P'"
r "Le pro renseigne sa fiche"                    $P  "$FICHE; select pro_details->>'coverage' from profiles where id='$P'" national
r "Domaine hors liste refusé"                    $P  "update profiles set pro_details = '{\"services\":[\"inventé\"]}' where id='$P'" "ERROR:  new row for relation \"profiles\" violates check"
r "Clé inconnue refusée"                         $P  "update profiles set pro_details = '{\"avis\":5}' where id='$P'" "ERROR:  new row for relation \"profiles\" violates check"
r "Accroche de plus de 90 caractères refusée"    $P  "update profiles set pro_details = jsonb_build_object('tagline', repeat('a', 91)) where id='$P'" "ERROR:  new row for relation \"profiles\" violates check"
r "Pas modifiable pour un autre membre"          $A  "update profiles set pro_details = '{\"remote\":true}' where id='$P'; select count(*) from profiles where id='$P' and pro_details ? 'remote' and pro_details->>'tagline' is null" 0
r "Renvoyée par l'annuaire"                      $P  "$FICHE; select count(*) from list_pro_directory(null) where pro_details->>'tagline' = 'Conseil en cession'" 1
r "Sur place et à distance à la fois (12-14)"    $P  "update profiles set pro_details = '{\"on_site\":true,\"remote\":true}' where id='$P'; select pro_details->>'on_site', pro_details->>'remote' from profiles where id='$P'" "true|true"
r "Mode sur place non booléen refusé"            $P  "update profiles set pro_details = '{\"on_site\":\"oui\"}' where id='$P'" "ERROR:  new row for relation \"profiles\" violates check"

echo "== Fiche d'un associé (2026-12-10c-fiche-associe.sql, 2026-12-10d-inscription-fiches.sql) =="
SOUHAIT="update profiles set associate_details = '{\"wanted_project\":\"Un projet B2B déjà lancé\",\"role\":\"commercial\",\"sectors\":[\"saas\",\"services_b2b\"],\"mobility\":\"mixte\"}' where id='$A'"
r "L'associé décrit le projet souhaité"          $A  "$SOUHAIT; select associate_details->>'role' from profiles where id='$A'" commercial
r "Lisible par un membre qui voit le profil"     $A  "$SOUHAIT; set local request.jwt.claim.sub = '$N'; select associate_details->>'mobility' from profiles where id='$A'" mixte
r "Rôle hors liste refusé"                       $A  "update profiles set associate_details = '{\"role\":\"pdg\"}' where id='$A'" "ERROR:  new row for relation \"profiles\" violates check"
r "Plus de 4 secteurs refusés"                   $A  "update profiles set associate_details = '{\"sectors\":[\"saas\",\"sante\",\"finance\",\"impact\",\"industrie\"]}' where id='$A'" "ERROR:  new row for relation \"profiles\" violates check"
r "Texte de plus de 300 caractères refusé"       $A  "update profiles set associate_details = jsonb_build_object('wanted_project', repeat('a', 301)) where id='$A'" "ERROR:  new row for relation \"profiles\" violates check"
r "Pas modifiable pour un autre membre"          $N  "update profiles set associate_details = '{\"role\":\"technique\"}' where id='$A'; select count(*) from profiles where id='$A' and associate_details->>'role' = 'technique'" 0
r "Jamais sur la vitrine publique"               $A  "select count(*) from information_schema.routines where routine_name = 'list_public_marketplace' and routine_definition ilike '%associate_details%'" 0

echo "== Choix rapides de l'inscription (2026-12-10d-inscription-fiches.sql) =="
# s : exécuté en administrateur (création d'un compte dans auth.users) puis annulé.
s() { res=$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 -c "begin" -c "$2" -c "rollback" 2>&1 | grep -v '^BEGIN$\|^ROLLBACK$\|^INSERT' | tr '\n' ' ' | cut -c1-90); ok=KO; [[ "$res" == $3* ]] && ok=ok; printf '%-3s %-62s -> %s\n' "$ok" "$1" "$res"; }
NEW="insert into auth.users (id, email, raw_user_meta_data) values ('f0000000-0000-4000-8000-000000000001', 'nouveau@test.fr'"
s "Associé : rôle et mobilité copiés"              "$NEW, '{\"display_name\":\"A\",\"usages\":[\"associe\"],\"associate_details\":{\"role\":\"commercial\",\"mobility\":\"mixte\"}}'); select associate_details->>'role', associate_details->>'mobility' from profiles where email = 'nouveau@test.fr'" "commercial|mixte"
s "Associé : fiche de pro ignorée"                 "$NEW, '{\"display_name\":\"A\",\"usages\":[\"associe\"],\"pro_details\":{\"remote\":true}}'); select pro_details from profiles where email = 'nouveau@test.fr'" "{}"
s "Pro : domaines copiés"                          "$NEW, '{\"display_name\":\"P\",\"profile_type\":\"pro\",\"pro_details\":{\"services\":[\"juridique\"],\"remote\":true}}'); select pro_details->'services'->>0, pro_details->>'remote' from profiles where email = 'nouveau@test.fr'" "juridique|true"
s "Pro : modes sur place et à distance copiés"    "$NEW, '{\"display_name\":\"P\",\"profile_type\":\"pro\",\"pro_details\":{\"services\":[\"juridique\"],\"on_site\":true,\"remote\":true}}'); select pro_details->>'on_site', pro_details->>'remote' from profiles where email = 'nouveau@test.fr'" "true|true"
s "Pro : fiche d'associé ignorée"                  "$NEW, '{\"display_name\":\"P\",\"profile_type\":\"pro\",\"associate_details\":{\"role\":\"commercial\"}}'); select associate_details from profiles where email = 'nouveau@test.fr'" "{}"
s "Valeur hors liste : ignorée, compte créé"       "$NEW, '{\"display_name\":\"B\",\"usages\":[\"associe\"],\"associate_details\":{\"role\":\"pdg\"}}'); select count(*), max(associate_details::text) from profiles where email = 'nouveau@test.fr'" "1|{}"
