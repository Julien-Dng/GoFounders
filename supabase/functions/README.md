# Fonctions Supabase

## `envoyer-emails` : e-mails métier par Resend

Les fonctions SQL mettent les e-mails en file (`email_outbox`) : nouveau message, demande d'accès, décision du cédant,
modération, délais des dossiers renforcés, disponibilité, crédit. Toutes les minutes, pg_cron appelle
`trigger_email_sending()`, qui appelle cette fonction (par pg_net) seulement s'il y a quelque chose à envoyer.
La fonction réserve un lot de 20 e-mails (`claim_pending_emails`), les prépare (`templates.ts`), les envoie avec Resend
et rend compte de chaque envoi (`finish_email`). Un échec est retenté après 2, 4, 8 puis 16 minutes, 5 essais au plus.
Aucun e-mail ne contient d'information confidentielle. Migration : `supabase/2026-12-29-emails-supabase.sql`.

Fichiers : `index.ts` (point d'entrée, vérifie le secret), `send.ts` (envoi du lot), `templates.ts` (20 modèles),
`emails.test.ts` (tests, non déployés : `node --test supabase/functions/envoyer-emails/emails.test.ts`).

### Mise en route (une fois)

1. **Resend** : vérifier le domaine du site (enregistrements DNS fournis par Resend), puis créer une clé d'API.
2. **Un secret pour l'appel** : générer une longue valeur aléatoire (au moins 32 caractères), par exemple avec
   `openssl rand -hex 32` sur votre ordinateur. Elle sert deux fois, étapes 4 et 5. Ne la collez dans aucune conversation.
3. **Déployer la fonction**, sans vérification du jeton Supabase (elle vérifie son propre secret) :
   `supabase functions deploy envoyer-emails --no-verify-jwt --project-ref <référence du projet>`
   (ou, dans le tableau de bord : Edge Functions > Deploy a new function, avec les trois fichiers `index.ts`, `send.ts`,
   `templates.ts`, puis décocher « Verify JWT » dans ses réglages).
4. **Secrets de la fonction** (Edge Functions > Secrets) :
   - `RESEND_API_KEY` : la clé Resend ;
   - `RESEND_FROM` : `Foundeel <notifications@votre-domaine.fr>` (adresse du domaine vérifié) ;
   - `SITE_URL` : l'adresse du site, par exemple `https://foundeel.com` (liens des e-mails) ;
   - `CRON_SECRET` : la valeur de l'étape 2.
   `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont fournis par Supabase, rien à faire.
5. **Coffre (Vault)**, dans SQL Editor, en remplaçant les deux valeurs :
   ```sql
   select vault.create_secret('https://<référence du projet>.supabase.co/functions/v1', 'gofounders_functions_url');
   select vault.create_secret('<valeur de l''étape 2>', 'gofounders_cron_secret');
   ```
6. **Extensions** : activer `pg_cron` et `pg_net` (Database > Extensions), puis exécuter (ou rejouer)
   `supabase/2026-12-29-emails-supabase.sql` : il planifie la tâche `gofounders-emails`.

### Vérifier

- `select * from cron.job_run_details order by start_time desc limit 5;` : la tâche tourne chaque minute.
- `select status_code, content from net._http_response order by created desc limit 5;` : réponses de la fonction
  (`{"sent":…,"failed":…}`, 401 si les deux secrets diffèrent, 503 s'il manque la clé Resend).
- `select template, attempts, last_error from email_outbox where sent_at is null;` : e-mails en attente ou en échec.
- Edge Functions > envoyer-emails > Logs : erreurs de Resend.

Les e-mails de compte (confirmation, mot de passe) restent envoyés par Supabase Auth : configurer Resend comme serveur
SMTP (Authentication > Emails > SMTP Settings) pour qu'ils partent aussi de votre domaine. Réglages et modèles en français :
`supabase/modeles-emails-compte/README.md`.

### Ajouter un e-mail

Ajouter le modèle dans `templates.ts` (objet, paragraphes avec `{valeurs}` du payload, bouton, lien), autoriser son nom
dans la contrainte `email_outbox_template_check` par une migration, le mettre en file avec `enqueue_email`, puis
redéployer la fonction. Jamais d'information confidentielle dans un e-mail.
