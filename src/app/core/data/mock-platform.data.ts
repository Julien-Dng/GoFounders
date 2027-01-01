import { NdaOptions } from '../legal/nda';
import { VerifiedCheck } from '../ma/listing-options';
import { ProjectDetails } from '../config/project-details';
import { ActivityKind, SectorMetrics } from '../ma/activity-kinds';
import { ProfileType } from '../models/user.model';
import { AssociateDetails } from '../config/associate-details';

export interface MarketplaceProfile {
  id: string;
  profileType: ProfileType;
  displayName: string;
  title: string;
  location: string;
  stage: string;
  sector: string;
  bio: string;
  skills: string[];
  // Score de compatibilité avec l'utilisateur connecté (0-100) et ses raisons ; voir core/matching.
  match: number;
  matchReasons?: string[];
  initials: string;
  photoURL?: string;
  // Accord pour afficher la photo sur la vitrine publique /associes (associés seulement).
  publicPhoto?: boolean;
  availableNow: boolean;
  availabilityLabel: string;
  lookingFor: string[];
  about: string;
  projectSummary: string;
  experienceSummary: string;
  quickInfo: Array<{ label: string; value: string }>;
  // Projets uniquement : le porteur accepte un associé qui entrerait au capital avec un apport (sans conditions chiffrées).
  openToEquity?: boolean;
  // Projets uniquement : partie confidentielle (contenu jamais chargé dans la recherche) et NDA exigé par le porteur.
  hasConfidential?: boolean;
  ndaRequired?: boolean;
  ndaOptions?: NdaOptions;
  ownerName?: string;
  // Mode démo uniquement : contenu de la partie confidentielle, révélé après acceptation de la demande.
  confidentialDetails?: string;
  // Projets uniquement : porteur en PRO ou PREMIUM, projet affiché en tête de la recherche des associés.
  featured?: boolean;
  // Profil (ou porteur du projet) vérifié par l'équipe Foundeel.
  verified?: boolean;
  // Projets : identifiant du projet (favoris) ; absent quand la fiche est chargée par le profil du porteur.
  projectId?: string;
  // Associés : prêt à entrer au capital avec un apport (yes, discuss, no ; absent = non précisé).
  investmentReadiness?: 'yes' | 'discuss' | 'no';
  // Associés : projet souhaité, rôle, secteurs et mobilité (Mon profil d'associé ; rien d'affiché s'il est vide).
  associateDetails?: AssociateDetails;
  // Projets : responsabilités, avancement, conditions pour rejoindre, équipe (Mon projet ; rien d'affiché s'il est vide).
  projectDetails?: ProjectDetails;
  /** Logo du projet, facultatif (une idée n’a souvent ni logo ni nom définitif). */
  logoUrl?: string;
}

export interface ConversationMessage {
  id: string;
  senderId: 'me' | 'other';
  content: string;
  time: string;
}

export interface MaListingData {
  id: string;
  sector: string;
  region: string;
  type: string;
  revenue: string;
  margin: string;
  age: string;
  reason: string;
  priceMin: string;
  priceMax: string;
  summary: string;
  // Titre court affiché dans les aperçus ; à défaut, le résumé.
  title?: string;
  description: string;
  highlights: string[];
  // Offres « reprise » : annonce en vedette, dossier vérifié, publiée depuis moins de 48 h (accès anticipé).
  featured?: boolean;
  verified?: boolean;
  // Dossier vérifié : date du contrôle et points contrôlés (liste fermée, VERIFIED_CHECKS).
  verifiedAt?: string | null;
  verifiedChecks?: VerifiedCheck[];
  isNew?: boolean;
  // Valeurs numériques (tri, bénéfice, multiple) et date de publication, renseignées depuis Supabase.
  revenueValue?: number | null;
  marginValue?: number | null;
  ageValue?: number | null;
  priceMinValue?: number | null;
  priceMaxValue?: number | null;
  publishedAt?: string;
  // Dossier complet uniquement (acheteur avec accès, propriétaire, admin).
  ownerId?: string;
  contactInfo?: string;
  // Annonces enrichies (facultatif) ; growthNotes uniquement dans le dossier.
  revenueYear?: number | null;
  revenueHistory?: Array<{ year: number; revenue: number }>;
  includedAssets?: string[];
  monthlyVisitors?: number | null;
  acquisitionChannels?: string[];
  teamSize?: number | null;
  ownerHoursPerWeek?: number | null;
  growthNotes?: string;
  // Type d'activité et indicateurs propres (activity-kinds.ts).
  activityKind?: ActivityKind;
  sectorMetrics?: SectorMetrics;
  // Dossier : statut, pour signaler une annonce qui n'est plus publiée (repreneur ayant déjà payé, propriétaire).
  listingStatus?: string;
  isPublished?: boolean;
  // Options du NDA choisies par le cédant.
  ndaOptions?: NdaOptions;
  // Dossier renforcé : demande gratuite et accord du cédant avant le paiement.
  confidentialityMode?: 'standard' | 'reinforced';
  // Photo publique du cédant (2026-12-20b-photo-annonce.sql) ; sans elle, photo d'illustration du secteur.
  coverPhotoUrl?: string | null;
  // Dernière confirmation de disponibilité par le cédant (2026-12-21-suivi-prive-disponibilite.sql).
  availabilityConfirmedAt?: string | null;
  // Annonce fictive, signalée « Exemple » (core/data/examples.data.ts) : jamais dans Supabase, ni paiement ni contact.
  example?: boolean;
}

// Logos de démonstration (SVG simples) : le logo d'un projet est facultatif, les autres projets gardent le pictogramme du secteur.
const demoLogo = (background: string, mark: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${background}"/>${mark}</svg>`)}`;
const DEMO_LOGOS = {
  healthPilot: demoLogo('#0F1B2D', '<path d="M14 34h9l5-12 8 22 5-10h9" fill="none" stroke="#7DD3FC" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'),
  dataNest: demoLogo('#1D4ED8', '<circle cx="32" cy="32" r="16" fill="none" stroke="#fff" stroke-width="5"/><circle cx="32" cy="32" r="5" fill="#fff"/>'),
  finloop: demoLogo('#ECFDF5', '<path d="M22 32a10 10 0 1 1 10 10H22" fill="none" stroke="#047857" stroke-width="6" stroke-linecap="round"/>'),
};

export const MARKETPLACE_PROFILES: MarketplaceProfile[] = [
  {
    id: 'talent-sophie-martin',
    associateDetails: { wantedProject: "Je recherche des projets avec une vraie ambition produit, une vision claire du marché et une équipe prête à travailler de manière très pragmatique.", role: 'technique', sectors: ['saas', 'sante'], mobility: 'mixte' },
    photoURL: 'https://randomuser.me/api/portraits/women/44.jpg',
    publicPhoto: true,
    investmentReadiness: 'yes',
    profileType: 'talent',
    displayName: 'Sophie Martin',
    title: 'CTO freelance',
    location: 'Paris (75)',
    stage: 'MVP',
    sector: 'SaaS et logiciel',
    bio: "Développeuse produit avec une forte expérience SaaS et des mises en production IA en environnement contraint.",
    skills: ['Angular', 'Firebase', 'IA', 'Architecture'],
    match: 95,
    initials: 'SM',
    availableNow: true,
    availabilityLabel: 'Disponible immédiatement',
    lookingFor: ['Produits SaaS B2B', 'Co-fondation technique', 'Stack moderne'],
    about:
      "J'accompagne des équipes fondatrices sur la construction de produits solides, de la première version au passage à l'échelle. J'aime intervenir là où la clarté produit et la qualité d'exécution technique doivent avancer ensemble.",
    projectSummary:
      "Je recherche des projets avec une vraie ambition produit, une vision claire du marché et une équipe prête à travailler de manière très pragmatique.",
    experienceSummary:
      "10 ans d'expérience en développement produit, architecture frontend et coordination avec des profils data, design et business.",
    quickInfo: [
      { label: 'Secteur favori', value: 'SaaS B2B / IA' },
      { label: 'Type de collaboration', value: 'Mission longue ou association' },
      { label: 'Disponibilité', value: '2 à 3 jours par semaine' },
      { label: 'Localisation', value: 'Paris et remote' },
    ],
  },
  {
    id: 'talent-thomas-dupont',
    // Démo : seulement les choix rapides de l'inscription.
    associateDetails: { wantedProject: '', role: 'technique', sectors: [], mobility: 'distance' },
    photoURL: 'https://randomuser.me/api/portraits/men/32.jpg',
    profileType: 'talent',
    verified: true,
    displayName: 'Thomas Dupont',
    title: 'Développeur full-stack',
    location: 'Rhône (69)',
    stage: 'Idée',
    sector: 'SaaS et logiciel',
    bio: "Profil technique orienté exécution, très à l'aise sur les marketplaces, l'automatisation et les paiements.",
    skills: ['Node.js', 'Stripe', 'DevOps', 'React'],
    match: 92,
    initials: 'TD',
    availableNow: true,
    availabilityLabel: 'Disponible rapidement',
    lookingFor: ['Marketplace', 'Paiement', 'Produit early stage'],
    about:
      "J'aime faire avancer vite les premières versions et structurer ensuite une base propre. Mon terrain de jeu naturel, ce sont les produits transactionnels et les outils à forte logique métier.",
    projectSummary:
      "Je privilégie des équipes qui ont déjà clarifié le problème client et qui veulent tester vite sans bricoler durablement.",
    experienceSummary:
      "7 ans entre startup et freelance, avec plusieurs lancements de MVP, refontes techniques et intégrations Stripe.",
    quickInfo: [
      { label: 'Secteur favori', value: 'Marketplace / Fintech' },
      { label: 'Type de collaboration', value: 'Freelance long terme' },
      { label: 'Disponibilité', value: 'Temps plein à partir de juin' },
      { label: 'Localisation', value: 'Lyon et remote' },
    ],
  },
  {
    id: 'talent-claire-bernard',
    associateDetails: { wantedProject: "Je cherche des projets qui ont déjà des retours utilisateurs ou une base clients à écouter pour structurer les prochaines priorités.", role: 'produit', sectors: ['saas', 'education'], mobility: 'mixte' },
    photoURL: 'https://randomuser.me/api/portraits/women/68.jpg',
    investmentReadiness: 'discuss',
    profileType: 'talent',
    displayName: 'Claire Bernard',
    title: 'Product manager',
    location: 'Gironde (33)',
    stage: 'En croissance',
    sector: 'SaaS et logiciel',
    bio: "Expérience B2B SaaS, cadrage produit, discovery et priorisation de roadmap avec des équipes mixtes.",
    skills: ['Produit', 'UX', 'Analytics', 'Discovery'],
    match: 89,
    initials: 'CB',
    availableNow: false,
    availabilityLabel: 'Disponible sous 1 mois',
    lookingFor: ['Produit SaaS', 'B2B', 'Roadmap et traction'],
    about:
      "Je travaille à l'intersection du produit, de l'expérience utilisateur et de la mesure. Mon objectif est d'aider les équipes à prendre de meilleures décisions sans ralentir le delivery.",
    projectSummary:
      "Je cherche des projets qui ont déjà des retours utilisateurs ou une base clients à écouter pour structurer les prochaines priorités.",
    experienceSummary:
      "8 ans en product management sur des produits B2B SaaS, avec des contextes allant de l'amorçage à la scale-up.",
    quickInfo: [
      { label: 'Secteur favori', value: 'SaaS / Product-led growth' },
      { label: 'Type de collaboration', value: 'Temps partiel structurant' },
      { label: 'Disponibilité', value: 'À partir du mois prochain' },
      { label: 'Localisation', value: 'Bordeaux et remote' },
    ],
  },
  {
    id: 'talent-marc-laurent',
    associateDetails: { wantedProject: "Je cherche des équipes avec un produit déjà validé ou un début de traction, qui ont besoin d'accélérer côté acquisition et closing.", role: 'commercial', sectors: ['services_b2b', 'saas'], mobility: 'mixte' },
    investmentReadiness: 'yes',
    photoURL: 'https://randomuser.me/api/portraits/men/46.jpg',
    profileType: 'talent',
    displayName: 'Marc Laurent',
    title: 'Commercial senior',
    location: 'Bouches-du-Rhône (13)',
    stage: 'Établi',
    sector: 'Commerce et distribution',
    bio: "Habitué des cycles de vente complexes et des premières structurations sales dans des contextes B2B.",
    skills: ['Sales', 'Négociation', 'B2B', 'Closing'],
    match: 87,
    initials: 'ML',
    availableNow: true,
    availabilityLabel: 'Disponible immédiatement',
    lookingFor: ['Go-to-market', 'Commercial B2B', 'Acquisition'],
    about:
      "J'aide les fondateurs à transformer un bon produit en traction commerciale plus régulière. Mon approche combine prospection, process et discours de vente.",
    projectSummary:
      "Je cherche des équipes avec un produit déjà validé ou un début de traction, qui ont besoin d'accélérer côté acquisition et closing.",
    experienceSummary:
      "12 ans d'expérience commerciale sur des cycles complexes, du premier SDR au pilotage d'une petite équipe commerciale.",
    quickInfo: [
      { label: 'Secteur favori', value: 'B2B services / SaaS' },
      { label: 'Type de collaboration', value: 'Mission ou co-construction' },
      { label: 'Disponibilité', value: 'Immédiate' },
      { label: 'Localisation', value: 'Marseille et déplacements' },
    ],
  },
  {
    id: 'talent-emma-rousseau',
    // Démo : fiche sans projet souhaité, ni rôle, ni secteurs, ni mobilité.
    photoURL: 'https://randomuser.me/api/portraits/women/65.jpg',
    profileType: 'talent',
    displayName: 'Emma Rousseau',
    title: 'Designer UI/UX',
    location: 'Haute-Garonne (31)',
    stage: 'MVP',
    sector: 'Médias, marketing et communication',
    bio: "Designer orientée conversion, parcours clairs et design systems maintenables pour équipes produit compactes.",
    skills: ['Figma', 'Branding', 'Design System', 'UX Research'],
    match: 84,
    initials: 'ER',
    availableNow: true,
    availabilityLabel: 'Disponible rapidement',
    lookingFor: ['Produit early stage', 'Refonte UX', 'Conversion'],
    about:
      "Je conçois des interfaces utiles, lisibles et prêtes à être industrialisées. J'aime travailler avec des équipes qui veulent passer d'un produit 'correct' à une expérience vraiment convaincante.",
    projectSummary:
      "Je recherche des produits qui ont besoin de mieux raconter leur valeur et de rendre leurs parcours plus fluides.",
    experienceSummary:
      "6 ans entre agences et produits SaaS, avec un vrai focus sur l'UX, les composants et la cohérence de marque.",
    quickInfo: [
      { label: 'Secteur favori', value: 'SaaS / Formation / Marketplace' },
      { label: 'Type de collaboration', value: 'Sprint ou accompagnement' },
      { label: 'Disponibilité', value: 'Sous 2 semaines' },
      { label: 'Localisation', value: 'Toulouse et remote' },
    ],
  },
  {
    id: 'talent-alexandre-petit',
    associateDetails: { wantedProject: "Je privilégie les équipes prêtes à tester, mesurer et arbitrer sans se raconter d'histoires sur l'acquisition.", role: 'marketing', sectors: ['ecommerce', 'saas'], mobility: 'mixte' },
    investmentReadiness: 'yes',
    photoURL: 'https://randomuser.me/api/portraits/men/75.jpg',
    profileType: 'talent',
    displayName: 'Alexandre Petit',
    title: 'Growth marketer',
    location: 'Loire-Atlantique (44)',
    stage: 'En croissance',
    sector: 'Médias, marketing et communication',
    bio: "Acquisition, rétention et expérimentation pour passer de zéro à un début de traction mesurable.",
    skills: ['SEO', 'Ads', 'Growth', 'CRM'],
    match: 82,
    initials: 'AP',
    availableNow: false,
    availabilityLabel: 'Disponible sous 3 semaines',
    lookingFor: ['Traction', 'Acquisition', 'Growth loops'],
    about:
      "Je travaille sur les bons canaux au bon moment, avec une obsession simple : obtenir des apprentissages actionnables rapidement.",
    projectSummary:
      "Je privilégie les équipes prêtes à tester, mesurer et arbitrer sans se raconter d'histoires sur l'acquisition.",
    experienceSummary:
      "8 ans en growth, SEO, paid et CRM sur des produits digitaux en lancement et en croissance.",
    quickInfo: [
      { label: 'Secteur favori', value: 'SaaS / D2C / Marketplace' },
      { label: 'Type de collaboration', value: 'Mission à impact court terme' },
      { label: 'Disponibilité', value: 'À partir de juillet' },
      { label: 'Localisation', value: 'Nantes et remote' },
    ],
  },
  {
    id: 'talent-julie-moreau',
    // Démo : fiche sans projet souhaité, ni rôle, ni secteurs, ni mobilité.
    investmentReadiness: 'discuss',
    photoURL: 'https://randomuser.me/api/portraits/women/12.jpg',
    profileType: 'talent',
    displayName: 'Julie Moreau',
    title: 'Data scientist',
    location: 'Nord (59)',
    stage: 'Idée',
    sector: 'Santé et bien-être',
    bio: "Machine learning appliqué à des cas concrets, avec une vraie culture produit et une exigence de clarté.",
    skills: ['Python', 'ML', 'Data Viz', 'MLOps'],
    match: 79,
    initials: 'JM',
    availableNow: true,
    availabilityLabel: 'Disponible immédiatement',
    lookingFor: ['IA utile', 'Santé', 'Cas d’usage métier'],
    about:
      "Je transforme des sujets data parfois flous en solutions compréhensibles, testables et déployables. J'aime les équipes qui veulent utiliser l'IA de façon concrète plutôt que comme argument marketing.",
    projectSummary:
      "Je recherche des projets avec une vraie matière métier, des données exploitables ou une hypothèse d'usage forte.",
    experienceSummary:
      "5 ans entre data science appliquée, prototypage de modèles et accompagnement produit dans des contextes complexes.",
    quickInfo: [
      { label: 'Secteur favori', value: 'Santé / IA appliquée' },
      { label: 'Type de collaboration', value: 'Mission ou conseil' },
      { label: 'Disponibilité', value: 'Immédiate' },
      { label: 'Localisation', value: 'Lille et remote' },
    ],
  },
  {
    id: 'talent-philippe-garnier',
    // Démo : associé investisseur, sans compétence renseignée.
    associateDetails: { wantedProject: 'Je souhaite entrer au capital d’une activité déjà lancée et aider son équipe à grandir, avec mon expérience de dirigeant.', role: 'investisseur', sectors: ['restauration', 'commerce', 'industrie'], mobility: 'mixte', involvement: 'decisions' },
    photoURL: 'https://randomuser.me/api/portraits/men/52.jpg',
    publicPhoto: true,
    investmentReadiness: 'yes',
    profileType: 'talent',
    displayName: 'Philippe Garnier',
    title: 'Ancien dirigeant de PME',
    location: 'Bouches-du-Rhône (13)',
    stage: 'Activité en croissance',
    sector: 'Commerce et distribution',
    bio: 'J’ai dirigé puis transmis une entreprise de 40 salariés. J’apporte un financement et du recul sur les décisions importantes.',
    skills: [],
    match: 82,
    initials: 'PG',
    availableNow: true,
    availabilityLabel: 'Disponible rapidement',
    lookingFor: ['Activité déjà lancée', 'Équipe engagée'],
    about: 'J’ai dirigé puis transmis une entreprise de 40 salariés. J’apporte un financement et du recul sur les décisions importantes, sans prendre la place du porteur du projet.',
    projectSummary: 'Je souhaite entrer au capital d’une activité déjà lancée et aider son équipe à grandir.',
    experienceSummary: '20 ans à la tête d’une PME familiale, transmise à ses cadres.',
    quickInfo: [
      { label: 'Localisation', value: 'Marseille' },
    ],
  },
  {
    id: 'projet-healthpilot',
    profileType: 'entrepreneur',
    verified: true,
    featured: true,
    displayName: 'HealthPilot',
    logoUrl: DEMO_LOGOS.healthPilot,
    openToEquity: true,
    hasConfidential: true,
    ndaRequired: true,
    ownerName: 'Sophie Bernard',
    confidentialDetails: 'Modèle de détection des erreurs de prescription entraîné sur 40 000 ordonnances anonymisées. Deux cliniques pilotes à Paris (accord signé, 12 praticiens). Objectif : 30 cliniques payantes en 12 mois à 290 € par praticien et par mois.',
    title: 'Fondatrice · Sophie Bernard',
    location: 'Paris (75)',
    stage: 'Prototype',
    sector: 'Santé et bien-être',
    bio: "Assistant clinique basé sur l'IA pour faire gagner du temps aux professionnels de santé.",
    skills: ['Recherche CTO', 'Santé', 'B2B SaaS'],
    match: 96,
    initials: 'HP',
    availableNow: true,
    availabilityLabel: 'Équipe en recrutement',
    lookingFor: ['Associé technique', 'Expert métier'],
    projectDetails: { tagline: 'Le copilote des praticiens pour les tâches administratives', alreadyBuilt: 'Prototype testé dans deux cliniques pilotes.', toBuild: 'Version certifiée hébergeur de données de santé et intégration aux logiciels des cabinets.', traction: { users: 12, customers: 2, monthlyRevenue: null }, workMode: 'mixte', team: 'Sophie, ancienne responsable produit en e-santé, et un médecin conseil.', teamSkills: ['Produit', 'Réglementation santé'], motivation: 'Rendre du temps de soin aux praticiens.', roles: [{ role: 'Associé technique', skills: ['React', 'Node.js', 'Sécurité des données'], responsibilities: 'Construire la plateforme, sécuriser les données de santé et recruter les premiers développeurs.', commitment: 'temps_plein', start: 'des_que_possible', remuneration: 'apres_revenus', equity: '10_25', contribution: 'a_discuter' }, { role: 'Expert métier', skills: ['Pratique médicale', 'Parcours de soins'], responsibilities: 'Valider les cas d’usage avec les praticiens et ouvrir les portes des cliniques.', commitment: 'quelques_heures', start: 'trois_mois', remuneration: 'aucune', equity: 'moins_10', contribution: 'non' }] },
    about:
      "HealthPilot aide les praticiens à réduire le temps administratif et à mieux préparer certaines décisions cliniques sans dégrader la qualité. Le besoin terrain a déjà été validé auprès d'un premier cercle d'utilisateurs.",
    projectSummary:
      "Le produit est en MVP avec des retours très encourageants. L'objectif des prochains mois est de sécuriser la stack, fiabiliser les premiers cas d'usage et accélérer les déploiements pilotes.",
    experienceSummary:
      "La fondatrice vient du product management en healthtech et a déjà piloté plusieurs lancements B2B dans des environnements réglementés.",
    quickInfo: [
      { label: 'Secteur', value: 'Santé / SaaS' },
      { label: 'Stade', value: 'MVP validé' },
      { label: 'Recherche', value: 'CTO / associé technique' },
      { label: 'Collaboration', value: 'Co-fondation ou implication forte' },
    ],
  },
  {
    id: 'projet-greenbox',
    profileType: 'entrepreneur',
    featured: true,
    displayName: 'GreenBox',
    title: 'Fondateur · Thomas Leroy',
    location: 'Rhône (69)',
    stage: 'Idée',
    sector: 'Commerce et distribution',
    bio: "Solution logistique responsable pour commerces locaux avec une vraie composante terrain.",
    skills: ['Recherche sales', 'Ops', 'Marketplace'],
    match: 91,
    initials: 'GB',
    availableNow: true,
    availabilityLabel: 'Équipe ouverte aux échanges',
    lookingFor: ['Associé commercial', 'Associé opérations'],
    projectDetails: { tagline: 'Des emballages consignés pour la vente à emporter', alreadyBuilt: 'Étude de marché et premiers échanges avec des restaurateurs lyonnais.', toBuild: 'Offre pilote, circuit de lavage et outil de suivi des contenants.', traction: { users: null, customers: null, monthlyRevenue: null }, workMode: 'sur_place', team: 'Deux fondateurs issus de la restauration.', teamSkills: ['Restauration', 'Achats'], motivation: 'Supprimer les emballages jetables de la vente à emporter.', roles: [{ role: 'Associé commercial', skills: ['Vente B2B', 'Négociation'], responsibilities: 'Signer les premiers restaurateurs et construire l’offre pilote.', commitment: 'temps_partiel', start: 'trois_mois', remuneration: 'aucune', equity: '25_50', contribution: 'non' }, { role: 'Associé opérations', skills: ['Logistique', 'Achats'], responsibilities: 'Organiser la collecte, le lavage et le suivi des contenants.', commitment: 'temps_partiel', start: 'trois_mois', remuneration: 'aucune', equity: '10_25', contribution: 'non' }] },
    about:
      "GreenBox veut simplifier la logistique locale pour des commerçants qui veulent mieux mutualiser leurs flux sans perdre en qualité de service. Le sujet est très opérationnel et fortement ancré dans le réel.",
    projectSummary:
      "Le projet en est à la phase de cadrage et de validation terrain. L'enjeu est de transformer des signaux encourageants en modèle opérable.",
    experienceSummary:
      "Le fondateur a un profil business et opérations, avec une bonne compréhension des problématiques de distribution locale.",
    quickInfo: [
      { label: 'Secteur', value: 'Commerce / logistique' },
      { label: 'Stade', value: 'Idée avec validation terrain' },
      { label: 'Recherche', value: 'Sales / Ops / produit' },
      { label: 'Collaboration', value: 'Temps partiel évolutif' },
    ],
  },
  {
    id: 'projet-datanest',
    profileType: 'entrepreneur',
    displayName: 'DataNest',
    logoUrl: DEMO_LOGOS.dataNest,
    title: 'Fondatrice · Claire Renaud',
    location: 'Gironde (33)',
    stage: 'Produit lancé',
    sector: 'SaaS et logiciel',
    bio: "Plateforme d'analyse pour PME qui veulent centraliser leurs KPIs sans lourdeur technique.",
    skills: ['Produit', 'Frontend', 'Customer success'],
    match: 88,
    initials: 'DN',
    availableNow: false,
    availabilityLabel: 'Reprise des échanges le mois prochain',
    lookingFor: ['Associé produit'],
    projectDetails: { tagline: 'Le pilotage financier des PME en temps réel', alreadyBuilt: 'Produit en ligne utilisé par des PME.', toBuild: 'Tableaux de bord sectoriels et offre pour les cabinets comptables.', traction: { users: 1800, customers: 64, monthlyRevenue: 21000 }, workMode: 'mixte', team: 'Trois fondateurs techniques et une commerciale.', teamSkills: ['Data', 'Développement', 'Vente'], motivation: 'Donner aux PME les mêmes outils de pilotage que les grands groupes.', roles: [{ role: 'Associé produit', skills: ['Product management', 'UX', 'Analyse de données'], responsibilities: 'Piloter la feuille de route produit et l’expérience des clients.', commitment: 'temps_plein', start: 'des_que_possible', remuneration: 'des_depart', equity: 'moins_10', contribution: 'non' }] },
    about:
      "DataNest simplifie l'accès à des tableaux de bord utiles pour des PME qui n'ont pas d'équipe data. La traction commerciale est là, mais l'expérience produit doit maintenant passer un cap.",
    projectSummary:
      "L'équipe cherche à rendre l'outil plus fluide, plus lisible et mieux adapté à des clients non techniques.",
    experienceSummary:
      "La fondatrice a un parcours data et produit, avec une forte culture client et un vrai souci de pédagogie.",
    quickInfo: [
      { label: 'Secteur', value: 'Tech / data' },
      { label: 'Stade', value: 'Croissance' },
      { label: 'Recherche', value: 'Frontend / design / CS' },
      { label: 'Collaboration', value: 'Mission ou recrutement' },
    ],
  },
  {
    id: 'projet-fleetflow',
    profileType: 'entrepreneur',
    featured: true,
    displayName: 'FleetFlow',
    openToEquity: true,
    title: 'Fondateur · Mehdi Amrani',
    location: 'Bouches-du-Rhône (13)',
    stage: 'Activité en croissance',
    sector: 'Industrie',
    bio: "Outil de pilotage de flotte déjà commercialisé, en recherche de renfort growth.",
    skills: ['Growth', 'B2B', 'SaaS'],
    match: 85,
    initials: 'FF',
    availableNow: true,
    availabilityLabel: 'Entretiens en cours',
    lookingFor: ['Associé marketing', 'Associé investisseur'],
    projectDetails: { tagline: 'L’optimisation des tournées pour les transporteurs régionaux', alreadyBuilt: 'Logiciel utilisé chaque jour par des flottes régionales.', toBuild: 'Lancement national et partenariats avec les loueurs.', traction: { users: null, customers: 140, monthlyRevenue: 52000 }, workMode: 'mixte', team: 'Équipe de huit personnes, fondateurs issus du transport.', teamSkills: ['Transport', 'Logiciel', 'Vente'], motivation: 'Moins de kilomètres à vide pour les transporteurs.', roles: [{ role: 'Associé marketing', skills: ['Acquisition', 'Marketing B2B', 'SEO'], responsibilities: 'Construire l’acquisition et structurer le marketing auprès des transporteurs.', commitment: 'temps_plein', start: 'trois_mois', remuneration: 'des_depart', equity: 'a_discuter', contribution: 'non' }, { role: 'Associé investisseur', skills: [], responsibilities: 'Accompagner le lancement national et ouvrir son réseau dans le transport.', commitment: null, start: 'trois_mois', remuneration: null, equity: 'moins_10', contribution: 'oui' }] },
    about:
      "FleetFlow aide des gestionnaires de flotte à suivre leur activité, mieux anticiper leurs coûts et gagner en visibilité opérationnelle.",
    projectSummary:
      "Le produit est installé, les clients sont là, et l'équipe veut maintenant rendre l'acquisition plus régulière et le pilotage commercial plus précis.",
    experienceSummary:
      "Le fondateur vient des opérations terrain avec une vraie compréhension des contraintes industrie et transport.",
    quickInfo: [
      { label: 'Secteur', value: 'Industrie / mobilité' },
      { label: 'Stade', value: 'Établi' },
      { label: 'Recherche', value: 'Growth / revops' },
      { label: 'Collaboration', value: 'Freelance ou recrutement' },
    ],
  },
  {
    id: 'projet-eduspark',
    profileType: 'entrepreneur',
    featured: true,
    displayName: 'EduSpark',
    title: 'Fondatrice · Nora Lemoine',
    location: 'Haute-Garonne (31)',
    stage: 'Prototype',
    sector: 'Éducation et formation',
    bio: "Parcours de formation hybride pour aider les indépendants à monter en compétences plus vite.",
    skills: ['Design', 'Produit', 'No-code'],
    match: 83,
    initials: 'ES',
    availableNow: true,
    availabilityLabel: 'Échanges ouverts',
    lookingFor: ['Associé produit', 'Associé technique'],
    projectDetails: { tagline: 'Des parcours d’apprentissage ludiques pour les collégiens', alreadyBuilt: 'Maquettes testées avec des enseignants.', toBuild: 'Première version et pilote dans trois collèges.', traction: { users: 90, customers: null, monthlyRevenue: null }, workMode: 'distance', team: 'Une enseignante et un développeur à temps partiel.', teamSkills: ['Pédagogie', 'Développement'], motivation: 'Redonner l’envie d’apprendre aux collégiens.', roles: [{ role: 'Associé produit', skills: ['UX', 'No-code'], responsibilities: 'Concevoir les parcours avec les enseignants et prioriser les fonctionnalités.', commitment: 'quelques_heures', start: 'des_que_possible', remuneration: 'aucune', equity: 'a_discuter', contribution: 'non' }, { role: 'Associé technique', skills: ['Bubble', 'Développement web'], responsibilities: 'Développer l’application sur des outils sans code.', commitment: 'quelques_heures', start: 'des_que_possible', remuneration: 'aucune', equity: 'a_discuter', contribution: 'non' }] },
    about:
      "EduSpark veut rendre la montée en compétences plus simple pour des indépendants qui manquent de temps et de repères.",
    projectSummary:
      "Le MVP existe et les premiers utilisateurs confirment l'intérêt. Le besoin principal est d'améliorer l'expérience et la conversion sur les parcours clés.",
    experienceSummary:
      "La fondatrice a déjà lancé plusieurs programmes de formation et connaît très bien ses utilisateurs finaux.",
    quickInfo: [
      { label: 'Secteur', value: 'Éducation / formation' },
      { label: 'Stade', value: 'MVP en test' },
      { label: 'Recherche', value: 'Design / produit / no-code' },
      { label: 'Collaboration', value: 'Temps partiel structurant' },
    ],
  },
  {
    id: 'projet-atelier-local',
    profileType: 'entrepreneur',
    displayName: 'Atelier Local',
    title: 'Fondateur · Hugo Perez',
    location: 'Loire-Atlantique (44)',
    stage: 'Idée',
    sector: 'Commerce et distribution',
    bio: "Réseau de producteurs locaux avec une expérience d'achat plus simple, plus lisible et plus humaine.",
    skills: ['Marketplace', 'Operations', 'Branding'],
    match: 80,
    initials: 'AL',
    availableNow: false,
    availabilityLabel: 'Échanges à partir du mois prochain',
    lookingFor: ['Associé opérations', 'Associé marketing'],
    projectDetails: { tagline: 'La place de marché des artisans de quartier', alreadyBuilt: 'Liste d’artisans intéressés à Nantes.', toBuild: 'Site de vente et organisation des retraits en boutique.', traction: { users: null, customers: null, monthlyRevenue: null }, workMode: 'sur_place', team: 'Une créatrice de bijoux nantaise.', teamSkills: ['Artisanat', 'Vente'], motivation: 'Faire vivre les artisans du quartier.', roles: [{ role: 'Associé opérations', skills: ['Organisation', 'Relation artisans'], responsibilities: 'Recruter les artisans et organiser les retraits en boutique.', commitment: 'temps_partiel', start: 'a_definir', remuneration: 'a_discuter', equity: 'a_discuter', contribution: 'a_discuter' }, { role: 'Associé marketing', skills: ['Réseaux sociaux', 'Événementiel'], responsibilities: 'Faire connaître la place de marché à Nantes.', commitment: 'temps_partiel', start: 'a_definir', remuneration: 'a_discuter', equity: 'a_discuter', contribution: 'a_discuter' }] },
    about:
      "Atelier Local veut mieux connecter des producteurs et des acheteurs de proximité grâce à une expérience plus lisible et un modèle plus simple à activer localement.",
    projectSummary:
      "Le projet est en phase de cadrage, avec un vrai travail à faire sur l'offre, la preuve marché et les parcours d'usage.",
    experienceSummary:
      "Le fondateur connaît bien les circuits courts et les contraintes opérationnelles des acteurs locaux.",
    quickInfo: [
      { label: 'Secteur', value: 'Commerce local' },
      { label: 'Stade', value: 'Idée structurée' },
      { label: 'Recherche', value: 'Ops / marketplace / marque' },
      { label: 'Collaboration', value: 'Association ou mission' },
    ],
  },
  {
    id: 'projet-finloop',
    profileType: 'entrepreneur',
    displayName: 'Finloop',
    logoUrl: DEMO_LOGOS.finloop,
    title: 'Fondatrice · Sarah Cohen',
    location: 'Nord (59)',
    stage: 'Produit lancé',
    sector: 'Finance et assurance',
    bio: "Application de pilotage de trésorerie pour indépendants avec une approche simple et actionnable.",
    skills: ['Data', 'Produit', 'Finance'],
    match: 78,
    initials: 'FL',
    availableNow: true,
    availabilityLabel: 'Équipe en structuration',
    lookingFor: ['Associé technique', 'Associé marketing'],
    projectDetails: { tagline: 'L’application qui aide chacun à tenir son budget', alreadyBuilt: 'Application lancée avec un premier noyau d’utilisateurs.', toBuild: 'Offre payante et connexion aux banques.', traction: { users: 4200, customers: 310, monthlyRevenue: 2600 }, workMode: 'distance', team: 'Deux fondateurs, anciens conseillers bancaires.', teamSkills: ['Finance personnelle', 'Produit'], motivation: 'Aider chacun à reprendre la main sur son budget.', roles: [{ role: 'Associé technique', skills: ['Python', 'Data', 'API bancaires'], responsibilities: 'Développer les modèles de données et la connexion aux banques.', commitment: 'temps_plein', start: 'trois_mois', remuneration: 'apres_revenus', equity: '10_25', contribution: 'non' }, { role: 'Associé marketing', skills: ['Acquisition en ligne', 'Growth'], responsibilities: 'Lancer l’acquisition en ligne et l’offre payante.', commitment: 'temps_partiel', start: 'trois_mois', remuneration: 'apres_revenus', equity: 'moins_10', contribution: 'non' }] },
    about:
      "Finloop aide des indépendants à reprendre le contrôle sur leur trésorerie avec des indicateurs concrets et des recommandations simples.",
    projectSummary:
      "Le produit progresse bien, mais l'équipe veut maintenant mieux structurer sa roadmap data et la lisibilité des parcours.",
    experienceSummary:
      "La fondatrice a un profil finance et ops, avec une forte sensibilité produit et pédagogie client.",
    quickInfo: [
      { label: 'Secteur', value: 'Finance / SaaS' },
      { label: 'Stade', value: 'Croissance' },
      { label: 'Recherche', value: 'Data / produit / growth' },
      { label: 'Collaboration', value: 'Mission ou CDI' },
    ],
  },
];

export const MA_LISTINGS: MaListingData[] = [
  {
    id: 'MA-001',
    sector: 'E-commerce',
    activityKind: 'ecommerce' as ActivityKind,
    sectorMetrics: { orders_per_month: 950, average_basket: 31, repeat_customers_pct: 42 } as SectorMetrics,
    region: 'Île-de-France',
    type: 'Cession',
    revenue: '280 k€/an',
    margin: '22 %',
    age: '7 ans',
    reason: 'Retraite du dirigeant',
    priceMin: '350 k€',
    priceMax: '420 k€',
    title: 'Boutique en ligne de produits bio',
    verified: true,
    verifiedAt: '2026-12-02T10:00:00Z',
    verifiedChecks: ['chiffre_affaires', 'marge', 'anciennete'] as VerifiedCheck[],
    featured: true,
    summary: 'Boutique en ligne de produits bio avec une base clients fidèle et une marque bien installée',
    description:
      "L'activité repose sur une marque reconnue sur sa niche, une acquisition maîtrisée et une logistique déjà structurée. Le repreneur récupère une base clients récurrente, des process documentés et une activité rentable immédiatement exploitable.",
    highlights: ['Marque établie', 'Base clients fidèle', 'Opérations déjà structurées'],
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 300000 }, { year: 2024, revenue: 295000 }],
    includedAssets: ['site', 'domaine', 'marque', 'stock', 'clients', 'reseaux'],
    acquisitionChannels: ['seo', 'reseaux', 'email'],
    teamSize: 1,
    ownerHoursPerWeek: 30,
  },
  {
    id: 'MA-002',
    featured: true,
    sector: 'SaaS et logiciel',
    activityKind: 'abonnement' as ActivityKind,
    sectorMetrics: { mrr: 37000, active_customers: 120, churn_pct: 1.5 } as SectorMetrics,
    region: 'Auvergne-Rhône-Alpes',
    type: 'Parts sociales',
    revenue: '450 k€/an',
    margin: '35 %',
    age: '4 ans',
    reason: 'Pivot vers un nouveau projet',
    priceMin: '800 k€',
    priceMax: '1,2 M€',
    title: 'Logiciel B2B avec 120 clients récurrents',
    verified: true,
    verifiedAt: '2026-12-02T10:00:00Z',
    verifiedChecks: ['chiffre_affaires', 'marge', 'anciennete'] as VerifiedCheck[],
    summary: 'Plateforme B2B SaaS avec 120 clients récurrents et une croissance stable',
    description:
      "L'entreprise commercialise un produit B2B SaaS sur abonnement avec une base clients récurrente, un churn contenu et une équipe compacte. Le repreneur bénéficie d'un produit mûr, de revenus récurrents et de leviers de croissance déjà identifiés.",
    highlights: ['120 clients récurrents', 'Produit mûr', 'Croissance stable'],
    // Démo : dossier renforcé (demande gratuite avant le paiement).
    confidentialityMode: 'reinforced' as const,
    revenueYear: 2025,
    revenueHistory: [{ year: 2022, revenue: 210000 }, { year: 2023, revenue: 290000 }, { year: 2024, revenue: 370000 }],
    includedAssets: ['site', 'domaine', 'marque', 'code', 'clients', 'contrats'],
    monthlyVisitors: 18000,
    acquisitionChannels: ['seo', 'email', 'partenariats'],
    teamSize: 3,
    ownerHoursPerWeek: 25,
    growthNotes: "Le produit n'est vendu qu'en France : une version anglaise ouvrirait le marché européen. Aucune publicité payante n'a encore été testée.",
  },
  {
    id: 'MA-003',
    featured: true,
    sector: 'Restauration et hôtellerie',
    activityKind: 'restauration' as ActivityKind,
    sectorMetrics: { daily_covers: 85, licence: 'licence_iv', lease_years_left: 7, surface_m2: 140, monthly_rent: 3200, average_basket: 26 } as SectorMetrics,
    region: "Provence-Alpes-Côte d’Azur",
    type: 'Fonds de commerce',
    revenue: '320 k€/an',
    margin: '18 %',
    age: '12 ans',
    reason: 'Reconversion professionnelle',
    priceMin: '280 k€',
    priceMax: '350 k€',
    title: 'Restaurant avec emplacement premium',
    summary: 'Restaurant établi avec emplacement premium et clientèle régulière',
    description:
      "L'établissement bénéficie d'une excellente visibilité locale, d'une clientèle régulière et d'une équipe autonome. Le positionnement est clair et la reprise peut se faire avec une continuité d'exploitation rapide",
    highlights: ['Emplacement premium', 'Clientèle régulière', 'Équipe autonome'],
  },
  {
    id: 'MA-004',
    sector: 'Services aux entreprises',
    activityKind: 'services' as ActivityKind,
    sectorMetrics: { contract_revenue_pct: 70, top_client_pct: 18, recurring_clients_pct: 80 } as SectorMetrics,
    region: 'Nouvelle-Aquitaine',
    type: 'Cession',
    revenue: '180 k€/an',
    margin: '28 %',
    age: '5 ans',
    reason: "Déménagement à l'étranger",
    priceMin: '200 k€',
    priceMax: '280 k€',
    title: 'Cabinet de conseil RH',
    summary: 'Agence de consulting RH avec contrats récurrents et très bonne réputation',
    description:
      "L'activité s'appuie sur un portefeuille récurrent et une forte recommandation client. Le positionnement est bien identifié et l'entreprise peut intéresser un repreneur opérateur ou un acteur qui veut compléter son offre",
    highlights: ['Contrats récurrents', 'Bonne réputation', 'Positionnement clair'],
  },
  {
    id: 'MA-005',
    sector: 'E-commerce',
    activityKind: 'ecommerce' as ActivityKind,
    sectorMetrics: { orders_per_month: 1400, average_basket: 46 } as SectorMetrics,
    region: 'Occitanie',
    type: 'Parts sociales',
    revenue: '520 k€/an',
    margin: '25 %',
    age: '6 ans',
    reason: 'Focus sur activité principale',
    priceMin: '650 k€',
    priceMax: '780 k€',
    title: 'Place de marché de niche',
    summary: 'Marketplace niche avec forte notoriété et automatisation avancée',
    description:
      "La société a construit une belle notoriété sur un segment spécialisé et opère avec un niveau d'automatisation élevé. Les fondamentaux sont sains et l'acquéreur peut accélérer via développement commercial ou extension d'offre.",
    highlights: ['Notoriété forte', 'Automatisation avancée', 'Potentiel d’extension'],
  },
  {
    id: 'MA-006',
    sector: 'Commerce et distribution',
    activityKind: 'commerce' as ActivityKind,
    sectorMetrics: { lease_years_left: 6, surface_m2: 95, monthly_rent: 2100 } as SectorMetrics,
    region: 'Hauts-de-France',
    type: 'Fonds de commerce',
    revenue: '380 k€/an',
    margin: '20 %',
    age: '15 ans',
    reason: 'Retraite anticipée',
    priceMin: '420 k€',
    priceMax: '520 k€',
    title: 'Boutique avec local en propriété',
    summary: 'Boutique physique avec local commercial en propriété et équipe déjà formée',
    description:
      "Le commerce profite d'un ancrage local fort, d'une activité stable et d'un local bien situé. La reprise est facilitée par une organisation rodée et une équipe qui connaît bien le fonctionnement quotidien",
    highlights: ['Local bien situé', 'Équipe formée', 'Activité stable'],
  },
  {
    id: 'MA-007',
    featured: true,
    sector: 'Métiers de bouche',
    activityKind: 'commerce' as ActivityKind,
    sectorMetrics: { lease_years_left: 8, surface_m2: 120, monthly_rent: 1900, average_basket: 9 } as SectorMetrics,
    region: 'Bretagne',
    type: 'Fonds de commerce',
    revenue: '520 k€/an',
    margin: '14 %',
    age: '18 ans',
    reason: 'Retraite du dirigeant',
    priceMin: '380 k€',
    priceMax: '450 k€',
    title: 'Boulangerie-pâtisserie de quartier',
    summary: 'Boulangerie-pâtisserie de centre-ville avec clientèle fidèle et équipe de six personnes',
    description:
      "La boutique est installée depuis 18 ans dans une rue commerçante. Le laboratoire est équipé, l'équipe est formée et le dirigeant accompagne la reprise pendant trois mois",
    highlights: ['Clientèle fidèle', 'Laboratoire équipé', 'Accompagnement à la reprise'],
  },
  {
    id: 'MA-008',
    featured: true,
    sector: 'Artisanat et bâtiment',
    activityKind: 'artisanat' as ActivityKind,
    sectorMetrics: { order_book_months: 5, recurring_clients_pct: 55, top_client_pct: 12 } as SectorMetrics,
    region: 'Nouvelle-Aquitaine',
    type: 'Parts sociales',
    revenue: '410 k€/an',
    margin: '16 %',
    age: '22 ans',
    reason: 'Retraite du dirigeant',
    priceMin: '220 k€',
    priceMax: '300 k€',
    title: 'Atelier de menuiserie sur mesure',
    summary: "Menuiserie sur mesure pour particuliers et architectes, carnet de commandes de six mois",
    description:
      "L'atelier fabrique cuisines, escaliers et agencements sur mesure. Les machines sont récentes et le carnet de commandes couvre six mois d'activité",
    highlights: ['Carnet de commandes plein', 'Machines récentes', 'Réseau d’architectes'],
  },
  {
    id: 'MA-009',
    featured: true,
    sector: 'SaaS et logiciel',
    activityKind: 'abonnement' as ActivityKind,
    sectorMetrics: { mrr: 21000, active_customers: 340, churn_pct: 2 } as SectorMetrics,
    region: 'Île-de-France',
    type: 'Parts sociales',
    revenue: '620 k€/an',
    margin: '30 %',
    age: '8 ans',
    reason: 'Nouveau projet des fondateurs',
    priceMin: '1,3 M€',
    priceMax: '1,8 M€',
    title: 'Logiciel de gestion pour professionnels',
    summary: 'Logiciel de gestion par abonnement pour artisans et TPE, 900 clients actifs',
    description:
      "Le logiciel couvre devis, factures et planning. Les revenus sont récurrents, le support est organisé et la feuille de route des douze prochains mois est écrite",
    highlights: ['900 clients actifs', 'Revenus récurrents', 'Support organisé'],
  },
  {
    id: 'MA-010',
    sector: 'Services aux entreprises',
    activityKind: 'services' as ActivityKind,
    sectorMetrics: { contract_revenue_pct: 60, top_client_pct: 22 } as SectorMetrics,
    region: 'Pays de la Loire',
    type: 'Cession',
    revenue: '690 k€/an',
    margin: '24 %',
    age: '11 ans',
    reason: 'Départ à l’étranger',
    priceMin: '780 k€',
    priceMax: '950 k€',
    title: 'Cabinet de services B2B',
    summary: 'Cabinet de services administratifs externalisés pour PME, contrats annuels',
    description:
      "Le cabinet gère la paie et l'administratif de 140 PME sous contrat annuel. L'équipe est autonome et les process sont documentés",
    highlights: ['140 PME sous contrat', 'Équipe autonome', 'Process documentés'],
  },
].map((listing, index) => ({
  // Mode démo uniquement : date de publication relative et cédant fictif pour le bouton de contact.
  ...listing,
  publishedAt: new Date(Date.now() - (index * 5 + 1) * 86_400_000).toISOString(),
  ownerId: 'demo-seller',
}));

export function findMarketplaceProfileById(profileId: string): MarketplaceProfile | undefined {
  return MARKETPLACE_PROFILES.find(profile => profile.id === profileId);
}

export function findMaListingById(listingId: string): MaListingData | undefined {
  return MA_LISTINGS.find(listing => listing.id === listingId);
}
