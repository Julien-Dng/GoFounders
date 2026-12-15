#!/usr/bin/env bash
# Tests des photos du dossier confidentiel des annonces (2026-12-15-photos-annonces.sql).
# Même base de test locale que compte-multi-usages.sh ; chaque cas est annulé (ROLLBACK).
# Usage : D=<dossier du socket> bash supabase/tests/photos-annonces.sh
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
L1=c1000000-0000-4000-8000-000000000001   # annonce publiée de M, débloquée par T, demande en attente de SA
P1="$L1/11111111-1111-4111-8111-111111111111.jpg"
P2="$L1/22222222-2222-4222-8222-222222222222.jpg"
AS_M="set local role authenticated; set local request.jwt.claim.sub = '$M'"
ENVOI="$AS_M; insert into storage.objects (bucket_id, name, owner) values ('listing-photos', '$P1', '$M'), ('listing-photos', '$P2', '$M'); reset role"
ENREG="$ENVOI; $AS_M; update ma_listings set photo_paths = array['$P1'] where id = '$L1'; reset role"
VOIR="select count(*), bool_or(name = '$P2') from storage.objects where bucket_id = 'listing-photos'"

echo "== Envoi"
t "Le propriétaire envoie des photos"                 $M   "" "insert into storage.objects (bucket_id, name, owner) values ('listing-photos', '$P1', '$M'); select count(*) from storage.objects where name = '$P1'" 1
t "Un autre membre n'envoie pas dans ce dossier"      $N   "" "insert into storage.objects (bucket_id, name, owner) values ('listing-photos', '$P1', '$N')" "ERROR:  new row violates row-level security"
t "Nom de fichier libre refusé"                       $M   "" "insert into storage.objects (bucket_id, name, owner) values ('listing-photos', '$L1/mon-local.png', '$M')" "ERROR:  new row violates row-level security"
t "Annonce refusée : plus d'envoi"                    $M   "update ma_listings set status = 'refused' where id = '$L1'" "insert into storage.objects (bucket_id, name, owner) values ('listing-photos', '$P1', '$M')" "ERROR:  new row violates row-level security"
t "16 fichiers au plus par annonce"                   $M   "insert into storage.objects (bucket_id, name, owner) select 'listing-photos', '$L1/' || gen_random_uuid() || '.jpg', '$M' from generate_series(1, 16)" "insert into storage.objects (bucket_id, name, owner) values ('listing-photos', '$P1', '$M')" "ERROR:  new row violates row-level security"

echo "== Liste enregistrée et relecture"
t "8 photos au plus dans l'annonce"                   $M   "" "update ma_listings set photo_paths = (select array_agg('$L1/' || gen_random_uuid() || '.jpg') from generate_series(1, 9)) where id = '$L1'" "ERROR:  new row for relation \"ma_listings\" violates check"
t "Photo d'une autre annonce refusée"                 $M   "" "update ma_listings set photo_paths = array['d0000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111111.jpg'] where id = '$L1'" "ERROR:  new row for relation \"ma_listings\" violates check"
t "Modifier les photos renvoie en relecture"          $M   "" "update ma_listings set photo_paths = array['$P1'] where id = '$L1'; select reviewed_at is null from get_my_ma_listings() where id = '$L1'" t
t "Colonne illisible directement"                     $T   "" "select photo_paths from ma_listings where id = '$L1'" "ERROR:  permission denied"

echo "== Lecture"
t "Propriétaire : tout son dossier"                   $M   "$ENREG" "$VOIR" "2|t"
t "Repreneur qui a débloqué : photos enregistrées"     $T   "$ENREG" "$VOIR" "1|f"
t "Repreneur qui n'a pas payé : rien"                 $SA  "$ENREG" "$VOIR" "0|"
t "Autre membre : rien"                               $N   "$ENREG" "$VOIR" "0|"
t "Visiteur : rien"                                   ""   "$ENREG" "set local role anon; select count(*) from storage.objects where bucket_id = 'listing-photos'" "ERROR:  permission denied"
t "Admin : photos enregistrées"                       $ADM "$ENREG" "$VOIR" "1|f"
t "Admin : liste de la modération"                    $ADM "$ENREG" "select photo_paths from admin_listing_photo_paths(array['$L1'::uuid])" "{$P1}"
t "Non-admin : liste de la modération vide"           $T   "$ENREG" "select count(*) from admin_listing_photo_paths(array['$L1'::uuid])" 0

echo "== Suppression"
t "Le propriétaire supprime une photo"                $M   "$ENVOI" "delete from storage.objects where name = '$P2'; reset role; select count(*) from storage.objects where name = '$P2'" 0
t "Un repreneur ne supprime rien"                     $T   "$ENREG" "delete from storage.objects where name = '$P1'; reset role; select count(*) from storage.objects where name = '$P1'" 1
t "Compte supprimé : annonces à effacer"              $M   "" "select count(*) from my_deletable_listing_ids() where my_deletable_listing_ids = '$L1'" 0
