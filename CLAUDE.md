# CLAUDE.md — Foundeel

> Ce fichier est la référence complète du projet Foundeel.
> Lis-le entièrement avant d'écrire la moindre ligne de code. À tenir à jour à chaque changement de règle produit.
> **Nom** : la plateforme s'appelle **Foundeel** (anciennement GoFounders, `2026-12-31-nom-foundeel.sql`). Seuls les
> identifiants techniques gardent l'ancien nom : dépôt, Workers Cloudflare `gofounders` / `gofounders-api`, projet Angular et
> `dist/gofounders`, tâches pg_cron `gofounders-*`, secrets du coffre `gofounders_*`, clés du navigateur `gofounders.*`,
> comptes de test `@gofounders.test`. Tout texte affiché dit Foundeel. Domaine : `foundeel.com` (`wrangler.jsonc`, assistance `support@foundeel.com`). Logo : `src/assets/images/foundeel-logo-256.png`
> (symbole), `foundeel-logo-complet.png` (symbole et nom), icônes `src/assets/icons/` ; nom écrit « Found » + « eel » en `#0BD2B1`.

---

> Le produit est centré sur la **reprise d'entreprises de tous secteurs** (commerce, restauration, artisanat, services,
> industrie, activités en ligne ; `2026-11-05c-toutes-entreprises.sql`) et la **recherche d'associés**. Notes détaillées :
> `docs/REFONTE-REPRISE.md`, `docs/PLAN-COMPTE-MULTI-USAGES.md` et le système de design `docs/DESIGN.md` (sobre,
> « fiche de cession »), qui priment en cas de conflit.
> **Backend : Supabase** (base, authentification, stockage, fonctions SQL, e-mails par la fonction `envoyer-emails` et
> Resend) + back Python FastAPI (`backend/`) pour l'IA et Stripe. Il n'y a pas de Firebase.
> **Modules** activés ou masqués par `src/app/core/config/features.ts` (associés, pros, compte pro des cabinets, assistant,
> accès Plus, offres cédant payantes) : un module masqué disparaît du site, ses règles Supabase restent.

---

## 🎯 Vision du produit

**Foundeel** est une plateforme française qui met en relation :
- Des **porteurs de projet / entrepreneurs** qui cherchent des associés, co-fondateurs
- Des **associés / experts** (développeurs, commerciaux, experts métier) qui proposent leurs compétences
- Des **acheteurs / repreneurs** d'entreprises existantes
- Des **vendeurs** souhaitant céder leur entreprise

Le produit est composé de **deux verticales** :
1. **Trouver un associé** — mise en relation entre porteurs de projet et associés
2. **Marketplace M&A** — achat et cession d'entreprises (publication gratuite pour les cédants, 50 € par dossier d'entreprise pour le repreneur)

---

## 👤 Compte multi-usages (novembre 2026)

Un seul compte par personne, qui **cumule des usages** (choisis à l'inscription, ajoutés par les actions, modifiables dans Paramètres > Mes objectifs) : `reprise`, `cession`,
`projet` (cherche des associés), `associe` (rejoindre un projet). Plan complet : `docs/PLAN-COMPTE-MULTI-USAGES.md`,
migration `supabase/2026-11-13-compte-multi-usages.sql`, tests `supabase/tests/`.

- Les usages (« objectifs ») se cochent dans Paramètres (volets Compte, Notifications, Mes objectifs, Supprimer mon compte ; `setUsages`), et le tableau de bord propose « Ne plus me proposer cette étape » sur la carte « prochaine étape » (masquage dans le navigateur, sans toucher aux objectifs ni aux accès). Ils s'ajoutent d'eux-mêmes après une action confirmée (projet publié, annonce déposée, dossier débloqué, `2026-11-15-objectifs-automatiques.sql`). « Rejoindre un projet » vient seulement de la case « Proposer mon profil aux porteurs de projet » (`/profil/associe`, `set_associate_offer`) ou de l'inscription. Pages dédiées : `/mon-projet` (rubrique « Mon projet » du menu, plus un onglet de Mon profil) et `/profil/associe` (page à part, sans onglets avec le profil général ; carte d'accès sur Mon profil selon `profileTabsFor()`, `user.model.ts` : objectif `associe` ou profil commencé, `associate_started_at`, `2026-11-26-profil-associe-commence.sql`, posé au premier enregistrement ; ou `associate_offered_at`, ou apport renseigné) ; sinon ces pages s'ouvrent depuis « Découvrir d'autres usages ». URL directes conservées ; aucun droit n'en dépend. Mes favoris : `/favoris`, entreprises (`listing_favorites`, `2026-11-16-favoris.sql`), projets et associés (`member_favorites`, `2026-11-24-favoris-membres.sql`), invisibles des personnes enregistrées. Espace membre : bandeau bleu à gauche (`MemberShellComponent`, pages listées dans `core/config/member-area.ts`, entrées dans `core/config/member-nav.ts`, reprises telles quelles par le menu burger du site pour un membre connecté). Menu adapté (`buildMemberNav`) : rubriques communes (Tableau de bord, Messages, Mon profil, Paramètres), puis selon les objectifs **et** les contenus existants (`get_my_nav_flags`, `2026-12-17-menu-membre.sql`, `NavStateService`) : Mon projet et S’associer (objectif projet ou projet, brouillon compris), S’associer (objectif associé), Reprendre ou céder (reprise ; intitulés alignés sur les onglets du header : Reprendre ou céder, S’associer, Accompagnement, Tarifs), Mes entreprises (reprise, cession, annonce même en brouillon ou dossier débloqué), Mes favoris (dès un favori). Chargé avant affichage (emplacements vides, jamais le menu complet qui se réduit) ; échec → rubriques communes et « Réessayer » ; création d'un projet, d'une annonce, d'un dossier ou d'un favori → rubrique ajoutée aussitôt (`markProject`, `markListing`, `markDossier`, `refresh`), dernier favori retiré → entrée retirée, la page reste ouverte. « Découvrir d'autres usages » en bas du bandeau : déposer une annonce, explorer les entreprises, estimer mon entreprise, présenter un projet, proposer mes compétences, accompagnement (annuaire des pros, sans toucher aux objectifs). Offre et facturation dans le menu du compte (avatar). Rien n'est interdit : toutes les pages restent accessibles par lien direct, les droits sont vérifiés par Supabase. Compte pro : menu réduit à Tableau de bord, Accompagnement (annuaire des pros), Messages, Mon profil, Offre et facturation, Paramètres, les autres pages restant accessibles par lien direct ; annonces `/ma` comprises pour un membre connecté, avec un en-tête compact) ; pages publiques avec la barre du haut, grand en-tête de `/ma` réservé aux visiteurs.
- **Visibilité et contact** (`2026-11-17-visibilite-contact.sql`, détail dans le plan) : consulter = tout membre connecté ; apparaître = « Rendre mon profil visible » (associé, recherche et vitrine publique, photo obligatoire) ou projet publié (recherche et vitrine) ; écrire à un porteur = profil d'associé complété (visible ou non) ; écrire à un associé = projet présenté, brouillon accepté ; confidentiel = autorisation du porteur ; 20 nouvelles conversations par jour au plus. Photo obligatoire pour apparaître comme associé (`2026-12-10-photo-associes.sql` : `is_associate()` l'exige, `set_associate_offer` renvoie `PHOTO_REQUISE`, photo supprimée = retiré de la recherche ; écrire aux porteurs reste possible sans photo) ; cartes d'associés façon place de marché avec « Prénom N. » (`shortDisplayName()`, `user.model.ts`), nom complet sur la fiche. Apport de l'associé (`profiles.investment_readiness` : yes, discuss, no, sans montant, `2026-11-25-apport-associe.sql`) : question sur « Mon profil d'associé », mention sur la fiche, filtre « Prêt à investir » dans la recherche, bonus de 3 à 5 points quand le projet est ouvert à un apport ; jamais sur la vitrine. « Mes entreprises » (favoris, dossiers débloqués, mes annonces) ; « Offre et facturation » (`/abonnement`).
- **Associé investisseur** (`2026-12-31b-associe-investisseur.sql`, tests `supabase/tests/associe-investisseur.sh`) : rejoindre un projet avec un apport, sans compétence obligatoire. Type de profil à part entière à l'étape 1 de l'inscription (carte « Je veux devenir associé investisseur », `?profil=investor`, usage `associe`, rôle et implication enregistrés ; choisi avec « Je veux devenir associé », la compétence reste demandée). Rôle `investisseur` de `core/config/associate-details.ts` (inscription ou « Mon profil d'associé ») : l'apport remplace la compétence pour écrire et pour apparaître (`bringsSkillOrContribution()`, `associate_profile_complete`, `is_associate`), intitulé, présentation et photo restent exigés ; apport « Prêt à investir » ou « À discuter », jamais « Non » (trigger `keep_investor_contribution`) ; « Comment souhaitez-vous vous impliquer ? » obligatoire (`involvement` : conseils et réseau, décisions importantes, au quotidien, à discuter ; volontairement aucun choix « en retrait »). Accueil et `/associes` disent qu'un associé peut apporter « ses compétences, un financement, ou les deux », jamais « trouvez des investisseurs » ni « financez votre projet » ; aucun badge investisseur sur la vitrine (attend l'avis de l'avocat). Côté projet, rôle « Associé investisseur » (`INVESTOR_PROJECT_ROLE`) : place au capital et apport suffisent pour publier. **Ni montant, ni rendement, ni argent reçu par Foundeel**, rappel affiché sur le profil, la fiche et dans les CGU ; à faire valider par l'avocat (règles sur le financement participatif et le conseil en investissement).
- **Exemples du lancement** (`core/data/examples.data.ts`, module `FEATURES.examples`) : 9 entreprises, 6 projets et 9 profils types fictifs, toujours marqués « Exemple », écrits dans le site et **jamais dans Supabase** (ni compte, ni paiement, ni message, ni favori possibles). Affichés sous les vraies fiches sur l'accueil, `/ma`, `/associes` et `/recherche`, catégorie par catégorie, tant qu'elle a moins de 6 vraies fiches (`EXAMPLES_UNTIL`, `showExamples()`) ; encart « Foundeel vient d'ouvrir » quand il n'y en a aucune. Projets avec un logo inventé (`EXAMPLE_LOGOS`) et un extrait de leur présentation sur la carte. Fiches `/exemples/entreprise|projet|associe/:id` (non indexées) ; une seule entreprise montre le dossier complet avec son analyse, gratuitement (`DEMO_DOSSIER_PATH`, lien repris sur les vraies annonces et dans « Comment se passe une reprise » sur `/ma`). **Jamais de fausse personne (ni nom ni photo), de fausse vente, de faux témoignage, ni de badge « En vedette » ou « Justificatifs contrôlés » sur un exemple.**
- **Cédant seul / repreneur seul** (`isSellerOnly()`, `isBuyerOnly()` dans `user.model.ts`) : le profil du cédant seul se limite au général (nom, photo et présentation facultatives, LinkedIn et site), sans titre, sans bloc société ni pourcentage ; la société vit dans l'annonce, qui fait foi. Le repreneur seul voit la progression de « Ma recherche de reprise » (type, budget, région, présentation). `profiles.ma_sector / ma_budget / ma_region` = recherche de reprise ; `ma_fields_purpose` (reprise, cession, a_confirmer) dit à quoi correspondent les valeurs (`2026-12-05b-recherche-reprise-cession.sql`, `confirm_ma_fields_purpose`, inscription d'un cédant → brouillon d'annonce ; « reprendre et céder » : deux blocs, la société à céder passe par les métadonnées `cession_*` et ouvre un brouillon, `2026-12-06-inscription-reprise-et-cession.sql`). Compte pro : le tableau de bord propose d'activer puis de compléter sa fiche d'annuaire ; la fiche `/pros/:id` n'affiche que ce que le pro a renseigné (`profiles.pro_details` : accroche de 90 caractères, domaines d'intervention, types de projets, zone, modes d'intervention cumulables `on_site` / `remote`, `2026-12-14-pro-modes-intervention.sql` ; listes fermées de `core/config/pro-details.ts`, `2026-12-10b-fiche-pro.sql`), rien n'est inventé. GitHub seulement dans le profil d'associé. Fiche d'associé (`/profil/:id`, une seule page) : « Ce que je peux apporter », compétences, « Le projet que je souhaite rejoindre » (`profiles.associate_details` : texte de 300 caractères, rôle, 4 secteurs au plus, mobilité ; listes fermées de `core/config/associate-details.ts`, `2026-12-10c-fiche-associe.sql`, renseigné sur « Mon profil d'associé », jamais sur la vitrine), contact et « En pratique » ; rien d'affiché qui n'a pas été renseigné.
- **Cycle de vie des annonces** (`2026-12-05-annonces-brouillons-corrections.sql`, `core/ma/listing-state.ts`) : brouillon privé (`draft`, ni admins ni repreneurs, n'ajoute pas l'objectif « Vendre »), envoyée (`active`, en relecture puis publiée), à corriger (`changes_requested`, motif, le cédant modifie puis renvoie), refusée (`refused`, définitif, seul un admin rétablit), retirée (`withdrawn`, par le cédant : « Retirer l'annonce » / « Remettre en ligne » dans Mes annonces, `setListingWithdrawn` ; republiée aussitôt si non modifiée depuis sa relecture), vendue. Repreneurs ayant payé : dossier et conversation conservés quel que soit le statut ; aucun nouveau paiement hors annonce publiée ; une annonce débloquée se retire mais ne se supprime pas. Carte « Mon annonce » du tableau de bord : l'annonce qui demande une action d'abord, avec sa prochaine étape.
- **Les usages personnalisent le site, ils n'ouvrent aucun droit.** Les droits viennent des actions et des achats :
  projet publié → voir/contacter les associés ; profil d'associé proposé (`associate_offered_at`, case explicite) + compétences → voir/contacter
  les projets ; 50 € payés → dossier et contact de cette entreprise (tout membre, cédant compris) ; annonce possédée → la gérer.
- `profiles.role` ne sert plus qu'à distinguer les **comptes pro** (`role = 'pro'`, type de compte à part) ; pour un membre
  il reprend son premier usage, à titre indicatif. Côté site : `usagesOf()`, `hasUsage()`, `canPublishMa()`,
  `canBuyMaDossier()` dans `user.model.ts` (plus de `RoleGuard`).
- Inscription « Vous êtes plutôt… » à choix multiples (« Je propose des services d’accompagnement », compte pro, exclusif).
- Chaque conversation est rattachée (`conversations.context` : `projet`, `annonce` + `listing_id`, `pro`) ; le quota FREE
  (5 nouveaux contacts par mois) ne compte que les contacts « projet » ouverts par le porteur.
- Sur le site, le mot **« talent » n'est jamais affiché** : on parle d'**« associé »**. La valeur technique `talent` reste dans le code.

## 💰 Modèle tarifaire

### Abonnements (trouver un associé) — grille d'octobre 2026

Principe : **seule la page tarifs fait foi**, et elle n'annonce que ce qui existe (badge « Bientôt » sinon).
FREE généreux pour attirer du monde, PRO centré sur une promesse (« Trouvez votre associé plus vite »),
PREMIUM = accompagnement humain. Les associés n'ont pas besoin de payer.

| Fonctionnalité | FREE (« Découverte ») | PRO (« Projet PRO », 29 €/mois à tester, sans engagement) | PREMIUM (« Accompagnement », sur devis) |
|---|---|---|---|
| Profil, recherche, profils visibles | Illimités | Illimités | Illimités |
| Nouveaux contacts / mois | Associés : illimités · Porteurs de projet : 5 | Illimités | Illimités |
| Réponses dans les conversations | Illimitées | Illimitées | Illimitées |
| Score de compatibilité (%) | ✅ | ✅ | ✅ |
| Matching intelligent (raisons détaillées du score) | ❌ | ✅ | ✅ |
| Assistant IA personnel (`/coaching-ia`) | ❌ | ✅ | ✅ |
| Recherche avancée (mots-clés, compétences, score minimum) | ❌ | ✅ | ✅ |
| Projet mis en avant dans les résultats (porteur de projet) | ❌ | ✅ | ✅ |
| Présentations qualifiées d'associés | ❌ | ❌ | ✅ |
| Mise en relation investisseurs et experts juridiques partenaires | ❌ | ❌ | ✅ |
| Interlocuteur dédié | ❌ | ❌ | ✅ |

- Quotas vérifiés par Supabase (`free_quota_limits`, `2026-11-05-associes-offres.sql`) : 5 nouveaux contacts par mois pour les porteurs de projet en FREE (`FREE_CONTACTS_PER_MONTH` dans `offers.ts`), aucune limite de messages
- Page `/tarifs` à deux onglets (« Reprendre ou céder une entreprise » / « Trouver un associé / créer une équipe », fragment `#associes`) : un seul compte, les onglets ne font que présenter les offres. Offres pros en bas de page (« Vous êtes un professionnel ? »), masquées au lancement
- Raisons du score : `canSeeMatchReasons()` dans `user.model.ts` (PRO et PREMIUM)
- Recherche avancée : `canUseAdvancedSearch()` ; projets mis en avant : `isFeaturedProjectPlan()` (plan du porteur), triés en tête de `/recherche` avec le badge « En vedette » (comme les annonces ; « Mise en avant » désigne seulement les offres)
- Le générateur de pitch a été retiré (hors promesse de mise en relation)

### Reprise et cession (indépendant de l'abonnement, ouvert à tout membre)
- **Cédant** : publication **gratuite** de son annonce anonymisée (offre de lancement). Offres payantes facultatives (`sellerPaidOffers`) : mise en avant 14 € / 7 jours ou 49 € / 30 jours, dossier vérifié 79 € (demandé depuis Mes annonces avec un lien vers les justificatifs ; après un refus, une nouvelle demande gratuite par paiement, pas de remboursement : `2026-12-15c-verification-nouvel-essai.sql`, CGU et FAQ)
- **Repreneur** : **50 € par entreprise** (produit `INTRO`, `2026-11-05b-mise-en-relation.sql` puis `2026-11-05e-mise-en-relation-directe.sql`) : engagement de confidentialité accepté (preuve conservée, message facultatif) → paiement → dossier complet, coordonnées choisies par le cédant et messagerie ouverts aussitôt (`contact_unlocked_at`), **sans accord du cédant pour un dossier standard** ; le cédant est prévenu à chaque ouverture et voit la liste dans « Mes annonces ». **Dossier renforcé** (choisi par le cédant à l'étape « Confidentialité », `ma_listings.confidentiality_mode` `standard` / `reinforced`) : demande d'accès gratuite avant le paiement (`ma_listing_inquiries`, `request_listing_inquiry` / `decide_listing_inquiry` : nom, ville, présentation, budget, projet, accord de partage), relance du cédant à 24 h, expiration à 72 h, accord caduc si l'annonce est relue de nouveau. **Disponibilité** : le cédant confirme tous les 30 jours (`confirm_listing_availability`, rappel à 27 jours), sinon annonce suspendue (retirée, `availability_suspended_at`) jusqu'à confirmation. **Crédit de 50 €** : cédant sans réponse au premier message sous 7 jours → vérification par un admin (`/admin/credits`, `decide_credit_review`) → crédit utilisable sur une autre entreprise (`unlock_listing_with_credit`), ni remboursable ni accordé si les échanges se sont poursuivis ailleurs. Délais traités par `process_ma_deadlines()` (pg_cron `gofounders-delais`, toutes les 15 min) ; migration `2026-12-20-dossiers-renforces-delais-credit.sql`, constantes `core/ma/confidentiality.ts`, tests `supabase/tests/dossiers-renforces.sh`. L'ancien accès 149 €/12 mois (`ma_access_expires_at`) n'est plus vendu ; un accès encore en cours débloque les demandes acceptées jusqu'à son échéance. Accès Plus masqué
- **IA de la reprise** (`backend/app/ma_ai.py`, `2026-12-22-ia-analyse-partagee.sql`, tests `supabase/tests/ia-analyse-partagee.sh`) : cédant → « Préparer / Améliorer mon annonce avec l'IA » (gratuit, `LISTING_AI_LIMIT` = 5 générations par annonce, préparation comprise, comptées par Supabase et rendues si l'IA échoue ; nouvelle annonce enregistrée en brouillon au premier clic ; propositions à « Utiliser », rien n'est remplacé d'office). Repreneur → « Analyse assistée par IA », incluse dans les 50 € : chiffres calculés par le programme (`compute_metrics`, mêmes règles que `listing-metrics.ts`), commentés par l'IA ; une seule analyse par annonce (`ma_listing_analyses`, sans accès direct), montrée à chaque repreneur ayant débloqué le dossier, refaite seulement si le dossier change ; indicative, distincte du badge « Dossier vérifié ». Plafonds quotidiens pour tout le site (`consume_ai_budget`, `AI_DAILY_ANALYSES` / `AI_DAILY_LISTING_CALLS`) ; jamais l'identité ni les coordonnées du cédant envoyées au modèle. Protections contre les consignes glissées dans un dossier (`2026-12-22b-ia-protections.sql`) : dossier encadré de repères `<<<` / `>>>` neutralisés dans le texte du cédant ; dossier qui ressemble à une consigne (`INJECTION_PATTERNS` de `ma_ai.py`, liste identique dans `core/ma/ai-safety.ts`) → pas d'analyse, annonce signalée aux admins (`ma_listing_ai_flags`) ; réponse avec adresse web, e-mail, téléphone ou conseil d'achat → refusée, non enregistrée, signalée ; le repreneur voit un message neutre. `/admin/annonces` : alerte sur le passage suspect, analyse générée ou bloquée, bouton « Effacer l'analyse » (`clear_listing_analysis`). Mode démo : réponses d'exemple (`ai.service.ts`)
- Sans paiement : annonces **anonymisées** uniquement, pour tout le monde (visiteurs compris)
- Prix : `OFFER_PRICES` dans `core/config/offers.ts`, source unique des montants affichés ; texte de la mise en relation : `INTRO_SUMMARY`
- Helpers : `canPublishMa()`, `canBuyMaDossier()`, `canAccessMaDetails()` dans `user.model.ts` ; accès valide = `has_active_ma_access()` côté Supabase

---

## 🗺️ Routes de l'application

Toutes les pages passent par `RootLayoutComponent` (`app.routes.ts`). Pages publiques avec la barre du haut ; pages
membres dans l'espace membre (`MemberShellComponent`, liste dans `core/config/member-area.ts`).

```
Publiques
/                          Accueil
/tarifs                    Tarifs à deux onglets (reprise-cession / associés, fragment #associes ; offres pros #pros)
/ma                        Annonces de reprise (anonymisées)
/exemples/entreprise|projet|associe/:id   Fiches fictives du lancement, signalées « Exemple »
/ma/annonce/:id            Fiche d'une annonce (dossier complet et contact après paiement de 50 €)
/estimation                Estimation indicative de la valeur d'une entreprise (calcul par règles)
/associes                  Vitrine « Trouver un associé » (profils anonymisés, avec accord) — module associates
/pros                      Annuaire des professionnels — module pros
                           (vide : encart « Foundeel vient d'ouvrir » et offre pro, jamais de faux professionnels, même « Exemple »)
/faq  /contact             Questions fréquentes ; formulaire de contact (visiteurs compris)
/conditions-generales  /confidentialite  /mentions-legales
/inscription  /connexion  /reinitialiser-mot-de-passe
/confirmer-email           Code reçu par e-mail après l'inscription (?email=, ?connexion=1 depuis la connexion)
**                         Page 404

Membres (authGuard)
/dashboard                 Tableau de bord (carte « prochaine étape », carte « Mon annonce », etc.)
/recherche                 Recherche d'associés et de projets — module associates
/profil/modifier           Mon profil (onglet général)
/profil/associe            Mon profil d'associé — module associates
/mon-projet                Mon projet — module associates
/profil/:id                Profil d'un membre
/pros/:id                  Fiche d'un pro de l'annuaire (visiteur : connexion puis retour ici ; /profil/:id d'un pro y redirige ;
                           accroche, domaines, projets, zone en listes fermées : core/config/pro-details.ts, 2026-12-10b-fiche-pro.sql)
/messages  /messages/:id   Messagerie (?conversation=… ouvre une conversation ; &annonce=<id> depuis un dossier débloqué :
                           brouillon présenté avec l'entreprise, la fiche du cédant n'étant lisible qu'après le 1er message)
/favoris                   Mes favoris (entreprises, projets, associés) ; /ma/favoris redirige ici
/mes-entreprises           Redirige vers /ma/mes-annonces (objectif cession) ou /ma/dossiers
/ma/dossiers               Dossiers débloqués (onglets de « Mes entreprises » selon objectifs et contenus : un seul → titre de la page, pas d'onglets)
/ma/mes-annonces           Mes annonces : états, retirer / remettre en ligne, dossiers ouverts par les repreneurs
/ma/deposer                Déposer ou modifier une annonce (?modifier=id ; brouillon puis envoi en relecture)
/ma/statistiques           Statistiques du cédant (vues, dossiers ouverts, contacts)
/ma/vendue/:id             « J'ai vendu » : déclaration de la vente seule (`markListingSold`, annonce en ligne ou retirée) puis
                           témoignage facultatif (`submit_success_story`, qui déclare aussi la vente)
/coaching-ia               Assistant IA — module assistant, planGuard PRO
/abonnement                Offre et facturation (portail Stripe)
/parametres                Paramètres : Compte, Notifications, Mes objectifs, Supprimer mon compte
/paiement/merci            Retour de Stripe Checkout (attend la confirmation du webhook)

Admins (authGuard ; droits vérifiés par Supabase, is_admin)
/admin/annonces  /admin/profils  /admin/verifications  /admin/credits  /admin/temoignages  /admin/messages   (onglets communs : admin-tabs)
```

**Guards** (`core/guards/`) : `authGuard` (redirige vers `/connexion`), `planGuard` (`data.requiredPlan`),
`featureGuard(nom)` (module masqué → retour à l'accueil). Il n'y a plus de garde par rôle : un compte cumule les usages
et les droits sont vérifiés par Supabase. `QueryParamReuseStrategy` recrée une page quand l'identifiant du chemin
(`:id`) change (une autre annonce, un autre profil = une page neuve) ou quand un paramètre listé dans
`data.recreateOnQueryParams` change. Défilement : chaque nouvelle page s'ouvre en haut, retour/avancer rendent la
position, les ancres et les changements de seuls paramètres sur la même page ne bougent pas (`core/routing/scroll-to-top.ts`).

---

## 🧩 Fonctionnalités par page

### `/inscription` — Inscription (3 étapes)
- **Étape 1** : « Vous êtes plutôt… », choix multiples (usages `reprise`, `cession`, `projet`, `associe`, modifiables
  ensuite dans Paramètres > Mes objectifs) ; « Je propose des services d’accompagnement » = compte pro, exclusif
- **Étape 2** : nom, email, mot de passe, localisation
  - Mot de passe : 8 caractères minimum, une minuscule, une majuscule, un chiffre et un symbole, mots de passe courants
    refusés (`core/validators/password-policy.validator.ts`, critères affichés par `PasswordCriteriaComponent`).
    Règle à garder identique dans Supabase : Authentication > Sign In / Providers > Email
  - Confirmation du mot de passe (`passwordsMatchValidator`) : pas de passage à l'étape 3 tant que les deux saisies
    diffèrent. Sur ordinateur : email sur toute la largeur, mot de passe et confirmation côte à côte, critères dessous
- **Étape 3** : détails selon les usages choisis. Reprise : « Votre recherche de reprise » (type, budget, région).
  Cession : un brouillon d'annonce est créé. Reprise + cession : deux blocs, la société à céder (facultative) part
  dans les métadonnées `cession_sector / cession_budget / cession_region` et ouvre un brouillon
  (`2026-12-06-inscription-reprise-et-cession.sql`)
- Choix rapides obligatoires (listes fermées, `2026-12-10d-inscription-fiches.sql`) : associé → rôle souhaité (associé investisseur : implication) et mobilité ;
  pro → au moins un domaine d'intervention et « Sur place », « À distance » ou les deux. Ils restent obligatoires dans
  Mon profil d'associé / Mon profil (pro). Le reste de la fiche se complète ensuite, guidé par la carte « Complétez votre
  fiche » du tableau de bord
- Barre de progression en haut ; pas de `<form>` natif
- Après la création du compte : `/confirmer-email`, code reçu par e-mail (`confirmEmail` → `verifyOtp`, type `email` ; 6 à 10 chiffres
  acceptés ; renvoi possible après 60 s, `resendConfirmationCode`), puis session ouverte et tableau de bord. Se connecter avec un
  email non confirmé ramène à cette page. Le code n'arrive que si « Confirm email » est activé dans Supabase et si le modèle
  « Confirm signup » contient `{{ .Token }}` (`supabase/modeles-emails-compte/`). Mode démo : n'importe quels 6 chiffres
- Champs obligatoires marqués d'un astérisque rouge (« * Champ obligatoire »), à l'inscription comme dans Mon profil,
  Mon profil d'associé et Mon projet ; ceux qui ne le sont que pour apparaître ou publier le disent entre parenthèses

### `/dashboard` — Tableau de bord
- Carte « prochaine étape » selon les usages (« Ne plus me proposer cette étape » : masquage dans le navigateur)
- Carte « Mon annonce » : l'annonce qui demande une action d'abord, avec sa prochaine étape
- « Complétez votre fiche » : associé proposé (photo, présentation, projet souhaité, secteurs et mobilité) et pro
  inscrit dans l'annuaire (présentation, photo, domaines, accroche et projets), tant qu'un bloc manque
- Compte pro : « Apparaissez dans l'annuaire » (`/tarifs#pros`), puis « Complétez votre fiche » ; chiffres : messages
  non lus, état de la fiche (« Visible » / « À activer »), consultations sur 30 jours (`getProStats`) ; ni favoris, ni
  dossiers, ni suggestions
- Repreneur seul : progression de « Ma recherche de reprise »

### `/recherche` — Associés et projets
- Onglet ouvert d'abord : « Projets qui recrutent » pour un associé, « Associés disponibles » pour un porteur qui a un
  projet ; avec les deux (ou aucun), « Rejoindre un projet » seul ouvre les projets, sinon les associés
- Cartes d'associés compactes (comme la vitrine) : photo carrée ou initiales, intitulé, « Prénom N. · lieu », deux
  compétences, disponibilité, compatibilité %, favori et flèche
- Barre de recherche et filtres fixés sous la barre du haut au défilement (`StickyBarDirective`, `.sticky-bar`), comme
  sur `/ma` et `/associes` ; le panneau « Filtres » flotte sous la barre, apparaît et disparaît en fondu, et se ferme après un
  vrai défilement (environ 80 px de molette, 40 px de doigt), au clic ailleurs et avec Échap (sortie `dismiss`) ; « Réinitialiser » efface filtres et recherche ; `html, body` en `overflow-x: clip` (pas `hidden`, qui casse `position: sticky`)
- Profils illimités pour tous ; en FREE, le score s'affiche sans ses raisons (lien vers PRO) ; recherche avancée en PRO ; score nul (membre sans projet ni profil d'associé) jamais affiché, ni sur les cartes ni sur la fiche
- Mise en page calquée sur `/ma` : titre de l'onglet, onglets Associés / Projets, filtres en pastilles appliqués
  aussitôt, propres à chaque onglet (remis à zéro au changement d'onglet) : Projets → secteur, localisation, « Rôle
  recherché », et sous « Filtres » stade, démarrage immédiat, apport, recherche avancée ; Associés → domaine, localisation,
  disponibilité, « Prêt à investir », et sous « Filtres » la recherche avancée
- Projets : « À la une » (projets en vedette, plan du porteur ; carrousel comme `/ma`, masqué s'il n'y en a pas), puis
  « Les autres projets » en grille. Cartes comme celles des annonces : pictogramme du secteur (`SectorIconComponent`),
  nom, « secteur · stade », accroche, favori en haut ; en pied le premier rôle recherché « +n », la compatibilité et la flèche ; « En vedette » pour le badge, « Mise en avant »
  désigne seulement les offres
- Sur `/associes` (visiteurs compris), mêmes cartes de projet que `/recherche` : logo ou pictogramme, nom, « secteur · stade »,
  accroche, en pied le premier rôle recherché « +n » ; « À la une » pour les projets en vedette (carrousel, `featured` de
  `list_public_marketplace`), puis « Les autres projets » ; ni compatibilité ni favori
- `/associes` (vitrine) : titre de l'onglet « Associés disponibles » ou « Projets qui recrutent » (comme `/recherche`), onglets Associés / Projets, barre de recherche et
  filtres en pastilles (domaine, disponibilité ; secteur, stade, domaine recherché, « Ouvert au capital ») ;
  cartes d'associés (`ShowcaseTalentComponent`) : photo carrée ou pictogramme, intitulé, « Prénom N. », 2 compétences, disponibilité,
  favori et flèche

- **Domaines de compétences** (`core/config/skill-domains.ts`) : filtre gratuit « Domaine », liste fixe de 17 domaines (informatique,
  commercial, marketing, communication, finance, RH, juridique, bâtiment, restauration…) et « Autres métiers ». Rien n'est enregistré : le domaine est déduit des
  compétences, de l'intitulé et du rôle (mots reconnus, plusieurs domaines possibles). Le même fichier fournit les compétences
  proposées à la saisie (inscription, profil d'associé, rôles et équipe du projet ; `suggestSkills` de `app-tag-input`), la saisie
  restant libre. Les compétences précises restent un filtre de la recherche avancée (PRO)

### `/profil/:id` — Fiche d'un membre
- Fiche projet (`projects.project_details`, `core/config/project-details.ts`, `2026-12-16-fiche-projet.sql`) : en-tête
  (pictogramme du secteur, nom, accroche, « secteur · stade · lieu ») ; à gauche « Le projet », « Où nous en sommes » (ce
  qui existe, premiers résultats, prochaine étape ; frise du stade à défaut), « L'équipe » (« Le porteur du projet » s'il
  est seul : équipe facultative), « Pour aller plus loin » (partie confidentielle : la fiche renvoie à la conversation, où l'associé clique « Demander les détails confidentiels », engagement compris s'il est exigé, et où le porteur accepte, refuse ou « Ouvre la partie confidentielle » ; lecture sur la fiche une fois l'accès accordé) ; à droite un seul
  rôle → carte « Associé recherché » et « Échanger sur le projet », plusieurs → « Les associés recherchés · n rôles
  ouverts » en accordéon et « Échanger sur ce rôle ». Un à trois rôles, chacun : compétences (5), responsabilités,
  engagement, démarrage, rémunération, place au capital, apport (sans montant). Publier exige présentation, stade et
  des rôles complets (compétence, temps, rémunération, capital ; « À discuter » accepté) ; `looking_for`,
  `skills_needed` et `open_to_equity` suivent les rôles. Stades : Idée, Prototype, Produit lancé, Activité en croissance. Logo facultatif (`projects.logo_url`, bucket `project-logos`, `2026-12-16b-logo-projet.sql`) : remplace le pictogramme du secteur sur les cartes, la fiche et la vitrine (si le projet y est) ; nom provisoire accepté
- Fiche associé ou fiche projet ; cédant, repreneur ou pro hors annuaire : fiche simple (photo, nom, intitulé renseigné,
  localisation, présentation, « Écrire un message »), lisible seulement de ses interlocuteurs ; compatibilité avec ses raisons (PRO) ; « Envoyer un message » et favori
- Partie confidentielle du projet sur autorisation du porteur (NDA si exigé)

### `/profil/<mon id>` — Mon profil (lien « Mon profil »)
- Titre « Mon profil », en-tête compact (photo ronde, nom, intitulé sauf repreneur ou cédant seul, « lieu · rôles »,
  « Modifier mon profil »), puis des cartes côte à côte sans onglets : À propos (présentation, liens LinkedIn/site),
  Ma recherche de reprise (secteur, budget, zone ; crayon pour modifier), Ma cession (annonces et leur état), puis
  l'aperçu de la fiche d'associé. Carte vide = invitation (« Ces invitations sont visibles uniquement par vous »)

### `/messages` — Messagerie
- Liste des conversations et zone de conversation (une seule vue à la fois sur mobile)
- Indicateur de lecture et horodatage ; conversations rattachées à un contexte (projet, annonce, pro)
- FREE (porteur de projet) : compteur des 5 nouveaux contacts du mois ; réponses illimitées

### `/ma` et `/ma/annonce/:id` — Annonces
- Barre de recherche arrondie (mots-clés), puis filtres en pastilles : « Filtres (n) » (type, CA, marge, tri, dossiers
  vérifiés), secteur, région et budget ; pastille active au contour bleu encre ; « À la une » : annonces en vedette en carrousel (2 sur ordinateur avec flèches, 1 sur mobile avec
  « Suivant ») ; puis « Les autres entreprises » en grille. Cartes anonymisées centrées sur les chiffres :
  photo de l'annonce (`ListingCoverComponent` : `ma_listings.cover_photo_url`, photo publique facultative du cédant, sinon photo
  d'illustration du secteur de `src/assets/images/v3/secteurs/`, 6 familles de 3, choix stable par annonce, `core/ma/listing-cover.ts`,
  « Photo illustrative » ; `2026-12-20b-photo-annonce.sql`), titre, secteur · région, « CA <année> », prix et l'indicateur
  du type d'activité le plus parlant (bail, couverts, MRR…)
- Fiche : chiffres publics et graphiques calculés à partir des chiffres déclarés ; « Disponibilité confirmée par le cédant le … » (`availability_confirmed_at`, lisible de tous, masquée au-delà de 31 jours) ; « Mon suivi privé » pour une entreprise enregistrée ou débloquée (étape À étudier → Conclu, notes, date de relance ; `listing_notes`, visible de son auteur seulement, `ListingNotesService`, `2026-12-21-suivi-prive-disponibilite.sql`) ; dossier vérifié rendu explicite
  (« Justificatifs contrôlés par Foundeel le <date> » et les points cochés par l'admin, `ma_listings.verified_checks`,
  liste fermée `VERIFIED_CHECKS`, `2026-12-15d-verification-explicite.sql`) ; dossier complet, coordonnées
  choisies par le cédant et messagerie après engagement de confidentialité et paiement de 50 €
- « Analyse assistée par IA » après déblocage (synthèse, chiffre d'affaires, rentabilité, vigilance, clients, questions, manques)
- Appel à déposer une annonce (gratuit)

### `/ma/deposer` — Déposer une annonce
- Assistant en étapes : infos générales → chiffres → ce qui est vendu → prix → confidentialité → aperçu
- Type d'activité (liste fermée, deviné à partir du secteur tant que le cédant ne le choisit pas) : il fixe les
  indicateurs proposés à l'étape 3 (bail, surface, loyer, licence, couverts, carnet de commandes, part du 1er client,
  MRR, désabonnement…), tous facultatifs et publics, repris sur la fiche (« L'activité en bref ») et, pour le premier
  renseigné, sur les cartes (`core/ma/activity-kinds.ts`, `ma_listings.activity_kind / sector_metrics`,
  `2026-12-15e-indicateurs-secteur.sql`) ; visiteurs du site seulement pour l'e-commerce, le SaaS et « Autre »
- Photo de l'annonce facultative à l'étape 1 (publique, réencodée sans métadonnées, bucket public `listing-covers`, une par
  annonce, anciennes effacées ; ajout, changement ou retrait = nouvelle relecture ; conseils : ni façade, ni enseigne, ni logo,
  ni visage) ; sans photo, photo d'illustration du secteur
- « Préparer / Améliorer mon annonce avec l'IA » à l'étape 1 (5 générations par annonce)
- Enregistrée en brouillon, puis envoyée en relecture ; aucune étape de paiement

### `/coaching-ia` — Assistant IA (PRO, module masqué au lancement)
- Panneau contextuel (profil, correspondances, activité, questions suggérées) et conversation
- FREE : écran d'invitation à passer en PRO

---

## 🎨 Design System

Référence complète : **`docs/DESIGN.md`** (couleurs, typographie, rayons, règles). En résumé :
- Maquette V3 (décembre 2026, branche `astra-design`, détail dans `docs/DESIGN.md`) : police **Inter**, titres serrés,
  italique vert d'eau `.title-accent` ; couleurs en variables CSS reprises par Tailwind (`primary`, `accent`…) : bleu nuit
  `#0D1B2D`, bleu `#2450E8` (boutons, liens et prix), fond `#F3F5FC` ; photos d'ambiance `src/assets/images/v3/` ; entreprises
  avec la photo du cédant ou, à défaut, une photo d'illustration du secteur (V8, générée par IA, marquée « Photo illustrative »),
  associés avec leur photo, projets avec leur logo
- Sections alternées blanc / bleu très pâle, cartes blanches arrondies avec ombre douce et filet
- Espace membre : bandeau bleu à gauche (`MemberShellComponent`, entrées dans `core/config/member-nav.ts`)
- En adaptant une maquette, garder les couleurs, polices et icônes du site
- Listes déroulantes : `<select>` natif partout (formulaires inchangés) ; sur ordinateur, la liste ouverte est la nôtre
  (`core/ui/dropdown-enhancer.ts`, styles `.gf-dropdown` : recherche au-delà de 10 choix, groupes, clavier, ARIA) ;
  sur mobile, le sélecteur natif du téléphone. `data-native` sur un `<select>` pour garder la liste du navigateur
- Pas de point final sur les titres et textes courts
- Taille du texte : -12,5 % sur tout le site, accueil compris, par `--text-scale` (0,875), et les titres (`text-xl` et
  plus) encore -12 % par `--title-scale` (0,88) ; sur téléphone (moins de 640 px) 0,95 et 0,95 (`styles.scss`, tailles de `tailwind.config.js`) ; taille écrite à la
  main : `text-[length:calc(0.95rem*var(--text-scale,1))]`, titre : `…*var(--text-scale,1)*var(--title-scale,1))]`

Composants partagés (`src/app/shared/components/`) : `navbar`, `footer`, `root-layout`, `member-shell`, `user-menu`,
`notification-menu`, `avatar`, `listing-card` (carte d'annonce commune à `/ma` et à l'accueil, connecté ou non), `listing-visual`, `showcase-talent`, `sector-icon`, `compatibility-badge`, `verified-badge`, `favorite-button`, `contact-gate-modal`,
`quota-limit-modal`, `password-criteria`, `bottom-sheet`, `tag-input`, `success-stories`, `profile-verification-card`…

---

## 🏗️ Architecture Angular

```
src/app/
├── core/
│   ├── config/        features.ts, offers.ts (prix), member-area.ts, member-nav.ts
│   ├── guards/        auth.guard.ts, plan.guard.ts, feature.guard.ts
│   ├── services/      auth, ma, messaging, matching, project, favorites, payment, stats, moderation…
│   ├── models/        user.model.ts (usages, droits), supabase-database.model.ts (PROFILE_COLUMNS, PROJECT_COLUMNS)
│   ├── ma/            listing-state.ts (cycle de vie), listing-options.ts (listes fermées)
│   ├── matching/      compatibility.ts (score par règles)
│   ├── legal/         nda.ts
│   ├── routing/       query-param-reuse.strategy.ts, scroll-to-top.ts
│   ├── validators/    password-policy.validator.ts
│   ├── valuation/     estimation
│   └── data/          données de démonstration (mode démo)
├── shared/components/
├── features/          une page ou un groupe de pages par dossier (landing, inscription, auth, dashboard, recherche,
│                      profil, messages, favoris, ma, tarifs, abonnement, parametres, admin, associes, pros, faq…)
├── app.routes.ts  app.config.ts  app.component.ts
supabase/              migrations datées (à exécuter dans l'ordre), tests/, seed/, verifier-migrations.sql
supabase/modeles-emails-compte/  modèles des e-mails de compte, à coller dans Supabase (README.md : réglages et adresses)
supabase/functions/    envoyer-emails : modèles des e-mails et envoi par Resend (README.md : déploiement, secrets)
backend/               FastAPI : assistant IA, outils IA M&A, paiements Stripe, webhook ; déployé sur Cloudflare Containers
                       (Dockerfile, worker/index.ts, wrangler.jsonc : README.md, « Déploiement »)
```

### Principes Angular à respecter
- **Angular 17** avec Standalone Components (pas de NgModules)
- **Signals** pour l'état local
- **Control Flow** (`@if`, `@for`, `@switch`), pas de `*ngIf` / `*ngFor`
- **Lazy loading** sur toutes les routes
- **OnPush** sur tous les composants
- **inject()** plutôt que l'injection par constructeur
- Pas de `any` : tout est typé
- Classe contenant `:` (ex. `md:grid-cols-3`) : `[ngClass]`, pas `[class.md:grid-cols-3]`

---

## 🔥 Stack technique

| Technologie | Usage |
|---|---|
| **Angular 17** + **Tailwind CSS** | Site |
| **Supabase Auth** | Authentification (email et mot de passe) |
| **Supabase Postgres** | Base de données, règles d'accès (RLS) et fonctions SQL (`supabase/`) |
| **Supabase Storage** | Photos de profil (bucket `avatars`), logos de projet (bucket `project-logos`), photos d'annonce (bucket `listing-covers`) |
| **Python / FastAPI** (`backend/`) | Assistant IA, outils IA M&A, sessions Stripe, webhook |
| **Stripe** | Abonnement PRO, offres pros, mise en relation 50 €, offres cédant |
| **Resend** | E-mails métier : file `email_outbox`, vidée chaque minute par la fonction Supabase `envoyer-emails` (pg_cron `gofounders-emails` + pg_net, `2026-12-29-emails-supabase.sql`) ; tout nouveau modèle va dans `supabase/functions/envoyer-emails/templates.ts`. Réglage du membre « Recevoir les notifications par e-mail » (Paramètres > Notifications, `profiles.email_notifications`, activé par défaut) : désactivé, `enqueue_email` ne met plus rien en file, tous modèles confondus (`2026-12-31c-notifications-email.sql`) ; code d'inscription et mot de passe (Supabase Auth) toujours envoyés. Adresses `.test` jamais servies. Fonction modifiée → `node supabase/outils/generer-fonction-emails.mjs`, puis recoller `supabase/production/envoyer-emails-a-coller.ts` dans Supabase ; mise en route : `supabase/production/activer-emails.sql` |
| **OpenAI** (ou **Claude** en option) | Assistant IA, fournisseur choisi selon la clé présente dans `.env` |

---

## 🗄️ Données (Supabase)

Types et listes de colonnes : `src/app/core/models/supabase-database.model.ts`. Tables principales :
- `profiles` : identité, usages, `role` (`pro` pour les comptes pros, sinon premier usage à titre indicatif), `plan`,
  profil d'associé (`associate_offered_at`, `associate_started_at`, `investment_readiness`…), recherche de reprise
  (`ma_sector / ma_budget / ma_region`, `ma_fields_purpose`), `is_visible`, `public_listing`, `verified_at`.
  L'email n'y est pas lisible
- `projects` : projet du porteur (`project_details` : accroche, avancement, équipe, rôles recherchés, `is_active`, `public_listing`, `nda_required`, `confidential_details` illisible directement)
- `ma_listings` : annonces ; `status` = type `ma_listing_status` (`draft`, `active`, `changes_requested`, `refused`,
  `withdrawn`, `sold`) ; `reviewed_at` ; colonnes confidentielles servies seulement par `get_ma_listing_detail`
- `conversations` / `messages` : messagerie (`context` : `projet`, `annonce` + `listing_id`, `pro`)
- `listing_favorites`, `member_favorites`, `usage_counters`, `project_access_requests`, `email_outbox`,
  `contact_messages`… : sans accès direct pour la plupart, passer par les fonctions SQL

**Listes fermées** (`2026-12-17b-listes-fermees.sql`) : secteur (`core/config/sectors.ts`, 19 secteurs), localisation
des profils et projets = département « Nom (code) », « France entière » ou « À distance », région des annonces et de la
recherche de reprise, tranches de budget ou de CA (`core/config/places.ts`). Listes déroulantes (`ClosedSelectComponent`) ;
une ancienne saisie libre reste affichée (« Ancienne saisie : … ») et n'est refusée par Supabase (`VALEUR_HORS_LISTE`)
que si elle change. Toute modification d'une liste : modifier le `.ts`, puis `node supabase/outils/generer-listes-fermees.mjs`
(modèle `supabase/outils/listes-fermees.modele.sql`), puis réexécuter le fichier régénéré (rejouable). Score : même département (20), même
région (15), à distance (14).

**Migrations** : un fichier daté par changement, à exécuter dans l'ordre dans Supabase ; `supabase/verifier-migrations.sql`
dit lesquelles sont passées. `ALTER TYPE … ADD VALUE` dans un fichier à part (ex. `2026-12-05-0-statuts-annonces.sql`),
exécuté seul avant celui qui utilise les nouvelles valeurs. Tests : `supabase/tests/*.sh` sur une base locale
(`socle-local.sql`, puis toutes les migrations, puis `seed/`).

---

## 🤖 Intégration IA (Assistant contextuel)

Angular (`AiService`) → `POST /api/coaching-ia/messages` avec le jeton Supabase → FastAPI vérifie la session et le
plan PRO/PREMIUM, charge le contexte (profil, correspondances, statistiques), appelle OpenAI (clé `openAIkey`) ou Claude.
Prompt : `backend/app/prompt.py`. Outils IA M&A (`backend/app/ma_ai.py`) : préparation et amélioration d'annonce
(`/api/ma/annonces/{id}/brouillon`, `/ameliorer`) et analyse de dossier partagée (`/api/ma/annonces/{id}/analyse`). Voir `backend/README.md`.
Clé d'IA : `openAIkey` (ou `ANTHROPIC_API_KEY`) dans les variables d'environnement du back Python, jamais dans le site.
Adresse du back : `https://api.foundeel.com` (`backend/wrangler.jsonc`, valeurs publiques dans `vars`, clés en secrets Cloudflare).
Sans clé d'IA, le back démarre et seules les routes d'IA répondent 503.

### Règles pour l'IA
- Toujours contextualiser avec les données réelles de l'utilisateur
- Proposer des actions concrètes liées à la plateforme (compléter son profil, voir une correspondance…)
- Ne jamais générer de pitch deck ou de business plan générique
- Répondre en français

---

## 💳 Stripe — Flux de paiement

Implémenté dans `backend/app/payments.py` (migration `2026-10-24-paiements-stripe.sql`). Le site en ligne
paie avec Stripe (`paymentMode: 'stripe'`, défaut de `scripts/write-environment.mjs` ; variable de build
`PAYMENT_MODE=simulation` pour revenir aux achats simulés) ; en local, `'simulation'` reste le défaut. En `'stripe'` :
1. `PaymentService` appelle `POST /api/paiements/session` (produit, et annonce pour les produits liés à une annonce)
2. Redirection vers Stripe Checkout, retour sur `/paiement/merci`
3. Seul le webhook signé (`POST /api/stripe/webhook`) accorde les droits (`apply_purchase`, idempotent)
4. Gestion de l'abonnement : portail client (`POST /api/paiements/portail`) depuis `/abonnement`

**TVA** : Oasis Web Agency est redevable de la TVA (régime réel). Tous les prix sont **TTC**, TVA de 20 % comprise
(`PRICES_TAX_NOTE` dans `offers.ts`, `VAT_PERCENTAGE` et `vat_rate_id()` dans `payments.py`) ; elle figure sur chaque
facture, nom et adresse du client demandés au paiement ; sans taux de TVA dans Stripe, aucun paiement n'est ouvert.

Produits (`OFFER_PRICES`) : `PRO` 29 €/mois, `PREMIUM` sur devis, `INTRO` 50 € par entreprise, `FEATURE_7D` 14 €,
`FEATURE_30D` 49 €, `VERIFICATION` 79 €, `PRO_DIRECTORY` 19 €/mois et `PRO_ACCOUNT` 199 €/mois (1 mois d'essai gratuit).
`MA_ACCESS` (149 €/an) et `MA_PLUS` (390 €/an) ne sont plus vendus ; les accès déjà payés restent valables jusqu'à échéance.
**À la mise en ligne : exécuter `supabase/production/supprimer-paiements-simules.sql`.** Avant les vrais paiements :
`supabase/production/supprimer-demo.sql` (comptes `@gofounders.test`, annonces, projets, faux témoignages et achats de test ; aperçu avec `voir-demo.sql`), puis
`supabase/production/projets-essai-en-brouillon.sql` (anciens projets d'essai des vrais comptes, sans accroche : remis en brouillon, rien n'est supprimé).

---

## 🔒 Règles de sécurité importantes

- Les détails des annonces (`confidential_description`, `contact_info`, `sale_reason`, `owner_id`…) ne sont **jamais**
  lisibles directement : seules les colonnes anonymisées sont accordées en `select`, le dossier passe par
  `get_ma_listing_detail` (repreneur ayant payé, propriétaire ou admin)
- `plan`, `ma_access`, `role` et `is_admin` ne sont modifiables que côté serveur (trigger `enforce_profile_entitlements`)
- **Les usages n'ouvrent aucun droit** : voir « Compte multi-usages ». Visibilité et contact entre membres :
  `2026-11-17-visibilite-contact.sql` (remplace l'ancienne séparation stricte par rôle)
- Profil masqué (`is_visible = false`) : absent de la recherche, visible seulement par soi, ses interlocuteurs et les
  admins. Suppression du compte : photos du bucket `avatars` effacées par l'appli, puis `delete_my_account()` (RGPD).
  Une seule photo conservée par utilisateur
- **L'email n'est pas lisible dans `profiles`** : jamais de `select('*')`, utiliser `PROFILE_COLUMNS`
- **Partie confidentielle des projets** (`2026-10-19-projets-confidentiels-nda.sql`) : jamais de `select('*')` sur
  `projects` (utiliser `PROJECT_COLUMNS`) ; lecture par `get_project_confidential()` (propriétaire, admins, associés
  autorisés). Demandes via `request_project_access()` / `decide_project_access()` ; le porteur peut ouvrir lui-même
  son projet (`invite_to_project()`) ; si le NDA est exigé, l'associé l'accepte avant de lire
- **NDA** : texte et version dans `core/legal/nda.ts` (**provisoire, à faire valider par un avocat** ; toute
  modification = nouvelle `NDA_VERSION`). La société éditrice n'y est pas nommée. Options en liste fermée
  (`2026-12-09b-options-nda.sql`, composant `nda-options`) : durée 2, 3 ou 5 ans, non-sollicitation, réciprocité ;
  choisies par le porteur seulement s'il exige le NDA, par le cédant à l'étape « Confidentialité » du dépôt ; figées
  dans la preuve (`snapshot.nda_options`) à l'acceptation, preuves gardées jusqu'à 10 ans après. Preuve enregistrée (version, date, IP, navigateur, noms figés), conservée
  même si un compte est supprimé. Toujours rappeler que Foundeel n'est pas partie à l'engagement et n'assure pas de
  conseil juridique
- **Relecture des annonces** : une annonce n'est publique que si `status = 'active'` ET `reviewed_at` renseigné
  (`moderate_ma_listing` : approve / reject / withdraw / restore, demande de corrections avec motif). Une modification
  du propriétaire remet `reviewed_at` à null. Cycle de vie complet : « Compte multi-usages » et `core/ma/listing-state.ts`
- **Mise en relation** (`2026-11-05e-mise-en-relation-directe.sql`) : engagement de confidentialité accepté (preuve
  conservée) → paiement de 50 € → dossier et contact ouverts sans accord du cédant (dossier standard), qui est prévenu ;
  dossier renforcé : accord préalable du cédant exigé avant l'engagement et le paiement (`can_unlock_listing`, vérifié
  aussi par le back Python avant Stripe ; `2026-12-20-dossiers-renforces-delais-credit.sql`). Jamais
  d'information confidentielle dans un e-mail (`email_outbox`, `enqueue_email`)
- **Contact** (`2026-10-25-contact.sql`) : `send_contact_message` (visiteurs compris, 3 messages par email et par heure,
  300 par jour au total), lecture par les admins. Adresse affichée : `SUPPORT_EMAIL` dans `offers.ts`
- **Vitrine /associes** (`2026-10-27-vitrine-associes.sql`, `2026-12-16c-vitrine-associes-visibles.sql`, `2026-12-16d-vitrine-prenom-associes.sql`, `2026-12-16e-vitrine-projets.sql`) :
  `list_public_marketplace()` ne renvoie jamais nom complet, localisation, nom ni description de projet. Associé : comme sur une
  place de marché de freelances, pas de case à part, un associé visible (« Rendre mon profil visible », photo obligatoire,
  `is_visible`) y apparaît avec « Prénom N. » (`short_display_name`), sa photo, son intitulé, ses compétences et sa disponibilité (`profiles.public_listing` et
  `public_photo` sans effet pour lui). Projet publié (`is_active`) : la même carte que dans `/recherche` (logo, nom, accroche,
  secteur · stade, rôles recherchés ; `2026-12-16e-vitrine-projets.sql`), sans case à part (`projects.public_listing` sans effet) ;
  jamais la présentation détaillée, le lieu, le porteur ni la partie confidentielle
- **Annonces enrichies** (`2026-10-26-annonces-enrichies.sql`) : historique de CA (4 années max), actifs inclus et canaux
  (listes fermées identiques à `core/ma/listing-options.ts`), équipe, heures du dirigeant ; bénéfice, multiple et
  croissance calculés côté appli à partir des chiffres déclarés
- **Profil vérifié** : `verified_at` posé uniquement par `decide_profile_verification` (admin) après
  `request_profile_verification` (LinkedIn, site, SIREN ; jamais de pièce d'identité)
- **Statistiques cédant** : `record_ma_listing_view` (une vue par membre et par jour), lues via `get_my_listing_stats`,
  `get_my_listing_daily_views`, `get_my_contact_stats`
- **Ventes réussies** (`2026-10-23-ventes-reussies.sql`) : témoignages réels uniquement (**jamais de témoignage
  inventé**), publiés après validation d'un admin et avec le consentement du cédant ; prix exact jamais renvoyé au
  public s'il ne l'a pas choisi
- **Quota FREE** : 5 nouveaux contacts « projet » par mois pour les porteurs de projet (`free_quota_limits`,
  `usage_counters`, lus via `get_my_quota()`) ; 20 nouvelles conversations par jour au plus pour tous
- L'assistant IA vérifie le plan côté back Python, pas seulement via le `planGuard`
- Scores de compatibilité **par règles, sans IA** (`core/matching/compatibility.ts`) entre un projet et un associé :
  compétences couvertes (50), localisation (20), disponibilité (15), secteur (15), bonus d'apport (3 à 5), raisons affichées ;
  associé investisseur : 50 si le projet en cherche un, 25 s'il accepte seulement un apport (`contributionShare`)

---

## ⚠️ Points d'attention

- **Pas de `<form>` HTML natif** — `ReactiveFormsModule` avec `FormBuilder`
- **Pas de `any`**
- **Mobile first** — tous les écrans sont responsive
- **Accessibilité** — attributs ARIA sur tous les éléments interactifs
- Le mot **« talent » n'est jamais affiché** : on dit « associé » (la valeur technique `talent` reste dans le code)
- Le matching est présenté comme **« Matching intelligent »**, jamais comme de l'IA
- Jamais de promesse de conseil juridique : on parle de **« Mise en relation avec des experts juridiques partenaires »**
- Toujours afficher **« Estimation indicative, non contractuelle »** sous une estimation de valeur
- Les prix affichés viennent tous de `OFFER_PRICES` ; la page tarifs n'annonce que ce qui existe
- Pages légales (`features/legal/`) : mentions légales (éditeur Oasis Web Agency), confidentialité, conditions générales
  d'utilisation et de vente (`cgu.component.ts`, **projet à faire valider par un avocat**, prix tirés de `OFFER_PRICES`,
  offres listées selon `FEATURES` ; toute modification de fond = nouvelle `LEGAL_VERSION`). Services réservés aux
  professionnels et aux futurs repreneurs ou créateurs (pas de médiateur ni de rétractation de consommateur, à faire
  valider par l'avocat) ; mention d'acceptation sous le bouton « Créer mon compte »
- Politique de confidentialité (`confidentialite.component.ts`, `PRIVACY_VERSION`) : doit décrire ce que le site fait
  réellement ; toute nouvelle donnée, tout nouveau prestataire ou toute nouvelle durée de conservation = mise à jour de la page
- Mesure d'audience : Cloudflare Web Analytics seulement (sans cookie, script ajouté par Cloudflare, rien dans le code), décrit dans la
  politique de confidentialité. Un outil avec cookies (Google Analytics, pixel Meta ou LinkedIn) exigerait un bandeau de consentement
- Conservation (`2026-12-09-conservation-donnees.sql`) : `purge_expired_data()` chaque nuit (pg_cron, à activer dans
  Supabase) ; un cédant qui supprime son compte garde pour les repreneurs ayant payé ses annonces débloquées (retirées,
  `owner_id` à null, messagerie fermée), le reste est effacé
- Référencement (`core/seo/page-seo.ts`) : titre, description et adresse officielle (`https://foundeel.com/…`) de chaque page
  publique dans `PUBLIC_PAGES` ; fiche d'annonce publiée : son titre et son résumé anonymisés ; toute autre page (espace membre,
  exemples, 404) est en « noindex ». Page publique ajoutée = `PUBLIC_PAGES` et `src/public/sitemap.xml`. `src/public/` est copié
  à la racine du site (`robots.txt`, `sitemap.xml`, `_headers` : adresse `workers.dev` hors des moteurs). Aperçu des liens
  partagés : balises `og:` de `src/index.html` et `src/assets/images/partage.png`
- Mode démo (`environment`) : données locales de `core/data/` ; tout nouveau flux doit y fonctionner aussi
