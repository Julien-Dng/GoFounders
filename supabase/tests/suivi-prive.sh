#!/usr/bin/env bash
# Tests du suivi privé et de la date de disponibilité (2026-12-21-suivi-prive-disponibilite.sql). Même base de test
# locale que compte-multi-usages.sh ; chaque cas est annulé (ROLLBACK). Usage : D=<dossier du socket> bash supabase/tests/suivi-prive.sh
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
NOTE="insert into listing_notes (user_id, listing_id, step, note, remind_on) values ('$K', '$L1', 'contact_pris', 'Rappeler', '2027-01-10')"

echo "== Suivi privé"
t "Le repreneur crée son suivi"                    $K "" "$NOTE returning step" "contact_pris" authenticated
t "Il le relit"                                    $K "$NOTE" "select note from listing_notes where listing_id = '$L1'" "Rappeler" authenticated
t "Il le modifie"                                  $K "$NOTE" "update listing_notes set step = 'en_discussion' where listing_id = '$L1' returning step" "en_discussion" authenticated
t "Enregistrer deux fois (upsert du site)"        $K "$NOTE" "insert into listing_notes (user_id, listing_id, step) values ('$K', '$L1', 'en_pause') on conflict (user_id, listing_id) do update set user_id = excluded.user_id, listing_id = excluded.listing_id, step = excluded.step returning step" "en_pause" authenticated
t "Le cédant ne le voit pas"                       $M "$NOTE" "select count(*) from listing_notes" "0" authenticated
t "Un visiteur ne le voit pas"                     "" "$NOTE" "select count(*) from listing_notes" "ERROR:  permission denied" anon
t "Pas de suivi au nom d'un autre"                 $M "" "insert into listing_notes (user_id, listing_id) values ('$K', '$L1')" "ERROR:  new row violates row-level security" authenticated
t "Étape hors liste refusée"                       $K "" "insert into listing_notes (user_id, listing_id, step) values ('$K', '$L1', 'autre')" "ERROR:  new row for relation \"listing_notes\" violates check" authenticated
t "Il le supprime"                                 $K "$NOTE" "delete from listing_notes where listing_id = '$L1' returning step" "contact_pris" authenticated

echo "== Disponibilité"
t "Date de disponibilité lisible des visiteurs"    "" "" "select availability_confirmed_at is not null from ma_listings where id = '$L1'" "t" anon
