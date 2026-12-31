#!/bin/bash
# Associé investisseur (2026-12-31b-associe-investisseur.sql) : un apport à la place de la compétence, côté associé et côté
# projet. Même base que compte-multi-usages.sh. Chaque cas est annulé (ROLLBACK).
# Usage : D=<dossier du socket> bash supabase/tests/associe-investisseur.sh
D=${D:-/var/tmp/pgtest}
clean() { grep -v '^COMMIT$\|^BEGIN$\|^SET$\|^ROLLBACK$' | tr '\n' ' ' | sed 's/psql:<stdin>:[0-9]*: //;s/CONTEXT.*//;s/DETAIL.*//' | cut -c1-90; }
show() { ok=KO; [[ "$2" == $3* ]] && ok=ok; printf '%-3s %-66s -> %s\n' "$ok" "$1" "$2"; }
r() { show "$1" "$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL | clean
begin; set local role authenticated; set local request.jwt.claim.sub = '$2';
$3;
rollback;
SQL
)" "$4"; }
s() { show "$1" "$(psql -h $D -p 5499 -U postgres -d tr -qtA -v ON_ERROR_STOP=1 2>&1 <<SQL | clean
begin;
$2;
rollback;
SQL
)" "$3"; }
U=a1000000-0000-4000-8000-0000000000; LU=${U}04; N=${U}07; A=${U}10
BIO="J ai dirigé puis transmis une entreprise de quarante salariés et je veux accompagner un projet"
BASE="title='Ancien dirigeant', skills='{}', bio='$BIO', photo_url='https://exemple.fr/lu.jpg'"
INV="update profiles set $BASE, associate_details='{\"role\":\"investisseur\",\"mobility\":\"mixte\",\"involvement\":\"decisions\"}' where id='$LU'"
psql -h $D -p 5499 -U postgres -d tr -qtA -c "update profiles set photo_url = 'https://exemple.fr/' || id || '.jpg' where associate_offered_at is not null and coalesce(photo_url, '') = ''" > /dev/null

echo "== Associé"
r "Sans compétence ni rôle investisseur : profil incomplet"   $LU "update profiles set $BASE where id='$LU'; select associate_profile_complete('$LU')" f
r "Associé technique sans compétence : profil incomplet"      $LU "update profiles set $BASE, associate_details='{\"role\":\"technique\"}' where id='$LU'; select associate_profile_complete('$LU')" f
r "Associé investisseur sans compétence : profil complet"     $LU "$INV; select associate_profile_complete('$LU')" t
r "Sans présentation : toujours incomplet"                    $LU "$INV; update profiles set bio = 'Court' where id='$LU'; select associate_profile_complete('$LU')" f
r "Il devient visible"                                        $LU "$INV; select set_associate_offer(true) is not null; select is_associate('$LU')" "t t"
r "Sans photo : refusé, comme les autres"                     $LU "$INV; update profiles set photo_url = null where id='$LU'; select set_associate_offer(true)" "ERROR:  PHOTO_REQUISE"
r "Il écrit à un porteur de projet"                           $LU "$INV; insert into conversations (participant_a, participant_b) values ('$LU','$N'); select context from conversations where participant_a='$LU' and participant_b='$N'" projet
r "Un porteur le voit et peut l'ajouter aux favoris"          $LU "$INV; select set_associate_offer(true) is not null; set local request.jwt.claim.sub = '$N'; select count(*) from profiles where id='$LU'" "t 1"
r "Il change de rôle sans compétence : plus visible"          $LU "$INV; select set_associate_offer(true) is not null; update profiles set associate_details='{\"role\":\"finance\"}' where id='$LU'; select is_associate('$LU')" "t f"
r "Vitrine publique : présent, sans son rôle ni son apport"   $LU "$INV; select set_associate_offer(true) is not null; set local role anon; select title, skills from list_public_marketplace() where profile_id='$LU'" "t Ancien dirigeant|{}"

echo "== Apport"
r "Sans réponse : « À discuter »"                             $LU "$INV; select investment_readiness from profiles where id='$LU'" discuss
r "« Prêt à investir » conservé"                              $LU "$INV; update profiles set investment_readiness='yes' where id='$LU'; select investment_readiness from profiles where id='$LU'" yes
r "« Non » impossible pour un investisseur"                   $LU "$INV; update profiles set investment_readiness='no' where id='$LU'; select investment_readiness from profiles where id='$LU'" discuss
r "« Non » accepté pour les autres rôles"                     $A  "update profiles set associate_details='{\"role\":\"technique\"}', investment_readiness='no' where id='$A'; select investment_readiness from profiles where id='$A'" no
r "Implication hors liste refusée"                            $LU "update profiles set associate_details='{\"role\":\"investisseur\",\"involvement\":\"rendement\"}' where id='$LU'" "ERROR:  new row for relation"
r "Montant refusé dans la fiche"                              $LU "update profiles set associate_details='{\"role\":\"investisseur\",\"amount\":50000}' where id='$LU'" "ERROR:  new row for relation"

echo "== Projet"
P() { echo "insert into projects (owner_id, name, description, stage, project_details, is_active) values ('$LU','Atelier','$BIO','idea','{\"roles\": [$1]}'::jsonb,$2)"; }
IR='{"role":"Associé investisseur","equity":"moins_10","contribution":"oui"}'
r "Investisseur recherché : publié sans compétence ni temps"  $LU "$(P "$IR" true); select is_active, looking_for, skills_needed, open_to_equity from projects where owner_id='$LU'" 't|{"Associé investisseur"}|{}|t'
r "Sans place au capital : refusé"                            $LU "$(P '{"role":"Associé investisseur","contribution":"oui"}' true)" "ERROR:  PROJET_INCOMPLET"
r "Sans apport : refusé"                                      $LU "$(P '{"role":"Associé investisseur","equity":"moins_10"}' true)" "ERROR:  PROJET_INCOMPLET"
r "Apport « Non demandé » : refusé"                           $LU "$(P '{"role":"Associé investisseur","equity":"moins_10","contribution":"non"}' true)" "ERROR:  PROJET_INCOMPLET"
r "Un autre rôle garde ses exigences"                         $LU "$(P '{"role":"Associé technique","equity":"moins_10","contribution":"oui"}' true)" "ERROR:  PROJET_INCOMPLET"
r "Deux rôles, dont un incomplet : refusé"                    $LU "$(P "$IR"',{"role":"Associé technique","equity":"moins_10"}' true)" "ERROR:  PROJET_INCOMPLET"
r "Brouillon : écrit déjà à un associé visible"               $LU "$(P "$IR" false); insert into conversations (participant_a, participant_b) values ('$LU','$A'); select context from conversations where participant_a='$LU' and participant_b='$A'" projet
r "Montant refusé dans un rôle"                               $LU "$(P '{"role":"Associé investisseur","equity":"moins_10","contribution":"oui","amount":50000}' false)" "ERROR:  new row for relation"

echo "== Inscription"
NEW="insert into auth.users (id, email, raw_user_meta_data) values ('b9000000-0000-4000-8000-000000000001','inv@gofounders.test'"
s "Rôle copié, apport « À discuter », aucune compétence"      "$NEW, '{\"display_name\":\"I\",\"usages\":[\"associe\"],\"skills\":[],\"associate_details\":{\"role\":\"investisseur\",\"mobility\":\"mixte\"}}'); select associate_details->>'role', investment_readiness, skills from profiles where email='inv@gofounders.test'" "investisseur|discuss|{}"
