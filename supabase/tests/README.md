# Tests SQL locaux

Base PostgreSQL 16 locale qui imite Supabase, pour vérifier les règles d'accès avant de toucher à la vraie base.

```bash
D=/var/tmp/pgtest
mkdir -p $D && chown postgres $D
su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D/data -A trust"
su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $D/data -o '-p 5499 -k $D' -l $D/log start"
su postgres -c "createdb -h $D -p 5499 tr"
P="psql -h $D -p 5499 -U postgres -d tr -v ON_ERROR_STOP=1 -q"
$P -f supabase/tests/socle-local.sql
for f in supabase/2026-*.sql; do $P -f "$f" || break; done
for f in comptes-test annonces-demo pros-demo demo-complete; do $P -f supabase/seed/$f.sql; done
# Rattrapage des comptes existants (comme en production, où les comptes précèdent la migration) : rejouable.
$P -f supabase/2026-12-05b-recherche-reprise-cession.sql
$P -f supabase/2026-12-06-inscription-reprise-et-cession.sql  # 12-05b ci-dessus remet une version plus ancienne de route_signup_ma_fields
bash supabase/tests/compte-multi-usages.sh   # chaque ligne doit commencer par « ok »
bash supabase/tests/annonces-cycle-de-vie.sh # brouillons, corrections, refus, acheteurs, recherche / cession
bash supabase/tests/photo-vitrine-associes.sh # photo des associés sur la vitrine, avec leur accord
bash supabase/tests/verification-nouvel-essai.sh # dossier vérifié : nouvel essai gratuit après un refus
bash supabase/tests/dossiers-renforces.sh   # dossiers standards et renforcés, délais 24 h / 72 h, disponibilité, crédit
bash supabase/tests/photo-annonce.sh         # photo de l'annonce : relecture, adresse, bucket public
bash supabase/tests/suivi-prive.sh          # suivi privé du repreneur, date de disponibilité lisible
bash supabase/tests/ia-analyse-partagee.sh  # IA : analyse partagée, 5 générations par annonce, plafond quotidien, signalements
bash supabase/tests/associe-investisseur.sh # associé investisseur : apport à la place de la compétence, côté associé et côté projet
bash supabase/tests/emails.sh               # file d'e-mails : lot réservé, nouvel essai, abandon, droits
bash supabase/tests/notifications-email.sh  # réglage « Recevoir les notifications par e-mail », e-mails périmés
node --test supabase/functions/envoyer-emails/emails.test.ts # modèles et envoi des e-mails (Node 22.18+)
```

`socle-local.sql` ajoute aussi les droits par défaut que Supabase accorde et qui ne figurent pas dans les migrations
(mise à jour de son profil, création d'une conversation, d'un projet ou d'une annonce).
