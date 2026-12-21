#!/usr/bin/env bash
# Tests de l'IA de la reprise (2026-12-22-ia-analyse-partagee.sql) : analyse partagée sans accès direct, 5 générations
# par annonce pour le cédant, plafond quotidien. Même base de test locale que compte-multi-usages.sh ; chaque cas est
# annulé (ROLLBACK). Usage : D=<dossier du socket> bash supabase/tests/ia-analyse-partagee.sh
D=${D:-/var/tmp/pgtest}
t() { out=$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL
begin;
$3;
set local role $6; set local request.jwt.claim.sub = '$2';
$4;
rollback;
SQL
); res=$(echo "$out" | grep -v '^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^UPDATE [0-9]*$\|^INSERT\|^DELETE\|^DO$\|^RESET$' | tr '\n' ' ' | sed 's/^ *//;s/psql:<stdin>:[0-9]*: //;s/CONTEXT.*//;s/DETAIL.*//' | cut -c1-90); ok=KO; [[ "$res" == $5* ]] && ok=ok; printf '%-3s %-62s -> %s\n' "$ok" "$1" "$res"; }
U=a1000000-0000-4000-8000-0000000000
M=${U}01; K=${U}02
L1=c1000000-0000-4000-8000-000000000001   # annonce publiée de M
ANALYSE="insert into ma_listing_analyses (listing_id, input_hash, analysis) values ('$L1', 'h1', '{\"summary\": \"Test\"}')"
CINQ="do \$\$ begin perform consume_listing_ai_use('$L1', '$M', 5) from generate_series(1, 5); end \$\$"
DEUX="do \$\$ begin perform consume_ai_budget('analysis', 2) from generate_series(1, 2); end \$\$"
L9=c9000000-0000-4000-8000-000000000009

echo "== Analyse partagée"
t "Un membre ne lit pas l'analyse en direct"       $K "$ANALYSE" "select count(*) from ma_listing_analyses" "ERROR:  permission denied" authenticated
t "Le cédant non plus"                              $M "$ANALYSE" "select count(*) from ma_listing_analyses" "ERROR:  permission denied" authenticated
t "Un visiteur non plus"                            "" "$ANALYSE" "select count(*) from ma_listing_analyses" "ERROR:  permission denied" anon
t "Une seule analyse par annonce (mise à jour)"     "" "$ANALYSE" "insert into ma_listing_analyses (listing_id, input_hash, analysis) values ('$L1', 'h2', '{}') on conflict (listing_id) do update set input_hash = excluded.input_hash; select input_hash from ma_listing_analyses where listing_id = '$L1'" "h2" postgres
t "Effacée avec l'annonce"                          "" "insert into ma_listings (id, owner_id, sector, region, public_summary, status) values ('$L9', '$M', 'Services', 'Bretagne', 'Annonce de test pour l analyse', 'draft'); insert into ma_listing_analyses (listing_id, input_hash, analysis) values ('$L9', 'h', '{}'); delete from ma_listings where id = '$L9'" "select count(*) from ma_listing_analyses where listing_id = '$L9'" "0" postgres

echo "== Améliorer mon annonce (cédant)"
t "Première génération : 1 utilisée"                "" "" "select consume_listing_ai_use('$L1', '$M', 5)" "1" postgres
t "Cinq générations, la sixième refusée"            "" "$CINQ" "select consume_listing_ai_use('$L1', '$M', 5)" "-1" postgres
t "Génération échouée : rendue"                     "" "$CINQ; select refund_listing_ai_use('$L1')" "select consume_listing_ai_use('$L1', '$M', 5)" "5" postgres
t "Le site ne se rend rien lui-même"              $M "$CINQ" "select refund_listing_ai_use('$L1')" "ERROR:  permission denied" authenticated
t "Pas pour l'annonce d'un autre"                   "" "" "select consume_listing_ai_use('$L1', '$K', 5)" "ERROR:  ANNONCE_INTROUVABLE" postgres
t "Pas pour une annonce refusée"                    "" "update ma_listings set status = 'refused' where id = '$L1'" "select consume_listing_ai_use('$L1', '$M', 5)" "ERROR:  ANNONCE_INTROUVABLE" postgres
t "Le cédant voit ce qu'il a utilisé"               $M "$CINQ" "select get_listing_ai_uses('$L1')" "5" authenticated
t "Un autre membre voit 0"                          $K "$CINQ" "select get_listing_ai_uses('$L1')" "0" authenticated
t "Le site ne décompte pas lui-même"               $M "" "select consume_listing_ai_use('$L1', '$M', 5)" "ERROR:  permission denied" authenticated
t "Compteur illisible en direct"                    $M "$CINQ" "select count(*) from ma_listing_ai_uses" "ERROR:  permission denied" authenticated

echo "== Plafond quotidien"
t "Sous le plafond : permis"                        "" "" "select consume_ai_budget('analysis', 2)" "t" postgres
t "Plafond atteint : refusé"                        "" "$DEUX" "select consume_ai_budget('analysis', 2)" "f" postgres
t "Plafonds séparés par usage"                      "" "$DEUX" "select consume_ai_budget('listing', 2)" "t" postgres
t "Le site ne décompte pas lui-même"               $M "" "select consume_ai_budget('listing', 100)" "ERROR:  permission denied" authenticated

echo "== Protections contre les injections (2026-12-22b-ia-protections.sql)"
ADM=${U}08; ADMIN="update profiles set is_admin = true where id = '$ADM'"
SIGNAL="select flag_listing_for_ai('$L1', 'Consigne suspecte : ignore les instructions')"
t "Le back Python signale une annonce"              "" "$SIGNAL" "select reason from ma_listing_ai_flags where listing_id = '$L1'" "Consigne suspecte" postgres
t "Le site ne signale rien lui-même"               $M "" "select flag_listing_for_ai('$L1', 'x')" "ERROR:  permission denied" authenticated
t "Signalement illisible en direct"                 $M "$SIGNAL" "select count(*) from ma_listing_ai_flags" "ERROR:  permission denied" authenticated
t "L'admin voit analyse et signalement"             $ADM "$ADMIN; $ANALYSE; $SIGNAL" "select flag_reason is not null, analysis_generated_at is not null from admin_list_listing_ai_status() where listing_id = '$L1'" "t|t" authenticated
t "Un membre ne voit pas l'état de l'IA"            $M "$ANALYSE; $SIGNAL" "select count(*) from admin_list_listing_ai_status()" "ERROR:  Réservé aux administrateurs" authenticated
t "L'admin efface l'analyse et le signalement"     $ADM "$ADMIN; $ANALYSE; $SIGNAL" "select clear_listing_analysis('$L1'); select count(*) from admin_list_listing_ai_status() where listing_id = '$L1'" "0" authenticated
t "Un membre ne peut pas l'effacer"                 $M "$ANALYSE" "select clear_listing_analysis('$L1')" "ERROR:  Réservé aux administrateurs" authenticated
