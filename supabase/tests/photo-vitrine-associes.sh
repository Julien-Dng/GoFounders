#!/usr/bin/env bash
# Tests de la photo des associés sur la vitrine publique (2026-12-15-photo-vitrine-associes.sql).
# Même base de test locale que compte-multi-usages.sh ; chaque cas est annulé (ROLLBACK).
# Usage : D=<dossier du socket> bash supabase/tests/photo-vitrine-associes.sh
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
N=${U}07; ADM=${U}08

echo "== Photo des associés sur la vitrine"
ASSO=$(psql -h $D -p 5499 -U postgres -d tr -qtA -c "select id from profiles where associate_offered_at is not null and role::text <> 'pro' limit 1")
VITRINE="update profiles set public_listing = true, photo_url = 'https://exemple.fr/p.jpg', title = coalesce(nullif(title, ''), 'Développeur') where id = '$ASSO'"
# Depuis 2026-12-16c-vitrine-associes-visibles.sql, un associé visible y figure avec sa photo, sans case à part.
t "Associé visible : photo sur la vitrine"            ""   "$VITRINE" "set local role anon; select count(photo_url) from list_public_marketplace() where profile_id = '$ASSO'" 1
t "L'associé donne son accord lui-même"               $ASSO "$VITRINE" "update profiles set public_photo = true where id = '$ASSO'; select public_photo from profiles where id = '$ASSO'" t
t "Avec accord : photo sur la vitrine"                ""   "$VITRINE; update profiles set public_photo = true where id = '$ASSO'" "set local role anon; select photo_url from list_public_marketplace() where profile_id = '$ASSO'" "https://exemple.fr/p.jpg"
t "Profil masqué : plus rien sur la vitrine"          ""   "$VITRINE; update profiles set is_visible = false where id = '$ASSO'" "set local role anon; select count(*) from list_public_marketplace() where profile_id = '$ASSO'" 0
t "Un autre membre ne coche pas à sa place"           $N   "" "update profiles set public_photo = true where id = '$ASSO'; reset role; select public_photo from profiles where id = '$ASSO'" f
