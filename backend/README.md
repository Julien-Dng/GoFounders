# Foundeel — back Python (assistant IA)

API FastAPI qui sert l'assistant contextuel de `/coaching-ia`. Elle :

1. vérifie le jeton de session Supabase envoyé par l'appli Angular ;
2. vérifie côté serveur que l'utilisateur est en plan PRO ou PREMIUM ;
3. charge ses données réelles (profil, projet, conversations, annonces M&A) avec la clé `service_role` ;
4. interroge le modèle d'IA avec ces données dans le prompt et renvoie une réponse + des actions rapides.

Fournisseur d'IA : **OpenAI** si la clé `openAIkey` (ou `OPENAI_API_KEY`) est renseignée, sinon **Claude**
(`ANTHROPIC_API_KEY`). Modèle par défaut : `gpt-6.1-sol` (modifiable avec `OPENAI_MODEL`).

## Installation

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows : .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env             # puis remplir les clés
```

Le fichier `.env` peut aussi être à la racine du projet (`../.env`) : les deux sont lus.

```bash
```

## Lancement

```bash
uvicorn app.main:app --reload --port 8000
```

Côté Angular, `aiApiUrl` dans `src/environments/environment.ts` doit pointer vers cette URL
(`http://localhost:8000` par défaut).

## Tests

```bash
pytest
```

Les tests n'appellent ni Supabase ni OpenAI / Anthropic (clients simulés).

## Routes

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/health` | Le service tourne ; `ia` et `paiements` disent si leur clé est présente, `mode_paiements` (`reel` ou `test`) de quel compte Stripe |
| `GET` | `/api/coaching-ia/contexte` | Données affichées dans le panneau « Ce que je sais sur vous » |
| `POST` | `/api/coaching-ia/messages` | `{ "messages": [{ "role": "user", "content": "..." }] }` → `{ "reply", "actions" }` |
| `POST` | `/api/ma/annonces/{id}/brouillon` | Cédant, sur son annonce enregistrée : `{ "description": "..." }` → titre, accroche, description anonymisée, champs du formulaire, `identifying_details`, `uses_left` |
| `POST` | `/api/ma/annonces/{id}/ameliorer` | Cédant : contenu actuel du formulaire → titre, accroche et description proposés, points forts, `identifying_details`, `missing_info`, `uses_left`. 5 générations par annonce avec `/brouillon` (429 au-delà, rendue si l'IA échoue) |
| `POST` | `/api/ma/annonces/{id}/analyse` | Membre qui a débloqué le dossier (50 €) : `{ analysis, metrics, generated_at }`. Chiffres calculés par le programme (`compute_metrics`), commentés par l'IA. Une analyse par annonce, enregistrée dans `ma_listing_analyses` et montrée à chaque repreneur, refaite seulement si le dossier change. 422 (message neutre) si le dossier ressemble à une consigne adressée à l'IA ou si la réponse contient une adresse web, des coordonnées ou un conseil d'achat : rien n'est enregistré et l'annonce est signalée aux admins (`flag_listing_for_ai`) |
| `POST` | `/api/paiements/session` | Membre connecté : `{ "product", "listing_id"?, "evidence"? }` → `{ "url" }` de la page de paiement Stripe Checkout (rôle et propriété de l'annonce vérifiés) |
| `POST` | `/api/paiements/portail` | Membre connecté ayant déjà payé : `{ "url" }` du portail Stripe (factures, carte, résiliation) |
| `POST` | `/api/stripe/webhook` | Appelé par Stripe uniquement (signature vérifiée) : accorde, prolonge ou retire les droits |

Plafonds quotidiens pour tout le site : `AI_DAILY_ANALYSES` (200) et `AI_DAILY_LISTING_CALLS` (300), 503 au-delà ;
fixez aussi un plafond de dépense chez le fournisseur d'IA.

Codes d'erreur : `401` non connecté, `403` plan FREE, `429` plus de `MAX_REQUESTS_PER_HOUR` questions
par heure, `503` fournisseur d'IA indisponible.

## E-mails métier (Resend)

Ils ne passent plus par ce back. Supabase met les événements en file (`email_outbox`) et sa fonction
`envoyer-emails` les envoie avec Resend toutes les minutes : voir `supabase/functions/README.md`
(migration `2026-12-29-emails-supabase.sql`). Le back peut donc s'arrêter ou s'endormir sans retarder les e-mails.

## Paiements Stripe

Sans `STRIPE_SECRET_KEY`, les routes de paiement répondent `503`. Compte Stripe à part pour Foundeel (société Oasis Web
Agency). Mise en route, d'abord dans un sandbox (espace de test), puis à l'identique dans le compte réel :

1. **Supabase** : `supabase/2026-10-24-paiements-stripe.sql` et les migrations suivantes sont passées.
2. **Clé API** : clé limitée (`rk_…`) nommée « Foundeel back », autorisations personnalisées, tout sur « Aucune » sauf :
   Checkout Sessions, Customers, Subscriptions, Customer Portal et Tax Rates en écriture, Payment Methods en lecture. La mettre dans
   Cloudflare, secret `STRIPE_SECRET_KEY`.
3. **Webhook** (Workbench > Webhooks) : événements de « Votre compte », format instantané (Snapshot),
   `https://api.foundeel.com/api/stripe/webhook`, événements `checkout.session.completed`,
   `checkout.session.async_payment_succeeded` (paiements différés, ex. SEPA), `invoice.paid`,
   `customer.subscription.deleted`. Clé de signature `whsec_…` dans Cloudflare, secret `STRIPE_WEBHOOK_SECRET`.
4. **Portail client** : Paramètres > Facturation > Portail client, à activer (résiliation, factures, moyens de paiement).
5. **Redémarrer le back** (nouveau déploiement, ou 15 minutes sans requête) : `/health` doit répondre `"paiements":true`
   et le bon `mode_paiements`.
6. **Site** : `paymentMode: 'stripe'` (`scripts/write-environment.mjs` pour le site en ligne,
   `src/environments/environment.ts` en local).
7. **Tester** dans le sandbox avec la carte `4242 4242 4242 4242` (date future, n'importe quel CVC). En local, la CLI Stripe
   relaie les webhooks : `stripe listen --forward-to localhost:8000/api/stripe/webhook`.
8. **Mise en ligne** : clé, webhook et portail du compte réel (`rk_live_…`), puis exécuter
   `supabase/production/supprimer-paiements-simules.sql` (supprime `simulate_purchase` et `simulate_listing_purchase`,
   efface les clients Stripe de test).

Les prix sont définis dans `app/payments.py` (`OFFERS`), à garder alignés sur `src/app/core/config/offers.ts`.
Ils sont **TTC** : Oasis Web Agency est redevable de la TVA. Le taux de 20 % compris dans le prix est retrouvé, ou créé au
premier paiement (`vat_rate_id`), et figure sur chaque facture ; sans lui, aucun paiement n'est ouvert. Le numéro de TVA
d'Oasis s'ajoute dans Paramètres > Facturation > Factures (numéro fiscal par défaut). Nom et adresse du client sont
demandés au paiement. Même taux pour tous les acheteurs : à revoir en cas de ventes à des entreprises étrangères.
Aucun produit n'est à créer dans Stripe. PREMIUM reste sur devis (non achetable en ligne).

## Organisation

- `app/main.py` : routes FastAPI, authentification, contrôle du plan, limite de requêtes
- `app/supabase.py` : vérification du jeton, lecture du contexte utilisateur, droits après paiement (`apply_purchase`)
- `app/payments.py` : catalogue des offres, appels à l'API Stripe (httpx, sans SDK) et vérification de la signature des webhooks
- `app/prompt.py` : system prompt (instructions fixes + données de l'utilisateur)
- `app/ma_ai.py` : outils IA M&A (brouillon d'annonce anonymisée, analyse de dossier), limités à 10 demandes par heure et par utilisateur ; `owner_id` et `contact_info` ne sont jamais transmis au modèle
- `app/assistant.py` : prompt, lecture de la réponse JSON, filtrage des actions selon le rôle
- `app/llm_openai.py` : appel OpenAI (Responses API, sortie JSON stricte, `store=False`)
- `app/llm_anthropic.py` : appel Claude (`claude-opus-5-5`, repli automatique en cas de refus)
- `app/models.py` : modèles de données

## Déploiement

### Cloudflare Containers (choix retenu)

Un Worker (`worker/index.ts`, configuration `wrangler.jsonc`) reçoit les requêtes et les transmet à un conteneur
construit depuis le `Dockerfile` (seuls `requirements.txt` et `app/` y entrent, aucun secret). Le conteneur démarre à
la première requête (quelques secondes) et s'endort après 15 minutes sans requête ; un seul conteneur sert tout le
site, ce qui garde juste la limite de demandes à l'IA par heure. Les e-mails ne dépendent pas du back (Supabase).

Prérequis : un compte Cloudflare avec l'offre payante Workers (les conteneurs ne sont pas dans l'offre gratuite).
Docker n'est pas nécessaire sur votre ordinateur : GitHub construit l'image et déploie
(`.github/workflows/deploy-api.yml`, à chaque push sur `astra-design` qui touche `backend/`, après les tests).

1. Cloudflare : activer l'offre Workers Paid, puis My Profile > API Tokens > Create Token, modèle « Edit Cloudflare
   Workers », en ajoutant la permission de compte « Containers : Edit » (ou « Cloudchamber : Edit ») ; zone `foundeel.com`.
2. GitHub : dépôt > Settings > Secrets and variables > Actions > New repository secret : `CLOUDFLARE_API_TOKEN` et
   `CLOUDFLARE_ACCOUNT_ID`. Le déploiement part au prochain push qui touche `backend/` (le bouton Run workflow n'apparaît
   que si le fichier est aussi sur la branche `main`), ou en relançant le dernier passage (onglet Actions > Re-run all jobs).
   Sans ces deux secrets, le déploiement est ignoré (les tests tournent quand même).
3. Secrets du back, dans Cloudflare (Workers & Pages > gofounders-api > Settings > Variables and Secrets > Add, type
   « Secret » ; ou `npx wrangler secret put NOM`, la valeur se tape dans le terminal) :
   - `SUPABASE_SERVICE_ROLE_KEY` : clé secrète Supabase (`sb_secret_…` ou ancienne `service_role`) ;
   - `openAIkey` (ou `ANTHROPIC_API_KEY`) : sans elle, le back démarre et seules les routes d'IA répondent 503 ;
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` : sans elles, les routes de paiement répondent 503.
   `SUPABASE_URL`, `SITE_URL` et `ALLOWED_ORIGINS` ne sont pas secrets : ils sont dans `wrangler.jsonc` (`vars`).
   Sans `SUPABASE_SERVICE_ROLE_KEY`, le conteneur ne démarre pas.
   Seules les variables listées dans `worker/index.ts` (`FORWARDED`) entrent dans le conteneur ; une nouvelle valeur
   est prise au prochain démarrage du conteneur (après 15 minutes sans requête, ou après un nouveau déploiement).
4. Vérifier : `https://api.foundeel.com/health` répond `{"status":"ok","ia":true,"paiements":true}` (adresse créée par `routes`, `wrangler.jsonc`).
5. Brancher le reste : le site en ligne appelle déjà `https://api.foundeel.com` (`scripts/write-environment.mjs`, à
   remplacer par la variable de build `AI_API_URL` si l'adresse change) ; mettre le webhook Stripe sur
   `https://api.foundeel.com/api/stripe/webhook`.

Mise à jour du back : un push sur `astra-design` qui touche `backend/` (ou Run workflow). Avec Docker sur l'ordinateur,
`npm install` puis `npx wrangler deploy` depuis `backend/` marche aussi. Journaux : Workers > gofounders-api > Logs.

### Autre hébergeur

N'importe quel hébergeur de conteneurs ou de Python (Render, Railway, Fly.io, Scaleway…) : le même `Dockerfile`, ou la
commande `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, avec les variables de `.env.example` et l'URL du site
Angular dans `ALLOWED_ORIGINS`. La limite de requêtes est gardée en mémoire : avec plusieurs instances, elle
s'applique par instance.
