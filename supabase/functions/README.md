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

### Mise en route (une fois), depuis le tableau de bord

1. **Resend** : domaine vérifié et clé d'API « Sending access ».
2. **SQL Editor** : toutes les migrations passées, exécuter `supabase/production/activer-emails.sql`. Il active pg_cron et
   pg_net, range dans le coffre (Vault) l'adresse des fonctions et un secret tiré au hasard, planifie `gofounders-emails` et
   `gofounders-delais`, puis affiche le secret. Ne le collez dans aucune conversation.
3. **Edge Functions > Deploy a new function > Via Editor** : nom `envoyer-emails` (exactement), coller
   `supabase/production/envoyer-emails-a-coller.ts` en entier, déployer.
4. **Réglages de la fonction** : désactiver la vérification du jeton (« Verify JWT »), la fonction vérifie son propre secret.
5. **Edge Functions > Secrets** :
   - `RESEND_API_KEY` : la clé Resend ;
   - `RESEND_FROM` : `Foundeel <noreply@foundeel.com>` ;
   - `SITE_URL` : `https://foundeel.com` (liens des e-mails) ;
   - `CRON_SECRET` : le secret affiché à l'étape 2.
   L'adresse du projet et sa clé secrète sont fournies par Supabase, rien à faire.

L'éditeur donne parfois à la fonction une adresse tirée au hasard (`smooth-task`…), que le changement de nom affiché ne
modifie pas. L'adresse réelle est la fin de l'URL de la fonction. Dans ce cas, inutile de redéployer : la fonction répond
aussi aux sous-adresses, il suffit d'indiquer la sienne dans le coffre.

```sql
select vault.update_secret(id, 'https://<projet>.supabase.co/functions/v1/<adresse réelle>')
from vault.secrets where name = 'gofounders_functions_url';
```

C'est le cas en production : `…/functions/v1/smooth-task`.

En ligne de commande : `supabase functions deploy envoyer-emails --no-verify-jwt --project-ref <référence du projet>`.
Après une modification de la fonction : `node supabase/outils/generer-fonction-emails.mjs`, puis recoller le fichier.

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
