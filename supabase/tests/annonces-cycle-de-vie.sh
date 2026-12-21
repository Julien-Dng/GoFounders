#!/usr/bin/env bash
# Tests du cycle de vie des annonces (2026-12-05-annonces-brouillons-corrections.sql) : brouillons privés, corrections
# demandées, refus définitif, repreneurs ayant déjà payé. Même base de test locale que compte-multi-usages.sh.
# Chaque cas est annulé (ROLLBACK). Usage : D=<dossier du socket> bash supabase/tests/annonces-cycle-de-vie.sh
D=${D:-/var/tmp/pgtest}
# t : préparation (superutilisateur, admin du test posé), puis requête en tant que membre $2, puis ROLLBACK
t() { out=$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL
begin;
update profiles set is_admin = true where id = '$ADM';
$3;
set local role authenticated; set local request.jwt.claim.sub = '$2';
$4;
rollback;
SQL
); res=$(echo "$out" | grep -v '^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^UPDATE\|^INSERT' | tr '\n' ' ' | sed 's/^ *//;s/psql:<stdin>:[0-9]*: //;s/CONTEXT.*//;s/DETAIL.*//' | cut -c1-90); ok=KO; [[ "$res" == $5* ]] && ok=ok; printf '%-3s %-62s -> %s\n' "$ok" "$1" "$res"; }
U=a1000000-0000-4000-8000-0000000000
M=${U}01; SA=${U}05; T=${U}06; N=${U}07; ADM=${U}08
L1=c1000000-0000-4000-8000-000000000001   # annonce publiée de M, débloquée par T, demande en attente de SA
DR=d0000000-0000-4000-8000-000000000001
CONV=$(psql -h $D -p 5499 -U postgres -d tr -qtA -c "select id from conversations where listing_id = '$L1' and '$T' in (participant_a, participant_b) limit 1")
AS_N="set local role authenticated; set local request.jwt.claim.sub = '$N'"
AS_ADM="set local role authenticated; set local request.jwt.claim.sub = '$ADM'"
BROUILLON="$AS_N; insert into ma_listings (id, owner_id, sector, region, public_summary, status) values ('$DR', '$N', '', '', '', 'draft'); reset role"
COMPLET="update ma_listings set sector = 'Boulangerie', region = 'Rhône', public_summary = 'Boulangerie de quartier, clientèle fidèle'"
CORRIGER="$AS_ADM; select moderate_ma_listing('$L1', 'request_changes', 'Ajoutez le chiffre d''affaires 2025'); reset role"
REFUSER="$AS_ADM; select moderate_ma_listing('$L1', 'reject', 'Annonce interdite sur la plateforme'); reset role"

echo "== Brouillons privés"
t "Un membre enregistre un brouillon vide"            $N   "$BROUILLON" "select status from ma_listings where id = '$DR'" draft
t "Brouillon : n'ajoute pas l'objectif « Vendre »"    $N   "$BROUILLON" "select usages from profiles where id = '$N'" "{projet}"
t "Brouillon : invisible des autres membres"          $T   "$BROUILLON" "select count(*) from ma_listings where id = '$DR'" 0
t "Brouillon : invisible des visiteurs"               ""   "$BROUILLON" "select count(*) from ma_listings where id = '$DR'" 0
t "Brouillon : dossier fermé à l'admin"               $ADM "$BROUILLON" "select count(*) from get_ma_listing_detail('$DR')" 0
t "Brouillon : absent de la modération"               $ADM "$BROUILLON" "select count(*) from admin_list_ma_listings('all') where id = '$DR'" 0
t "Brouillon : aucun admin prévenu"                   $ADM "$BROUILLON" "select count(*) from notifications where user_id = '$ADM' and title like 'Annonce%relire%'" 0
t "Brouillon : pas de demande d'accès possible"       $T   "$BROUILLON" "select request_listing_access('$DR', '', true, 'v1')" "ERROR:  ANNONCE_INDISPONIBLE"
t "Création directe en statut refusé interdite"       $N   "" "insert into ma_listings (owner_id, sector, region, public_summary, status) values ('$N', 'A', 'B', 'C', 'refused')" "ERROR:  STATUT_INVALIDE"
t "Brouillon incomplet : envoi refusé"                $N   "$BROUILLON" "update ma_listings set status = 'active' where id = '$DR'" "ERROR:  new row for relation \"ma_listings\" violates check"
t "Brouillon complet : envoyé en relecture"           $N   "$BROUILLON" "$COMPLET, status = 'active' where id = '$DR'; select status, reviewed_at is null, submitted_at is not null from get_my_ma_listings() where id = '$DR'" "active|t|t"
t "Envoi : objectif « Vendre » ajouté"                $N   "$BROUILLON" "$COMPLET, status = 'active' where id = '$DR'; select 'cession' = any(usages) from profiles where id = '$N'" t
t "Envoi : les admins sont prévenus"                  $N   "$BROUILLON" "$COMPLET, status = 'active' where id = '$DR'; reset role; select count(*) from notifications where user_id = '$ADM' and title like 'Annonce à relire%'" 1
t "Envoi : toujours pas publique"                     $N   "$BROUILLON; $AS_N; $COMPLET, status = 'active' where id = '$DR'" "set local request.jwt.claim.sub = '$T'; select count(*) from ma_listings where id = '$DR'" 0
t "Une annonce envoyée ne redevient pas brouillon"    $M   "" "update ma_listings set status = 'draft' where id = '$L1'" "ERROR:  DEJA_ENVOYEE"
t "L'auteur supprime son brouillon"                   $N   "$BROUILLON" "delete from ma_listings where id = '$DR'; select count(*) from ma_listings where id = '$DR'" 0

echo "== À corriger"
t "Motif obligatoire"                                 $ADM "" "select moderate_ma_listing('$L1', 'request_changes', '')" "ERROR:  Indiquez le motif"
t "Corrections demandées : annonce masquée"           $SA  "$CORRIGER" "select count(*) from ma_listings where id = '$L1'" 0
t "Corrections demandées : motif lisible par l'auteur" $M  "$CORRIGER" "select status, moderation_note from get_my_ma_listings() where id = '$L1'" "changes_requested|Ajoutez le chiffre"
t "Corrections demandées : e-mail au cédant"          $M   "$CORRIGER" "reset role; select count(*) from email_outbox where user_id = '$M' and template = 'listing_changes_requested'" 1
t "L'auteur ne pose pas ce statut lui-même"           $M   "" "update ma_listings set status = 'changes_requested' where id = '$L1'" "ERROR:  STATUT_RESERVE_MODERATION"
t "L'auteur corrige puis renvoie en relecture"        $M   "$CORRIGER" "update ma_listings set public_summary = 'Boulangerie, CA 2025 : 520 k€', status = 'active' where id = '$L1'; select status, reviewed_at is null from get_my_ma_listings() where id = '$L1'" "active|t"
t "Renvoi : admins prévenus de la correction"         $M   "$CORRIGER" "update ma_listings set status = 'active' where id = '$L1'; reset role; select count(*) from notifications where user_id = '$ADM' and title like 'Annonce corrigée%'" 1
t "Renvoi : pas publique avant relecture"             $M   "$CORRIGER; set local role authenticated; set local request.jwt.claim.sub = '$M'; update ma_listings set status = 'active' where id = '$L1'; reset role" "set local request.jwt.claim.sub = '$SA'; select count(*) from ma_listings where id = '$L1'" 0
t "Pas de nouveau déblocage pendant les corrections"  $SA  "$CORRIGER" "select simulate_listing_purchase('INTRO', '$L1')" "ERROR:  RIEN_A_DEBLOQUER"

echo "== Refusée"
t "Refus : annonce masquée"                           $SA  "$REFUSER" "select count(*) from ma_listings where id = '$L1'" 0
t "Refus : l'auteur ne la republie pas"               $M   "$REFUSER" "update ma_listings set status = 'active' where id = '$L1'" "ERROR:  ANNONCE_REFUSEE"
t "Refus : l'auteur ne la modifie plus"               $M   "$REFUSER" "update ma_listings set public_summary = 'Autre texte' where id = '$L1'" "ERROR:  ANNONCE_REFUSEE"
t "Refus : motif lisible par l'auteur"                $M   "$REFUSER" "select status, moderation_note from get_my_ma_listings() where id = '$L1'" "refused|Annonce interdite"
t "Refus : seul un admin rétablit"                    $ADM "$REFUSER" "select moderate_ma_listing('$L1', 'restore', 'Erreur de modération'); select status, reviewed_at is not null from get_ma_listing_detail('$L1')" "active|t"
t "Pas de publication d'une annonce refusée"          $ADM "$REFUSER" "select moderate_ma_listing('$L1', 'approve', null)" "ERROR:  Seule une annonce envoyée"
t "Refus : nouvelle demande d'accès impossible"       $SA  "$REFUSER" "select request_listing_access('$L1', 'Bonjour, je suis intéressé', true, 'v1')" "ERROR:  ANNONCE_INDISPONIBLE"
t "Refus : nouveau déblocage impossible"              $SA  "$REFUSER" "select simulate_listing_purchase('INTRO', '$L1')" "ERROR:  RIEN_A_DEBLOQUER"

echo "== Repreneurs ayant déjà payé"
t "Annonce refusée : le dossier reste lisible"        $T   "$REFUSER" "select count(*), bool_and(contact_info is not null) from get_ma_listing_detail('$L1')" "1|t"
t "À corriger : le dossier reste lisible"             $T   "$CORRIGER" "select count(*) from get_ma_listing_detail('$L1')" 1
t "Retirée par le cédant : le dossier reste lisible"  $T   "update ma_listings set status = 'withdrawn' where id = '$L1'" "select count(*) from get_ma_listing_detail('$L1')" 1
t "Vendue : le dossier reste lisible"                 $T   "update ma_listings set status = 'sold' where id = '$L1'" "select count(*) from get_ma_listing_detail('$L1')" 1
# Messages : la politique d'insertion vient de la base Supabase (hors dépôt) ; on vérifie la règle du dépôt, le
# déclencheur enforce_message_quota, en écrivant comme le membre (auth.uid()) sans politique RLS.
t "Annonce refusée : la conversation continue"        $T   "$REFUSER; set local request.jwt.claim.sub = '$T'; insert into messages (conversation_id, sender_id, content) values ('$CONV', '$T', 'Bonjour, où en est la vente ?')" "select count(*) from messages where conversation_id = '$CONV' and content like 'Bonjour, où%'" 1
t "Annonce refusée : le cédant répond"                $M   "$REFUSER; set local request.jwt.claim.sub = '$M'; insert into messages (conversation_id, sender_id, content) values ('$CONV', '$M', 'Je vous réponds')" "select count(*) from messages where conversation_id = '$CONV' and content = 'Je vous réponds'" 1
t "Annonce refusée : reste dans « Dossiers débloqués »" $T "$REFUSER" "select status from list_my_unlocked_listings() where listing_id = '$L1'" refused
t "Pas de dossier pour une demande non payée"         $SA  "$REFUSER" "select count(*) from get_ma_listing_detail('$L1')" 0
t "Annonce débloquée : suppression impossible"        $M   "" "delete from ma_listings where id = '$L1'" "ERROR:  ANNONCE_DEBLOQUEE"
t "Annonce débloquée : l'auteur peut la retirer"      $M   "" "update ma_listings set status = 'withdrawn' where id = '$L1'; select status from ma_listings where id = '$L1'" withdrawn
t "Annonce publiée : déblocage toujours possible"     $SA  "" "select simulate_listing_purchase('INTRO', '$L1'); select count(*) from get_ma_listing_detail('$L1')" 1

echo "== Recherche de reprise (profil) / cession (annonce) : 2026-12-05b-recherche-reprise-cession.sql"
JEAN=$(psql -h $D -p 5499 -U postgres -d tr -qtA -c "select id from profiles where display_name = 'Jean Cédant (sans accès)'")
CLAIRE=$(psql -h $D -p 5499 -U postgres -d tr -qtA -c "select id from profiles where display_name = 'Claire Cédante (accès M&A)'")
MIXTE="update profiles set usages = array['reprise','cession'], ma_sector = 'SaaS', ma_region = 'Paris', ma_budget = '300 k€', ma_fields_purpose = 'a_confirmer' where id = '$SA'"
NOUVEAU=e0000000-0000-4000-8000-000000000001
inscription() { echo "insert into auth.users (id, email, raw_user_meta_data) values ('$NOUVEAU', 'nouveau@exemple.fr', '{\"display_name\": \"Nouveau\", \"usages\": $1, \"ma_sector\": \"Boulangerie\", \"ma_region\": \"Rhône\", \"ma_budget\": \"CA 300 k€\", \"ma_purpose\": \"$2\"}'::jsonb)"; }
t "Cédant seul : société transférée dans un brouillon"   "$JEAN"   "" "select status, sector, confidential_description from get_my_ma_listings()" "draft|Restauration et hôtellerie|Ordre de grandeur indiqué à l'inscription : 300 k"  # « CA 600 k€ » rangé dans sa tranche (2026-12-17b-listes-fermees.sql)
t "Cédant seul : valeurs du profil conservées"          "$JEAN"   "" "select ma_fields_purpose, ma_sector, ma_budget from profiles where id = '$JEAN'" "cession|Restauration et hôtellerie|300 k€ à 1 M€"
t "Cédant ayant déjà des annonces : pas de brouillon"   "$CLAIRE" "" "select count(*) from get_my_ma_listings() where status = 'draft'" 0
t "Titre automatique de cédant seul retiré"             "$JEAN"   "" "select coalesce(title, '-') from profiles where id = '$JEAN'" "-"
t "Titre écrit par un repreneur conservé"               $T        "" "select title from profiles where id = '$T'" "Repreneur, artisanat et commerce"
t "Repreneur seul : valeurs = recherche de reprise"     $T        "" "select ma_fields_purpose, ma_sector from profiles where id = '$T'" "reprise|Artisanat"
t "Compte mixte : rien n'est déduit"                    $SA       "$MIXTE" "select ma_fields_purpose, ma_sector from profiles where id = '$SA'" "a_confirmer|SaaS"
t "Mixte confirme « recherche » : aucune annonce créée" $SA       "$MIXTE" "select confirm_ma_fields_purpose('reprise') is null; select ma_fields_purpose, (select count(*) from get_my_ma_listings()) from profiles where id = '$SA'" "t reprise|0"
t "Mixte confirme « cession » : brouillon créé"         $SA       "$MIXTE" "select confirm_ma_fields_purpose('cession') is not null; select status, sector, region from get_my_ma_listings()" "t draft|SaaS et logiciel|Île-de-France"
t "Confirmation « cession » : n'ajoute pas l'objectif"  $SA       "update profiles set usages = array['reprise'], ma_sector = 'SaaS', ma_fields_purpose = 'a_confirmer' where id = '$SA'" "select confirm_ma_fields_purpose('cession') is not null; select usages from profiles where id = '$SA'" "t {reprise}"
t "Choix inconnu refusé"                                $SA       "$MIXTE" "select confirm_ma_fields_purpose('autre')" "ERROR:  CHOIX_INVALIDE"
t "Le choix ne vise que son propre profil"              $T        "$MIXTE" "select confirm_ma_fields_purpose('cession') is not null; reset role; select ma_fields_purpose from profiles where id = '$SA'" "t a_confirmer"
t "Inscription « vendre » : brouillon d'annonce"        "$NOUVEAU" "$(inscription '["cession"]' cession)" "select status, sector, region from get_my_ma_listings()" "draft|Métiers de bouche|Auvergne-Rhône-Alpes"
t "Inscription « vendre » : pas d'objectif en plus"     "$NOUVEAU" "$(inscription '["cession"]' cession)" "select usages from profiles where id = '$NOUVEAU'" "{cession}"
t "Inscription « reprendre » : recherche, sans annonce" "$NOUVEAU" "$(inscription '["reprise"]' reprise)" "select ma_fields_purpose, (select count(*) from get_my_ma_listings()) from profiles where id = '$NOUVEAU'" "reprise|0"
t "Inscription « les deux » : champs = recherche"       "$NOUVEAU" "$(inscription '["reprise","cession"]' reprise)" "select ma_fields_purpose, (select count(*) from get_my_ma_listings()) from profiles where id = '$NOUVEAU'" "reprise|0"
t "Brouillon d'inscription : privé"                     $T        "$(inscription '["cession"]' cession)" "select count(*) from ma_listings where sector = 'Boulangerie' and region = 'Rhône'" 0

echo "== Inscription « reprendre et céder » : 2026-12-06-inscription-reprise-et-cession.sql"
LES_DEUX="insert into auth.users (id, email, raw_user_meta_data) values ('$NOUVEAU', 'nouveau@exemple.fr', '{\"display_name\": \"Nouveau\", \"usages\": [\"reprise\",\"cession\"], \"ma_sector\": \"SaaS\", \"ma_region\": \"Paris\", \"ma_budget\": \"500 k€\", \"ma_purpose\": \"reprise\", \"cession_sector\": \"Boulangerie\", \"cession_region\": \"Lyon\", \"cession_budget\": \"CA 400 k€\"}'::jsonb)"
t "Les deux : société à céder → brouillon d'annonce"    "$NOUVEAU" "$LES_DEUX" "select status, sector, region, confidential_description from get_my_ma_listings()" "draft|Métiers de bouche|Auvergne-Rhône-Alpes|Ordre de grandeur indiqué à l'inscription"
t "Les deux : le profil garde la recherche de reprise"  "$NOUVEAU" "$LES_DEUX" "select ma_fields_purpose, ma_sector, ma_region from profiles where id = '$NOUVEAU'" "reprise|SaaS et logiciel|Île-de-France"

echo "== Retirer / remettre en ligne (cédant)"
AS_M="set local role authenticated; set local request.jwt.claim.sub = '$M'"
RETIRER="$AS_M; update ma_listings set status = 'withdrawn' where id = '$L1'; reset role"
t "Retirée : invisible des repreneurs"                   $SA  "$RETIRER" "select count(*) from ma_listings where id = '$L1'" 0
t "Retirée : le repreneur qui a payé garde le dossier"   $T   "$RETIRER" "select count(*) from get_ma_listing_detail('$L1')" 1
t "Remise en ligne sans modification : visible aussitôt" $SA  "$RETIRER; $AS_M; update ma_listings set status = 'active' where id = '$L1'; reset role" "select count(*) from ma_listings where id = '$L1'" 1
t "Modifiée pendant le retrait : repasse en relecture"   $SA  "$RETIRER; $AS_M; update ma_listings set public_summary = 'Nouveau résumé de la boulangerie', status = 'active' where id = '$L1'; reset role" "select count(*) from ma_listings where id = '$L1'" 0

echo "== Suppression du compte d'un cédant (2026-12-09-conservation-donnees.sql)"
SUPPR="$AS_M; select delete_my_account(); reset role"
t "Le compte du cédant est supprimé"                     $T   "$SUPPR" "select count(*) from profiles where id = '$M'" 0
t "L'annonce débloquée reste, retirée et sans propriétaire" $T "$SUPPR" "reset role; select status, owner_id is null from ma_listings where id = '$L1'" "withdrawn|t"
t "Le repreneur qui a payé garde le dossier"             $T   "$SUPPR" "select count(*) from get_ma_listing_detail('$L1')" 1
t "Le dossier est toujours dans ses dossiers débloqués" $T   "$SUPPR" "select count(*) from list_my_unlocked_listings() where listing_id = '$L1'" 1
t "La conversation avec le cédant est effacée"          $T   "$SUPPR" "reset role; select count(*) from conversations where id = '$CONV'" 0
t "L'annonce n'est plus visible des autres"             $SA  "$SUPPR" "select count(*) from ma_listings where id = '$L1'" 0
t "Une annonce non débloquée du cédant est effacée"     $T   "insert into ma_listings (id, owner_id, sector, region, public_summary, status) values ('$DR', '$M', '', '', '', 'draft'); $SUPPR" "reset role; select count(*) from ma_listings where id = '$DR'" 0

echo "== Purge des données expirées"
t "Purge réservée au serveur"                           $T   "" "select purge_expired_data()" "ERROR:  permission denied"
t "Preuve gardée tant que les comptes existent"         $T   "update ma_access_requests set nda_accepted_at = now() - interval '11 years' where listing_id = '$L1'" "reset role; select purge_expired_data()->>'listing_proofs'" 0
t "Preuve effacée 10 ans après, compte supprimé"         $T   "update ma_access_requests set nda_accepted_at = now() - interval '11 years', buyer_id = null where listing_id = '$L1' and buyer_id = '$SA'" "reset role; select (purge_expired_data()->>'listing_proofs')::int >= 1" t
t "Preuve récente gardée après suppression"             $T   "update ma_access_requests set buyer_id = null where listing_id = '$L1' and buyer_id = '$SA'" "reset role; select purge_expired_data()->>'listing_proofs'" 0
t "Message de contact de plus de 3 ans effacé"          $T   "insert into contact_messages (name, email, topic, message, created_at) values ('A', 'a@b.fr', 'autre', 'x', now() - interval '4 years')" "reset role; select purge_expired_data()->>'contacts'" 1
t "Empreinte d'essai de plus de 3 ans effacée"          $T   "insert into pro_trial_claims (email_hash, created_at) values ('h', now() - interval '4 years')" "reset role; select purge_expired_data()->>'trials'" 1

echo "== Options du NDA (2026-12-09b-options-nda.sql)"
OPT5="reset role; update ma_listings set nda_options = '{\"duration_years\": 5, \"non_solicitation\": true}' where id = '$L1'"
ACCEPTE="update ma_access_requests set nda_accepted_at = now() where listing_id = '$L1' and buyer_id = '$SA'"
PROJET="(select id from projects order by created_at limit 1)"
t "Durée hors liste refusée"                            $M   "" "update ma_listings set nda_options = '{\"duration_years\": 7}' where id = '$L1'" "ERROR:  new row for relation \"ma_listings\" violates check"
t "Option inconnue refusée"                             $M   "" "update ma_listings set nda_options = '{\"clause\": \"texte libre\"}' where id = '$L1'" "ERROR:  new row for relation \"ma_listings\" violates check"
t "Le cédant choisit ses options"                       $M   "" "update ma_listings set nda_options = '{\"duration_years\": 2, \"mutual\": true}' where id = '$L1'; select nda_options->>'duration_years', nda_options->>'mutual' from get_my_ma_listings() where id = '$L1'" "2|true"
t "Options lisibles avant d'accepter"                   $SA  "$OPT5" "select nda_options->>'duration_years' from ma_listings where id = '$L1'" 5
t "Options figées dans la preuve à l'acceptation"       $SA  "$OPT5; $ACCEPTE" "reset role; select snapshot->'nda_options' from ma_access_requests where listing_id = '$L1' and buyer_id = '$SA'" '{"mutual": false, "duration_years": 5, "non_solicitation": true}'
t "Une modification ne change pas la preuve"            $SA  "$OPT5; $ACCEPTE; update ma_listings set nda_options = '{}' where id = '$L1'" "reset role; select snapshot->'nda_options'->>'duration_years' from ma_access_requests where listing_id = '$L1' and buyer_id = '$SA'" 5
t "Projet : options figées dans la preuve"              $SA  "update projects set nda_options = '{\"mutual\": true}' where id = $PROJET; insert into project_access_requests (project_id, requester_id, owner_id, nda_version, nda_accepted_at) select id, '$SA', owner_id, 'v1', now() from projects where id = $PROJET" "reset role; select snapshot->'nda_options'->>'mutual', snapshot->'nda_options'->>'duration_years' from project_access_requests where requester_id = '$SA' and project_id = $PROJET" "true|3"
