#!/usr/bin/env bash
# Tests des dossiers standards et renforcés, des délais, de la disponibilité et du crédit
# (2026-12-20-dossiers-renforces-delais-credit.sql). Même base de test locale que compte-multi-usages.sh ;
# chaque cas est annulé (ROLLBACK). Usage : D=<dossier du socket> bash supabase/tests/dossiers-renforces.sh
D=${D:-/var/tmp/pgtest}
t() { out=$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL
begin;
update profiles set is_admin = true where id = '$ADM';
$3;
set local role authenticated; set local request.jwt.claim.sub = '$2';
$4;
rollback;
SQL
); res=$(echo "$out" | grep -v '^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^UPDATE\|^INSERT\|^DELETE\|^DO$\|^RESET$' | tr '\n' ' ' | sed 's/^ *//;s/psql:<stdin>:[0-9]*: //;s/CONTEXT.*//;s/DETAIL.*//' | cut -c1-90); ok=KO; [[ "$res" == $5* ]] && ok=ok; printf '%-3s %-62s -> %s\n' "$ok" "$1" "$res"; }
U=a1000000-0000-4000-8000-0000000000
M=${U}01; K=${U}02; L=${U}04; T=${U}06; N=${U}07; ADM=${U}08
L1=c1000000-0000-4000-8000-000000000001   # annonce publiée de M, débloquée par T
L3=c1000000-0000-4000-8000-000000000003   # annonce publiée de K
CONV=$(psql -h $D -p 5499 -U postgres -d tr -qtA -c "select id from conversations where '$T' in (participant_a, participant_b) and '$M' in (participant_a, participant_b) limit 1")
as() { echo "set local role authenticated; set local request.jwt.claim.sub = '$1'"; }
REN="update ma_listings set confidentiality_mode = 'reinforced' where id = '$L1'"
PROJET="Ancien boulanger, je cherche une affaire à reprendre en famille dans la région"
INQ="current_setting('t.inq')::uuid"
DEM="$REN; $(as $L); do \$\$ begin perform request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', true); end \$\$; reset role; do \$\$ begin perform set_config('t.inq', (select id::text from ma_listing_inquiries where buyer_id = '$L' order by created_at desc limit 1), true); end \$\$"
ACCORD="$DEM; $(as $M); do \$\$ begin perform decide_listing_inquiry($INQ, true); end \$\$; reset role"
REFUS="$DEM; $(as $M); do \$\$ begin perform decide_listing_inquiry($INQ, false); end \$\$; reset role"
NDA="select request_listing_access('$L1', '', true, 'v1')"
TOURNE="do \$\$ begin perform process_ma_deadlines(); end \$\$"

echo "== Mode standard (inchangé)"
t "Annonce standard par défaut"                         $L "" "select confidentiality_mode from ma_listings where id = '$L1'" standard
t "Standard : engagement accepté sans accord préalable" $L "" "$NDA" pending
t "Standard : pas de demande préalable"                 $L "" "select request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', true)" "ERROR:  ANNONCE_INDISPONIBLE"
t "Standard : paiement possible après l'engagement"     $L "" "$NDA; reset role; select can_unlock_listing('$L', '$L1')" "pending t"

echo "== Mode renforcé : demande gratuite"
t "Engagement refusé sans accord du cédant"             $L "$REN" "$NDA" "ERROR:  ACCORD_PREALABLE_REQUIS"
t "Paiement impossible sans accord"                     $L "$REN" "reset role; select can_unlock_listing('$L', '$L1')" f
t "Simulation de paiement sans accord : rien débloqué"  $L "$REN" "select simulate_listing_purchase('INTRO', '$L1')" "ERROR:  RIEN_A_DEBLOQUER"
t "Demande envoyée et visible du cédant"                $M "$DEM" "select buyer_name, budget from list_received_inquiries()" "Lucas Martin|100 à 300 k€"
t "Cédant prévenu de la demande"                        $M "$DEM" "reset role; select count(*) from notifications where user_id = '$M' and title like 'Nouvelle demande%'" 1
t "E-mail sans information confidentielle"              $M "$DEM" "reset role; select payload ? 'project' from email_outbox where template = 'inquiry_received'" f
t "Budget hors liste refusé"                            $L "$REN" "select request_listing_inquiry('$L1', '42 €', '$PROJET', true)" "ERROR:  BUDGET_REQUIS"
t "Projet trop court refusé"                            $L "$REN" "select request_listing_inquiry('$L1', '100 à 300 k€', 'Court', true)" "ERROR:  PROJET_REQUIS"
t "Accord de partage obligatoire"                       $L "$REN" "select request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', false)" "ERROR:  ACCORD_PARTAGE_REQUIS"
t "Une seule demande en attente"                        $L "$DEM" "select request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', true)" "ERROR:  DEMANDE_EXISTANTE"
t "Dossier déjà ouvert : pas de demande"                $T "$REN" "select request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', true)" "ERROR:  DOSSIER_DEJA_OUVERT"
t "Son annonce : pas de demande"                        $M "$REN" "select request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', true)" "ERROR:  ANNONCE_INDISPONIBLE"
t "Table des demandes fermée aux membres"               $M "$DEM" "select count(*) from ma_listing_inquiries" "ERROR:  permission denied"
t "Un autre membre ne décide pas"                       $N "$DEM" "select decide_listing_inquiry($INQ, true)" "ERROR:  DEMANDE_INTROUVABLE"

echo "== Décision du cédant"
t "Accord : le repreneur est prévenu"                   $L "$ACCORD" "select status from get_my_listing_inquiry('$L1')" approved
t "Accord : aucun paiement ni coordonnées"              $L "$ACCORD" "select count(*) from get_ma_listing_detail('$L1')" 0
t "Accord : engagement puis paiement"                   $L "$ACCORD" "$NDA; select simulate_listing_purchase('INTRO', '$L1'); select count(*) from get_ma_listing_detail('$L1')" "pending  1"
t "Après paiement : demande soldée, crédit possible"    $L "$ACCORD" "$NDA; select simulate_listing_purchase('INTRO', '$L1'); reset role; select i.status, r.credit_eligible from ma_listing_inquiries i join ma_access_requests r on r.listing_id = i.listing_id and r.buyer_id = i.buyer_id where i.buyer_id = '$L'" "pending  paid|t"
t "Refus : aucun débit, demande fermée"                 $L "$REFUS" "select status from get_my_listing_inquiry('$L1')" refused
t "Refus : pas de nouvelle demande"                     $L "$REFUS" "select request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', true)" "ERROR:  DEMANDE_REFUSEE"
t "Une décision ne se prend qu'une fois"                $M "$ACCORD" "select decide_listing_inquiry($INQ, false)" "ERROR:  DEMANDE_INDISPONIBLE"

echo "== Délais : relance à 24 h, expiration à 72 h"
t "24 h : relance du cédant"                            $M "$DEM; update ma_listing_inquiries set created_at = now() - interval '25 hours', deadline_at = now() + interval '47 hours'; $TOURNE" "reset role; select count(*) from notifications where user_id = '$M' and title like 'Une demande d''accès attend%'" 1
t "Avant 24 h : pas de relance"                         $M "$DEM; $TOURNE" "reset role; select count(*) from notifications where user_id = '$M' and title like 'Une demande d''accès attend%'" 0
t "72 h : expiration affichée sans attendre la tâche"   $L "$DEM; update ma_listing_inquiries set deadline_at = now() - interval '1 minute'" "select status from get_my_listing_inquiry('$L1')" expired
t "72 h : expiration et repreneur prévenu"              $L "$DEM; update ma_listing_inquiries set deadline_at = now() - interval '1 minute'; $TOURNE" "reset role; select count(*) from notifications where user_id = '$L' and title = 'Demande d''accès expirée'" 1
t "Expirée : le cédant ne peut plus répondre"           $M "$DEM; update ma_listing_inquiries set deadline_at = now() - interval '1 minute'" "reset role; set local request.jwt.claim.sub = '$M'; select decide_listing_inquiry($INQ, true)" "ERROR:  DEMANDE_INDISPONIBLE"
t "Expirée : demande renouvelable"                      $L "$DEM; update ma_listing_inquiries set deadline_at = now() - interval '1 minute'" "select request_listing_inquiry('$L1', '100 à 300 k€', '$PROJET', true) is not null" t
t "Expirée : retirée de la liste du cédant"             $M "$DEM; update ma_listing_inquiries set deadline_at = now() - interval '1 minute'" "select count(*) from list_received_inquiries()" 0
t "Annonce modifiée : accord caduc"                     $L "$ACCORD; update ma_listings set reviewed_at = now() + interval '1 second' where id = '$L1'" "$NDA" "ERROR:  ACCORD_PREALABLE_REQUIS"
t "Annonce modifiée : état « caduque »"                 $L "$ACCORD; update ma_listings set reviewed_at = now() + interval '1 second' where id = '$L1'" "select status from get_my_listing_inquiry('$L1')" obsolete
t "Retour au mode standard : paiement direct"           $L "$ACCORD; update ma_listings set confidentiality_mode = 'standard' where id = '$L1'" "$NDA" pending

echo "== Disponibilité tous les 30 jours"
t "Annonces existantes : confirmées à la migration"     $M "" "select count(*) from get_my_ma_listings() where availability_confirmed_at is null" 0
t "27 jours : rappel au cédant"                         $M "update ma_listings set availability_confirmed_at = now() - interval '28 days' where id = '$L1'; $TOURNE" "select availability_reminded_at is not null, status from get_my_ma_listings() where id = '$L1'" "t|active"
t "30 jours : retirée des résultats"                    "" "update ma_listings set availability_confirmed_at = now() - interval '31 days' where id = '$L1'; $TOURNE" "select count(*) from ma_listings where id = '$L1'" 0
t "30 jours : suspension visible du cédant"             $M "update ma_listings set availability_confirmed_at = now() - interval '31 days' where id = '$L1'; $TOURNE" "select status, availability_suspended_at is not null from get_my_ma_listings() where id = '$L1'" "withdrawn|t"
t "Suspendue : le repreneur garde son dossier"          $T "update ma_listings set availability_confirmed_at = now() - interval '31 days' where id = '$L1'; $TOURNE" "select count(*) from get_ma_listing_detail('$L1')" 1
t "Confirmer et réactiver : de nouveau en ligne"        $M "update ma_listings set availability_confirmed_at = now() - interval '31 days' where id = '$L1'; $TOURNE" "select confirm_listing_availability('$L1'); select status, availability_suspended_at is null from get_my_ma_listings() where id = '$L1'" "reactivated active|t"
t "Confirmer une annonce en ligne : délai repart"       $M "update ma_listings set availability_confirmed_at = now() - interval '28 days', availability_reminded_at = now() where id = '$L1'" "select confirm_listing_availability('$L1'); select availability_confirmed_at > now() - interval '1 minute', availability_reminded_at is null from get_my_ma_listings() where id = '$L1'" "confirmed t|t"
t "Le cédant ne change pas la date lui-même"            $M "update ma_listings set availability_confirmed_at = now() - interval '28 days' where id = '$L1'" "update ma_listings set availability_confirmed_at = now() + interval '1 year' where id = '$L1'; select availability_confirmed_at < now() from get_my_ma_listings() where id = '$L1'" t
t "Remise en ligne d'un retrait : délai repart"         $M "update ma_listings set status = 'withdrawn', availability_confirmed_at = now() - interval '40 days' where id = '$L1'" "update ma_listings set status = 'active' where id = '$L1'; select availability_confirmed_at > now() - interval '1 minute' from get_my_ma_listings() where id = '$L1'" t
t "Annonce d'un autre membre : pas de confirmation"     $K "" "select confirm_listing_availability('$L1')" "ERROR:  ANNONCE_INTROUVABLE"

echo "== Crédit après 7 jours sans réponse"
ELIG="update ma_access_requests set credit_eligible = true, contact_unlocked_at = now() - interval '10 days' where buyer_id = '$T' and listing_id = '$L1'; delete from messages where conversation_id = '$CONV'; do \$\$ begin perform set_config('t.req', (select id::text from ma_access_requests where buyer_id = '$T' and listing_id = '$L1'), true); end \$\$"
SILENCE="$ELIG; insert into messages (conversation_id, sender_id, content, created_at) values ('$CONV', '$T', 'Bonjour', now() - interval '8 days'); $TOURNE"
REQ="current_setting('t.req')::uuid"
ACCORDE="$SILENCE; $(as $ADM); do \$\$ begin perform decide_credit_review($REQ, true); end \$\$; reset role"
t "Sans réponse sous 7 jours : à vérifier"              $ADM "$SILENCE" "select count(*) from admin_list_credit_reviews()" 1
t "Admins prévenus"                                     $ADM "$SILENCE" "reset role; select count(*) from notifications where user_id = '$ADM' and title = 'Crédits à examiner'" 1
t "Réponse dans le délai : pas de crédit"               $ADM "$ELIG; insert into messages (conversation_id, sender_id, content, created_at) values ('$CONV', '$T', 'Bonjour', now() - interval '8 days'), ('$CONV', '$M', 'Bonjour à vous', now() - interval '6 days'); $TOURNE" "select count(*) from admin_list_credit_reviews()" 0
t "Réponse tardive signalée à la modération"            $ADM "$ELIG; insert into messages (conversation_id, sender_id, content, created_at) values ('$CONV', '$T', 'Bonjour', now() - interval '9 days'), ('$CONV', '$M', 'Pardon du retard', now() - interval '1 day'); $TOURNE" "select late_reply_at is not null from admin_list_credit_reviews()" t
t "Moins de 7 jours : rien à vérifier"                  $ADM "$ELIG; insert into messages (conversation_id, sender_id, content, created_at) values ('$CONV', '$T', 'Bonjour', now() - interval '6 days'); $TOURNE" "select count(*) from admin_list_credit_reviews()" 0
t "Déblocage d'avant la V8 : pas de crédit"             $ADM "delete from messages where conversation_id = '$CONV'; insert into messages (conversation_id, sender_id, content, created_at) values ('$CONV', '$T', 'Bonjour', now() - interval '8 days'); $TOURNE" "select count(*) from admin_list_credit_reviews()" 0
t "Réservé aux admins"                                  $T   "$SILENCE" "select count(*) from admin_list_credit_reviews()" "ERROR:  ADMIN_REQUIS"
t "Refus sans motif impossible"                         $ADM "$SILENCE" "select decide_credit_review($REQ, false, '')" "ERROR:  MOTIF_REQUIS"
t "Refus avec motif : repreneur prévenu"                $T   "$SILENCE; $(as $ADM); do \$\$ begin perform decide_credit_review($REQ, false, 'Réponse par téléphone vérifiée'); end \$\$; reset role" "select credit_status, credit_reason from list_my_dossier_credits() where listing_id = '$L1'" "denied|Réponse par téléphone vérifiée"
t "Accord : crédit de 50 € disponible"                  $T   "$ACCORDE" "select get_my_credit_balance()" 1
t "Une décision ne se traite qu'une fois"               $ADM "$ACCORDE" "reset role; set local request.jwt.claim.sub = '$ADM'; select decide_credit_review($REQ, false, 'Deuxième décision')" "ERROR:  VERIFICATION_INDISPONIBLE"
t "Crédit utilisé pour une autre entreprise"            $T   "$ACCORDE" "select request_listing_access('$L3', '', true, 'v1'); select unlock_listing_with_credit('$L3'); select get_my_credit_balance(), (select count(*) from get_ma_listing_detail('$L3'))" "pending t 0|1"
t "Dossier obtenu par crédit : 0 € et sans nouveau crédit" $T "$ACCORDE; $(as $T); select request_listing_access('$L3', '', true, 'v1'); select unlock_listing_with_credit('$L3'); reset role" "reset role; select p.amount_cents, r.credit_eligible from payments p join ma_access_requests r on r.listing_id = p.listing_id and r.buyer_id = p.user_id where p.listing_id = '$L3' and p.user_id = '$T'" "pending t 0|f"
t "Sans crédit : aucun déblocage"                       $T   "" "select request_listing_access('$L3', '', true, 'v1'); select unlock_listing_with_credit('$L3')" "pending ERROR:  CREDIT_INDISPONIBLE"
t "Crédit sans engagement : refusé"                     $T   "$ACCORDE" "select unlock_listing_with_credit('$L3')" "ERROR:  DEBLOCAGE_INDISPONIBLE"
t "Crédit en mode renforcé : accord exigé"              $T   "$ACCORDE; update ma_listings set confidentiality_mode = 'reinforced' where id = '$L3'" "select unlock_listing_with_credit('$L3')" "ERROR:  DEBLOCAGE_INDISPONIBLE"
