#!/usr/bin/env bash
# Tests de la photo de l'annonce (2026-12-20b-photo-annonce.sql). Même base de test locale que compte-multi-usages.sh ;
# chaque cas est annulé (ROLLBACK). Usage : D=<dossier du socket> bash supabase/tests/photo-annonce.sh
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
PHOTO="https://exemple.supabase.co/storage/v1/object/public/listing-covers/$M/photo.jpg"
POSE="update ma_listings set cover_photo_url = '$PHOTO' where id = '$L1'"

echo "== Photo de l'annonce"
t "Le cédant ajoute une photo"                     $M "" "$POSE returning cover_photo_url" "https://exemple.supabase.co" authenticated
t "Photo ajoutée : l'annonce repasse en relecture" $M "" "$POSE; reset role; select reviewed_at is null from ma_listings where id = '$L1'" t authenticated
t "Photo retirée : relecture aussi"                $M "update ma_listings set cover_photo_url = '$PHOTO' where id = '$L1'" "update ma_listings set cover_photo_url = null where id = '$L1'; reset role; select reviewed_at is null from ma_listings where id = '$L1'" t authenticated
t "Adresse non https refusée"                      $M "" "update ma_listings set cover_photo_url = 'http://exemple.fr/a.jpg' where id = '$L1'" "ERROR:  new row for relation \"ma_listings\" violates check constraint" authenticated
t "Un autre membre ne change pas la photo"         $K "" "update ma_listings set cover_photo_url = '$PHOTO' where id = '$L1' returning id" "" authenticated
t "Photo lisible des visiteurs (annonce publiée)"  "" "update ma_listings set cover_photo_url = '$PHOTO' where id = '$L1'" "select cover_photo_url from ma_listings where id = '$L1'" "https://exemple.supabase.co" anon
t "Bucket public de 2 Mo"                          "" "" "reset role; select public, file_size_limit from storage.buckets where id = 'listing-covers'" "t|2097152" authenticated
