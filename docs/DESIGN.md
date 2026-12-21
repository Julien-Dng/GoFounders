# Système de design : « fiche de cession »

Référence visuelle de la branche `refonte-reprise`. À lire avant de créer ou de modifier un écran.

## Le sujet, le public, le but

- **Sujet** : la reprise et la cession de petites entreprises françaises, surtout numériques (50 k€ à 1 M€ de CA), et la recherche d'associés.
- **Public** : des fondateurs qui vendent l'entreprise de toute une vie (prudents, attachés à la discrétion), des repreneurs qui engagent leurs économies, des experts-comptables et avocats.
- **But de chaque page** : inspirer confiance, puis faire déposer une annonce ou prendre l'accès repreneur.

Le site doit ressembler à un **dossier de cession bien tenu**, pas à une application grand public : des chiffres lisibles, peu de décoration, un ton calme.

## Direction de décembre 2026 : maquette V3 (branche `astra-design`), prioritaire sur la suite

- Police **Inter**, titres en 700/800 très serrés (`letter-spacing` −0,035 à −0,045 em) ; accent éditorial des grands titres en
  italique à empattements vert d'eau (`.title-accent`, Georgia, `#7FD8BE`), ex. « Entreprenez avec *les bonnes personnes* ».
- Couleurs : bleu nuit `#0D1B2D` (titres, en-têtes, bandeau de l'espace membre), bleu `#2450E8` (boutons, liens, **prix**),
  fond pâle `#F3F5FC`, filet `#E1E6F0`, texte secondaire `#667184`. Plus d'ocre pour les prix ; badge « En vedette » bleu nuit.
- Barre du haut blanche partout, sauf sur l'accueil pour un visiteur où elle est bleu nuit comme le haut de page (`onDark`,
  `navbar.component.ts`) (Reprendre ou céder, S’associer, Accompagnement si le module pros est actif, Tarifs, comme la V8 ; « Déposer une annonce » mis en avant sur /ma ; « S'inscrire » bleu),
  pied de page clair en trois rubriques (Explorer, Entreprendre, À votre écoute).
- Photos d'ambiance de la V3 (`src/assets/images/v3/`), coins arrondis avec un grand coin (`rounded-br-[5rem]`) : accueil,
  `/associes`, volet gauche de la connexion et de l'inscription (`AuthAsideComponent`).
- Cartes : rayon 18 px, filet, ombre au survol. Entreprises : photo en tête (celle du cédant, sinon photo d'illustration du secteur marquée « Photo illustrative »),
  région, titre, secteur, CA et prix en deux colonnes, indicateur du type d'activité. Associés : photo. Projets : logo ou pictogramme.
- Boutons : rayon 10 px, bleu `#2450E8` (survol `#173BC3`) ; surtitres en capitales espacées (`.eyebrow`).
- Mon projet, Mon profil d'associé : une seule carte plate, titre aligné sur elle, plus de blocs teintés imbriqués ;
  sous-blocs (rôles, partie confidentielle, fieldsets) à filet fin, rayon 14 px ; boutons secondaires blancs à filet.
- Administration : surtitre « Administration », cartes plates, états vides en pointillés, filtres en pastilles blanches
  (active au contour bleu encre), action principale en bleu, refus en blanc à filet, corrections en ambre.
- Inscription et connexion : titres d'étape à gauche, champs blancs à filet (rayon 10 px), cartes de choix arrondies à
  10 px, « Retour » blanc à filet ; nouveau mot de passe sur fond bleu très pâle, carte plate, bouton bleu.
- Pages légales : carte plate, surtitre « Informations légales », mention « Projet en cours de validation juridique »
  en petite étiquette sous la version, sommaire en boutons blancs à filet.
- Messagerie : liste en éléments arrondis (conversation ouverte sur fond bleu pâle `#EAF0FF`), zone de messages blanche,
  bulles claires (les miennes bleu pâle `#E9EFFF`, les autres bleu très pâle), saisie blanche à filet, fiche latérale sans bandeau.
- Estimation et contact : fond bleu très pâle, surtitre (« Préparer votre transmission », « Faisons connaissance »),
  titre à gauche, formulaire et résultat en cartes plates blanches, champs à rayon 10 px ; « Demander un devis » blanc à filet.
- Annuaire des pros : surtitre « Des professionnels pour vous accompagner », cartes plates (photo ou initiales en carré
  bleu pâle, métier en surtitre, nom, « cabinet · lieu », accroche, « Découvrir le professionnel »), badge « Compte pro »
  bleu nuit. Pied de page clair sur toutes les pages publiques pour les visiteurs (`/ma`, fiche entreprise, `/pros`, `/tarifs` compris).
- Tarifs : onglets soulignés en bleu, cartes plates, offre mise en avant au filet bleu, bouton bleu pour l'offre payante
  et blanc à filet pour la gratuite. FAQ : surtitre « Quelques réponses », titre à gauche, questions d'un thème
  regroupées dans une carte (lignes séparées par un filet).
- Dépôt d'annonce : surtitre « Transmission d'entreprise », lien « Mes annonces », frise en barres (une par étape,
  cliquable une fois vue), formulaire dans une seule carte plate, boutons Retour et brouillon blancs à filet.
- Fiche entreprise : en-tête en carte (photo en bandeau, secteur en surtitre, région · ancienneté · type · date), cartes séparées
  (« L'activité », « Les chiffres essentiels » avec le prix demandé…), encadré « Découvrez le dossier complet » avec le prix du dossier.
- Espace membre, /recherche, /associes et fiches de membres : cartes plates (fond blanc, filet, pas d'ombre, rayon 18 px), états vides en pointillés, onglets soulignés en
  bleu (texte bleu pour l'onglet ouvert), champs blancs à filet `#D6DCE7` et rayon 10 px, bouton principal bleu, bouton
  secondaire blanc à filet et texte bleu nuit.

## Couleurs

| Nom | Valeur | Rôle |
|---|---|---|
| Encre | `#0F1B2D` | Titres, fonds sombres (en-tête de section, pied de page) |
| Texte | `#1E2633` | Texte courant |
| Ardoise | `#5A6474` | Texte secondaire, légendes |
| Filet | `#D9DEE5` | Bordures et séparateurs |
| Fond | `#F5F6F8` | Fond des sections alternées (gris froid, pas crème) |
| Bleu action | `#1D4ED8` | Boutons principaux et liens |
| Ocre | `#9F5F12` (`amber-500`) | **Uniquement** les prix et ce qui concerne la cession |
| Vert | `emerald-700` | Validation, « vérifié », « vendue » |

Règle : l'ocre ne sert jamais à décorer. Si un élément orange n'est ni un prix ni une action de cession, il passe en gris ou en encre.

## Direction de novembre 2026 : inspiration Acquire, nos couleurs

- Police **Plus Jakarta Sans** (titres en 700/800), plus ronde et plus affirmée que Geist.
- Accueil et `/ma` : en-tête encre plein écran avec la barre de navigation sombre, panneaux arrondis translucides en fond, maquettes d'interface bleu pâle (`#DCE5F7`) construites avec de vraies données d'annonce ; bande de faits séparés par des tirets.
- Sections alternées blanc / bleu très pâle (`--secondary: #F1F4FB`), titres de section centrés, cartes blanches arrondies (16 à 24 px) avec ombre douce et filet `ring-border`.
- Cartes d'annonce : bandeau encre « secteur · région », résumé en titre, encadré gris bleuté pour le prix (ocre) et le multiple.
- Tarifs : offres en cartes, la première de chaque groupe cerclée de bleu.
- On s'inspire de la mise en page ; on ne copie ni logo, ni textes, ni illustrations d'Acquire.

Les règles ci-dessous restent valables, sauf la police et les rayons, remplacés par ce qui précède.

## Typographie

- **Geist** (400, 500, 600) pour tout le site : moderne, net, lisible. Les titres `h1` et `h2` sont en 600 avec un interlettrage serré (-0,03 à -0,04 em) : c'est ce serrage qui donne le caractère, pas une deuxième police. Classe `tabular` pour aligner les chiffres (CA, marges, prix).
- Choix de novembre 2026 (direction « tech sobre ») : le serif d'origine faisait trop étude de notaire.
- Taille de base 16 px, portée à 17, 18 puis 20 px sur les grands écrans (toutes les tailles sont en rem et suivent). Jamais de texte courant sous 16 px ni d'étiquette sous 14 px. Lignes de texte de 70 caractères maximum.
- Jamais de libellés en majuscules espacées, jamais un mot isolé coloré dans un titre, pas de flèche « → » dans les boutons.

## Formes

- Rayons : 8 px (boutons, champs), 10 à 14 px (cartes). Pas de pilules sauf pour les badges d'état.
- Ombres quasi absentes : on sépare par des filets de 1 px, pas par des ombres. Les ombres restent pour ce qui flotte (menus, fenêtres).
- Pas de dégradés décoratifs, pas d'illustrations de personnages, pas de grossissement au survol, pas d'apparitions animées au défilement.

## Mise en page

- Contenu aligné à gauche, largeur maximale 78 rem (1 250 px environ, plus sur grand écran).
- Accueil : en-tête sombre (encre), le titre et une seule action principale à gauche, **une vraie fiche d'annonce présentée comme un dossier papier** à droite : feuilles empilées et tampon « Confidentiel » rouge (`.dossier-stamp`, `#A3341C`), qui se pose une fois au chargement. C'est l'élément marquant du site, à ne pas recopier ailleurs.
- Inspiration Acquire / Flippa : barre de recherche dans l'en-tête (mène à `/ma` filtré), bouton bleu vif, carte flottante « Exemple de profil repreneur » (toujours marquée comme exemple), bande de faits vérifiables (jamais de volume ou de nombre de ventes inventé), puis trois annonces réelles « En ce moment sur GoFounders ».
- Ensuite une grande phrase éditoriale qui parle des fondateurs : la voix humaine du site, sans faux témoignage.
- `/ma` (inspiration Flippa) : recherche, secteurs en pastilles, filtres dans une colonne à gauche (repliés sur mobile), tri (prix, chiffre d'affaires, bénéfice, multiple). Chaque annonce est une ligne : à gauche secteur, région, résumé et quatre chiffres (CA, bénéfice net, marge, ancienneté) ; à droite, sur fond gris clair, le prix en ocre et le multiple du bénéfice.
- Fiche d'annonce (inspiration Acquire), **publique** : sans accès, les chiffres anonymisés restent visibles et le dossier (présentation, motif, contact, analyse) est remplacé par un encadré flouté qui dit ce qu'il contient et propose l'étape suivante (créer un compte repreneur, prendre l'accès). bande de six chiffres clés, puis présentation, points clés, motif de cession, prochaines étapes et analyse IA ; à droite un encadré qui reste visible avec le prix et « Contacter le cédant » (barre fixe en bas sur mobile). Bénéfice et multiple sont calculés à partir des chiffres déclarés (`core/ma/listing-metrics.ts`), jamais estimés.
- Listes d'annonces : chaque annonce est une fiche. En titre le secteur et la région, puis trois chiffres en grand (CA, marge, ancienneté), puis le prix en ocre. L'information « dossier réservé » est donnée une seule fois en haut de liste, pas répétée sur chaque fiche.
- Mobile d'abord : sur `/ma`, une annonce doit être visible dès le premier écran (filtres repliés).

## Textes

- Dire ce que fait le bouton : « Prendre l'accès repreneur », « Déposer mon annonce », pas « Choisir cette offre ».
- Phrases courtes, voix active, pas de superlatifs ni de promesses invérifiables.
- Jamais de faux chiffres ni de faux témoignages : seules les données réelles sont affichées.
- Boutons : compacts (`px-4 py-2 text-sm`, rayon 10 px, environ 36 px de haut), jamais de `py-2.5` ou plus ni de texte plus grand que `text-sm` sur un bouton ou un lien-bouton
