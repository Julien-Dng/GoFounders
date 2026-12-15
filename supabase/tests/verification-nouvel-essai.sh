#!/usr/bin/env bash
# Tests du nouvel essai gratuit après un refus de « Dossier vérifié » (2026-12-15c-verification-nouvel-essai.sql).
# Même base de test locale que compte-multi-usages.sh ; chaque cas est annulé (ROLLBACK).
# Usage : D=<dossier du socket> bash supabase/tests/verification-nouvel-essai.sh
D=${D:-/var/tmp/pgtest}
t() { out=$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL
begin;
update profiles set is_admin = true where id = '$ADM';
$3;
set local role authenticated; set local request.jwt.claim.sub = '$2';
$4;
rollback;
SQL
); res=$(echo "$out" | grep -v '^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$\|^UPDATE\|^INSERT\|^DELETE' | tr '\n' ' ' | sed 's/^ *//;s/psql:<stdin>:[0-9]*: //;s/CONTEXT.*//;s/DETAIL.*//' | cut -c1-90); ok=KO; [[ "$res" == $5* ]] && ok=ok; printf '%-3s %-62s -> %s\n' "$ok" "$1" "$res"; }
U=a1000000-0000-4000-8000-0000000000
M=${U}01; SA=${U}05; T=${U}06; N=${U}07; ADM=${U}08
U=a1000000-0000-4000-8000-0000000000
U=a1000000-0000-4000-8000-0000000000
M=${U}01; N=${U}07; ADM=${U}08
L1=c1000000-0000-4000-8000-000000000001   # annonce publiée de M
J="Bilans 2024 et 2025 sur un lien de partage"
PAYEE="update ma_listings set verified = false where id = '$L1'; delete from ma_verification_requests where listing_id = '$L1'; insert into ma_verification_requests (listing_id, owner_id, evidence) values ('$L1', '$M', 'Premier envoi de justificatifs')"
REFUSEE="$PAYEE; update ma_verification_requests set status = 'rejected', decided_at = now() where listing_id = '$L1'"
ESSAI="select resubmit_listing_verification('$L1', '$J')"

echo "== Nouvel essai gratuit"
t "Après un refus : nouvel essai gratuit"             $M "$REFUSEE" "$ESSAI; select count(*), bool_or(free_retry and status = 'pending') from ma_verification_requests where listing_id = '$L1'" "2|t"
t "Une seule fois : le 2e refus redevient payant"     $M "$REFUSEE" "$ESSAI; reset role; update ma_verification_requests set status = 'rejected' where free_retry; set local role authenticated; $ESSAI" "ERROR:  NOUVEL_ESSAI_INDISPONIBLE"
t "Demande en cours : pas de nouvel essai"            $M "$PAYEE" "$ESSAI" "ERROR:  NOUVEL_ESSAI_INDISPONIBLE"
t "Sans demande refusée : pas de nouvel essai"        $M "update ma_listings set verified = false where id = '$L1'; delete from ma_verification_requests where listing_id = '$L1'" "$ESSAI" "ERROR:  NOUVEL_ESSAI_INDISPONIBLE"
t "Annonce d'un autre membre"                         $N "$REFUSEE" "$ESSAI" "ERROR:  ANNONCE_INTROUVABLE"
t "Justificatifs trop courts"                         $M "$REFUSEE" "select resubmit_listing_verification('$L1', 'lien')" "ERROR:  JUSTIFICATIFS_REQUIS"
t "Après un nouveau paiement : nouvel essai possible" $M "$REFUSEE; insert into ma_verification_requests (listing_id, owner_id, evidence, free_retry) values ('$L1', '$M', 'Essai gratuit', true); update ma_verification_requests set status = 'rejected' where free_retry; insert into ma_verification_requests (listing_id, owner_id, evidence, created_at) values ('$L1', '$M', 'Deuxième paiement', now() + interval '1 minute'); update ma_verification_requests set status = 'rejected' where evidence = 'Deuxième paiement'" "$ESSAI; select count(*) from ma_verification_requests where listing_id = '$L1'" 4
