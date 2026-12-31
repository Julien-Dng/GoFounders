#!/bin/bash
# Réglage « Recevoir les notifications par e-mail » (2026-12-31c-notifications-email.sql). Même base que
# compte-multi-usages.sh. Chaque cas est annulé (ROLLBACK).
# Usage : D=<dossier du socket> bash supabase/tests/notifications-email.sh
D=${D:-/var/tmp/pgtest}
FICHIER="$(cd "$(dirname "$0")/.." && pwd)/2026-12-31c-notifications-email.sql"
clean() { grep -v '^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^$' | tr '\n' ' ' | sed 's/psql:<stdin>:[0-9]*: //;s/CONTEXT.*//' | cut -c1-90; }
t() { r=$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL | clean
begin;
$2;
rollback;
SQL
); ok=KO; [[ "$r" == $3* ]] && ok=ok; printf '%-3s %-62s -> %s\n' "$ok" "$1" "$r"; }
U=a1000000-0000-4000-8000-0000000000; M=${U}04
MEMBRE="set local role authenticated; set local request.jwt.claim.sub = '$M'"
VIDE="delete from email_outbox"; COMPTE="select count(*) from email_outbox where user_id = '$M'"
OFF="$MEMBRE; update profiles set email_notifications = false where id = '$M'; reset role"

t "Activé par défaut"                          "select email_notifications from profiles where id = '$M'" t
t "Activé : nouveau message en file"           "$VIDE; select enqueue_email('$M', 'new_message'); $COMPTE" 1
t "Activé : e-mail d'annonce en file"          "$VIDE; select enqueue_email('$M', 'listing_published'); $COMPTE" 1
t "Désactivé par le membre : pas de message"   "$VIDE; $OFF; select enqueue_email('$M', 'new_message'); $COMPTE" 0
t "Désactivé : pas d'e-mail d'annonce"         "$VIDE; $OFF; select enqueue_email('$M', 'listing_published'); $COMPTE" 0
t "Désactivé : pas de demande d'accès"         "$VIDE; $OFF; select enqueue_email('$M', 'inquiry_received'); $COMPTE" 0
t "Réactivé : les e-mails reprennent"          "$VIDE; $OFF; $MEMBRE; update profiles set email_notifications = true where id = '$M'; reset role; select enqueue_email('$M', 'inquiry_received'); $COMPTE" 1
t "Un membre ne met rien en file lui-même"     "$MEMBRE; select enqueue_email('$M', 'new_message')" "ERROR"
FILE="$VIDE; update profiles set email = 'reel@exemple.fr' where id = '$M'; insert into email_outbox (user_id, template, created_at, attempts) values"
t "Vieil e-mail jamais essayé : abandonné"     "$FILE ('$M', 'new_message', now() - interval '3 days', 0); \\i $FICHIER
select attempts from email_outbox" 5
t "E-mail récent d'un vrai membre : conservé"  "$FILE ('$M', 'new_message', now(), 0); \\i $FICHIER
select attempts from email_outbox" 0
t "Compte de démonstration : abandonné"        "$FILE ('$M', 'new_message', now(), 0); update profiles set email = 'x@gofounders.test' where id = '$M'; \\i $FICHIER
select attempts from email_outbox" 5
