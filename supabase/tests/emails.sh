#!/usr/bin/env bash
# Tests de l'envoi des e-mails par Supabase (2026-12-29-emails-supabase.sql). Même base de test locale que
# compte-multi-usages.sh ; chaque cas est annulé (ROLLBACK). Usage : D=<dossier du socket> bash supabase/tests/emails.sh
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
E1=e1000000-0000-4000-8000-000000000001; E2=e1000000-0000-4000-8000-000000000002
FILE="delete from email_outbox; insert into email_outbox (id, user_id, template, payload, created_at) values
  ('$E1', '$M', 'listing_published', '{\"listing_label\": \"Boulangerie, Bretagne\"}', now() - interval '2 minutes'),
  ('$E2', '$K', 'new_message', '{}', now() - interval '1 minute')"

echo "== Lot d'e-mails"
t "Le lot donne modèle et adresse, dans l'ordre"     "" "$FILE" "select string_agg(template || ':' || email, ' ') from claim_pending_emails(20)" "listing_published:cedant.boulangerie@gofounders.test new_message:cedant.restaurant" service_role
t "Lot réservé : 2e appel vide"                      "" "$FILE; select count(*) from claim_pending_emails(20)" "select count(*) from claim_pending_emails(20)" "2 0" service_role
t "Taille du lot respectée"                          "" "$FILE" "select count(*) from claim_pending_emails(1)" 1 service_role
t "Verrou expiré : l'e-mail est repris"              "" "$FILE; update email_outbox set locked_until = now() - interval '1 minute'" "select count(*) from claim_pending_emails(20)" 2 service_role
t "E-mail déjà envoyé : jamais repris"               "" "$FILE; update email_outbox set sent_at = now() where id = '$E1'" "select count(*) from claim_pending_emails(20)" 1 service_role
t "5 essais : abandonné"                             "" "$FILE; update email_outbox set attempts = 5 where id = '$E1'" "select count(*) from claim_pending_emails(20)" 1 service_role

echo "== Compte rendu"
t "Envoyé : date posée, verrou levé"                 "" "$FILE" "select finish_email('$E1', true); reset role; select sent_at is not null, locked_until is null from email_outbox where id = '$E1'" "t|t" service_role
t "Échec : un essai de plus, retenté plus tard"      "" "$FILE" "select finish_email('$E1', false, 'Resend (503)'); reset role; select attempts, last_error, locked_until > now() + interval '1 minute' from email_outbox where id = '$E1'" "1|Resend (503)|t" service_role
t "Échec définitif : abandonné aussitôt"             "" "$FILE" "select finish_email('$E1', false, 'Adresse e-mail introuvable', true); reset role; select attempts from email_outbox where id = '$E1'" 5 service_role

echo "== Droits"
t "Un membre ne lit pas la file"                     $M "$FILE" "select count(*) from claim_pending_emails(20)" "ERROR:  permission denied for function claim_pending_emails" authenticated
t "Un visiteur ne marque rien comme envoyé"          "" "$FILE" "select finish_email('$E1', true)" "ERROR:  permission denied for function finish_email" anon
t "Un membre ne déclenche pas l'envoi"               $M "" "select trigger_email_sending()" "ERROR:  permission denied for function trigger_email_sending" authenticated
t "Sans pg_net : ne fait rien, sans erreur"          "" "$FILE" "reset role; select trigger_email_sending()" "NOTICE:  pg_net ou le coffre" authenticated
