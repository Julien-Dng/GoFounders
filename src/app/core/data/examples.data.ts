import { MaListingData } from './mock-platform.data';
import { FEATURES } from '../config/features';
import type { MaListingAnalysis } from '../services/ai.service';
import type { ShowcaseEntry } from '../services/showcase.service';

// Exemples du lancement : fiches fictives, toujours signalées « Exemple », écrites dans le site et jamais dans Supabase.
// Elles n'ont donc ni compte, ni paiement, ni messagerie. Une catégorie perd ses exemples dès qu'elle a
// EXAMPLES_UNTIL vraies fiches. Règles : aucune personne inventée (profils types sans nom ni photo), jamais « Vendue »,
// « En vedette » ni « Justificatifs contrôlés », aucun témoignage.

export const EXAMPLES_UNTIL = 6;

export function showExamples(realCount: number): boolean {
  return FEATURES.examples && realCount < EXAMPLES_UNTIL;
}

// L'annonce dont le dossier complet se lit gratuitement (/exemples/entreprise/…).
export const DEMO_DOSSIER_ID = 'exemple-boulangerie-locale';
export const DEMO_DOSSIER_PATH = `/exemples/entreprise/${DEMO_DOSSIER_ID}`;

const listing = (data: Omit<MaListingData, 'example' | 'reason' | 'description' | 'highlights'> & Partial<MaListingData>): MaListingData => ({
  reason: '',
  description: '',
  highlights: [],
  ...data,
  example: true,
});

// Le choix de la photo d'illustration dépend de l'identifiant (core/ma/listing-cover.ts) : ils sont choisis pour qu'elle corresponde.
export const EXAMPLE_LISTINGS: ReadonlyArray<MaListingData> = [
  listing({
    id: DEMO_DOSSIER_ID,
    title: 'Boulangerie-pâtisserie de quartier',
    sector: 'Métiers de bouche',
    activityKind: 'commerce',
    sectorMetrics: { lease_years_left: 7, surface_m2: 140, monthly_rent: 1650, average_basket: 7 },
    region: 'Nouvelle-Aquitaine',
    type: 'Fonds de commerce',
    revenue: '420 k€/an',
    margin: '14 %',
    age: '12 ans',
    priceMin: '320 k€',
    priceMax: '360 k€',
    summary: 'Boulangerie-pâtisserie installée dans un quartier résidentiel, avec une clientèle d’habitués et un fournil rénové il y a quatre ans',
    revenueYear: 2025,
    revenueHistory: [{ year: 2022, revenue: 372000 }, { year: 2023, revenue: 391000 }, { year: 2024, revenue: 405000 }],
    includedAssets: ['clients', 'marque', 'locaux', 'materiel', 'equipe', 'contrats'],
    acquisitionChannels: ['emplacement', 'bouche_a_oreille'],
    teamSize: 4,
    ownerHoursPerWeek: 55,
    description:
      'La boutique est ouverte six jours sur sept, de 7 h à 19 h 30. Le pain représente environ la moitié des ventes, la pâtisserie un quart, et le midi (sandwichs, quiches, salades) le reste.\n\nDeux boulangers et deux personnes à la vente travaillent à temps plein. Le second boulanger sait tenir seul la production et souhaite rester. Le dirigeant s’occupe des achats, des plannings et d’une partie du fournil.\n\nLe four, la chambre de pousse et la vitrine réfrigérée ont été remplacés en 2022. Un pétrin est à prévoir dans les deux ans.',
    highlights: ['Équipe autonome qui reste en place', 'Bail renouvelé, 7 ans restants', 'Fournil rénové en 2022', 'Aucun client ne pèse plus de 5 % des ventes'],
    reason: 'Le dirigeant part à la retraite. Il propose de rester deux mois pour transmettre les recettes, présenter les fournisseurs et accompagner l’équipe.',
    growthNotes: 'La boutique est fermée le lundi, alors que le marché voisin se tient ce jour-là. Aucune commande en ligne n’est proposée, et deux entreprises proches ont demandé des plateaux pour le midi sans qu’une offre existe.',
  }),
  listing({
    id: 'exemple-restaurant-locale',
    title: 'Restaurant de cuisine du marché, 45 couverts',
    sector: 'Restauration et hôtellerie',
    activityKind: 'restauration',
    sectorMetrics: { daily_covers: 62, lease_years_left: 5, surface_m2: 120, average_basket: 29, licence: 'restauration' },
    region: 'Occitanie',
    type: 'Fonds de commerce',
    revenue: '510 k€/an',
    margin: '11 %',
    age: '8 ans',
    priceMin: '280 k€',
    priceMax: '330 k€',
    summary: 'Restaurant de centre-ville ouvert midi et soir, carte courte renouvelée chaque semaine et terrasse de vingt places',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 465000 }, { year: 2024, revenue: 490000 }],
    includedAssets: ['marque', 'locaux', 'materiel', 'equipe', 'licences'],
    teamSize: 6,
    ownerHoursPerWeek: 50,
  }),
  listing({
    id: 'exemple-boutique-velo',
    title: 'Boutique en ligne d’accessoires pour vélo',
    sector: 'E-commerce',
    activityKind: 'ecommerce',
    sectorMetrics: { orders_per_month: 780, average_basket: 41, repeat_customers_pct: 34 },
    region: 'Pays de la Loire',
    type: 'Cession',
    revenue: '385 k€/an',
    margin: '17 %',
    age: '5 ans',
    priceMin: '190 k€',
    priceMax: '230 k€',
    summary: 'Site spécialisé dans l’équipement du quotidien à vélo, avec une logistique confiée à un prestataire et un catalogue de 240 références',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 310000 }, { year: 2024, revenue: 352000 }],
    includedAssets: ['site', 'domaine', 'marque', 'stock', 'clients', 'reseaux'],
    monthlyVisitors: 26000,
    teamSize: 1,
    ownerHoursPerWeek: 30,
  }),
  listing({
    id: 'exemple-logiciel-planning-quartier',
    title: 'Logiciel de planning pour les associations sportives',
    sector: 'SaaS et logiciel',
    activityKind: 'abonnement',
    sectorMetrics: { mrr: 14500, active_customers: 310, churn_pct: 1.2 },
    region: 'Île-de-France',
    type: 'Parts sociales',
    revenue: '174 k€/an',
    margin: '38 %',
    age: '6 ans',
    priceMin: '420 k€',
    priceMax: '500 k€',
    summary: 'Logiciel par abonnement utilisé par 310 associations pour gérer leurs créneaux, leurs adhérents et leurs salles',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 121000 }, { year: 2024, revenue: 148000 }],
    includedAssets: ['site', 'domaine', 'marque', 'code', 'clients'],
    teamSize: 2,
    ownerHoursPerWeek: 35,
  }),
  listing({
    id: 'exemple-metallerie-region',
    title: 'Atelier de métallerie et serrurerie',
    sector: 'Artisanat et bâtiment',
    activityKind: 'artisanat',
    sectorMetrics: { order_book_months: 5, recurring_clients_pct: 45, top_client_pct: 12 },
    region: 'Auvergne-Rhône-Alpes',
    type: 'Parts sociales',
    revenue: '890 k€/an',
    margin: '10 %',
    age: '18 ans',
    priceMin: '450 k€',
    priceMax: '520 k€',
    summary: 'Escaliers, garde-corps et portails sur mesure pour les particuliers et les syndics, avec une équipe stable et cinq mois de commandes',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 815000 }, { year: 2024, revenue: 862000 }],
    includedAssets: ['clients', 'materiel', 'vehicules', 'equipe', 'contrats'],
    teamSize: 7,
    ownerHoursPerWeek: 45,
  }),
  listing({
    id: 'exemple-usinage-region',
    title: 'Atelier de mécanique de précision',
    sector: 'Industrie',
    activityKind: 'industrie',
    sectorMetrics: { order_book_months: 4, capacity_use_pct: 72, top_client_pct: 21, surface_m2: 950 },
    region: 'Grand Est',
    type: 'Parts sociales',
    revenue: '1,6 M€/an',
    margin: '9 %',
    age: '24 ans',
    priceMin: '780 k€',
    priceMax: '900 k€',
    summary: 'Usinage de petites séries pour l’agroalimentaire et le matériel médical, six machines à commande numérique entretenues sous contrat',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 1480000 }, { year: 2024, revenue: 1550000 }],
    includedAssets: ['clients', 'materiel', 'equipe', 'locaux', 'contrats'],
    teamSize: 11,
    ownerHoursPerWeek: 45,
  }),
  listing({
    id: 'exemple-nettoyage',
    title: 'Société de nettoyage de bureaux',
    sector: 'Services aux entreprises',
    activityKind: 'services',
    sectorMetrics: { contract_revenue_pct: 88, top_client_pct: 14, recurring_clients_pct: 91 },
    region: 'Hauts-de-France',
    type: 'Parts sociales',
    revenue: '640 k€/an',
    margin: '12 %',
    age: '10 ans',
    priceMin: '340 k€',
    priceMax: '400 k€',
    summary: 'Entretien de bureaux et de cabinets médicaux, 37 contrats annuels renouvelés automatiquement et deux chefs d’équipe en poste',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 575000 }, { year: 2024, revenue: 612000 }],
    includedAssets: ['clients', 'contrats', 'materiel', 'vehicules', 'equipe'],
    teamSize: 16,
    ownerHoursPerWeek: 35,
  }),
  listing({
    id: 'exemple-pret-a-porter',
    title: 'Boutique de prêt-à-porter en centre-ville',
    sector: 'Commerce et distribution',
    activityKind: 'commerce',
    sectorMetrics: { lease_years_left: 6, surface_m2: 75, monthly_rent: 1100, average_basket: 64 },
    region: 'Bretagne',
    type: 'Fonds de commerce',
    revenue: '215 k€/an',
    margin: '15 %',
    age: '9 ans',
    priceMin: '95 k€',
    priceMax: '120 k€',
    summary: 'Boutique en rue piétonne, sélection de marques françaises et clientèle fidèle, avec deux personnes à la vente',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 198000 }, { year: 2024, revenue: 207000 }],
    includedAssets: ['clients', 'locaux', 'materiel', 'equipe', 'stock'],
    teamSize: 2,
    ownerHoursPerWeek: 42,
  }),
  listing({
    id: 'exemple-livraison-ville',
    title: 'Livraison de colis en dernier kilomètre',
    sector: 'Transport et logistique',
    activityKind: 'services',
    sectorMetrics: { contract_revenue_pct: 76, top_client_pct: 33 },
    region: 'Normandie',
    type: 'Parts sociales',
    revenue: '720 k€/an',
    margin: '8 %',
    age: '7 ans',
    priceMin: '230 k€',
    priceMax: '280 k€',
    summary: 'Tournées quotidiennes pour trois donneurs d’ordre, huit utilitaires dont trois électriques et un dépôt loué en périphérie',
    revenueYear: 2025,
    revenueHistory: [{ year: 2023, revenue: 655000 }, { year: 2024, revenue: 690000 }],
    includedAssets: ['contrats', 'vehicules', 'equipe', 'locaux', 'licences'],
    teamSize: 9,
    ownerHoursPerWeek: 45,
  }),
];

// Commentaire du dossier de démonstration, même forme que l'analyse assistée par IA d'un vrai dossier.
export const DEMO_ANALYSIS: MaListingAnalysis = {
  summary: 'Commerce de proximité rentable, porté par une clientèle d’habitués et une équipe qui peut assurer la production sans le dirigeant. Le prix demandé représente un peu moins de six années de bénéfice net.',
  revenue_trend: 'Le chiffre d’affaires progresse chaque année depuis 2022, de 372 k€ à 420 k€. La hausse est régulière, sans à-coup.',
  profitability: 'La marge nette déclarée est de 14 %, soit environ 59 k€ par an. Il reste à vérifier si la rémunération du dirigeant est déjà comprise.',
  strengths: ['Équipe de quatre personnes qui reste en place', 'Bail sécurisé pour sept ans', 'Matériel principal récent', 'Deux mois de transmission proposés'],
  risks: ['Dirigeant présent 55 heures par semaine : un remplacement aurait un coût', 'Pétrin à remplacer dans les deux ans', 'Marge sensible au prix de la farine et de l’énergie'],
  client_dependency: 'Aucun client ne pèse plus de 5 % des ventes : le risque est faible. L’activité dépend surtout de l’emplacement.',
  questions: ['La rémunération du dirigeant est-elle comprise dans la marge ?', 'Quels sont les contrats d’énergie en cours et leur échéance ?', 'Le bail permet-il d’ouvrir le lundi et d’installer une terrasse ?', 'Quel est le montant estimé du nouveau pétrin ?'],
  missing_info: ['Détail des charges de personnel', 'Montant des emprunts en cours'],
};

interface ExampleMember extends ShowcaseEntry {
  example: true;
  // Fiche : paragraphes courts et repères, mêmes rubriques qu'une vraie fiche.
  about: string;
  aside: ReadonlyArray<{ label: string; value: string }>;
}

export interface ExampleProject extends ExampleMember {
  kind: 'project';
  progress: string;
  roles: ReadonlyArray<{ role: string; skills: string[]; mission: string }>;
}

export interface ExampleAssociate extends ExampleMember {
  kind: 'talent';
  wanted: string;
}

// Logos inventés des projets d'exemple (SVG simples), sans ressemblance avec une marque existante.
const exampleLogo = (background: string, mark: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${background}"/>${mark}</svg>`)}`;
const EXAMPLE_LOGOS = {
  repas: exampleLogo('#E4572E', '<path d="M21 13h22v7H21z" fill="#FFD9A8"/><path d="M19 23h26a3 3 0 0 1 3 3v19a7 7 0 0 1-7 7H23a7 7 0 0 1-7-7V26a3 3 0 0 1 3-3z" fill="#fff"/><path d="M32 46c-7-3-8-10-7-15 6 0 9 4 7 15zm0 0c0-7 3-10 8-10 0 6-3 9-8 10z" fill="#E4572E"/>'),
  carnet: exampleLogo('#0F766E', '<ellipse cx="17.5" cy="29" rx="5" ry="6.5" fill="#CCFBF1"/><ellipse cx="27" cy="19" rx="5" ry="7" fill="#CCFBF1"/><ellipse cx="38" cy="19" rx="5" ry="7" fill="#CCFBF1"/><ellipse cx="47" cy="29" rx="5" ry="6.5" fill="#CCFBF1"/><path d="M32 30c8 0 14 8 14 14 0 5-4 7-7 7-3 0-4-1-7-1s-4 1-7 1c-3 0-7-2-7-7 0-6 6-14 14-14z" fill="#fff"/><path d="M32 36v10M27 41h10" stroke="#0F766E" stroke-width="3.5" stroke-linecap="round"/>'),
  chantier: exampleLogo('#FACC15', '<path d="M12 38h18v11H12zM34 38h18v11H34zM23 24h18v11H23z" fill="#1F2937"/><path d="M14 27a19 19 0 0 1 30-9" fill="none" stroke="#1F2937" stroke-width="4" stroke-linecap="round"/><path d="M46 9v11H35z" fill="#1F2937"/>'),
  atelier: exampleLogo('#1E3A8A', '<path d="M10 22h27v23H10zM39 29h8l7 8v8H39z" fill="#fff"/><circle cx="21" cy="46" r="6" fill="#1E3A8A" stroke="#F9A8D4" stroke-width="4"/><circle cx="45" cy="46" r="6" fill="#1E3A8A" stroke="#F9A8D4" stroke-width="4"/><path d="M26 25l-7 9h6l-3 7 8-10h-6z" fill="#DB2777"/>'),
  formation: exampleLogo('#6D28D9', '<rect x="11" y="16" width="42" height="28" rx="6" fill="#fff"/><path d="M28 23v14l12-7z" fill="#6D28D9"/><path d="M15 51h34" stroke="#C4B5FD" stroke-width="4" stroke-linecap="round"/><path d="M15 51h15" stroke="#FDE68A" stroke-width="4" stroke-linecap="round"/>'),
  facture: exampleLogo('#ECFDF5', '<path d="M17 11h24a4 4 0 0 1 4 4v38l-6-4-5 4-5-4-5 4-5-4-6 4V15a4 4 0 0 1 4-4z" fill="#047857"/><path d="M21 22h16M21 30h9" stroke="#A7F3D0" stroke-width="3.5" stroke-linecap="round"/><circle cx="45" cy="38" r="11" fill="#F59E0B" stroke="#ECFDF5" stroke-width="3"/><path d="M40 38l4 4 7-8" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'),
} as const;

const project = (data: Pick<ExampleProject, 'profile_id' | 'photo_url' | 'title' | 'sector' | 'stage' | 'tagline' | 'about' | 'progress' | 'roles' | 'aside'>): ExampleProject => ({
  kind: 'project',
  example: true,
  availability: null,
  nda_required: false,
  open_to_equity: true,
  updated_at: '',
  skills: [...new Set(data.roles.flatMap(role => role.skills))],
  looking_for: data.roles.map(role => role.role),
  ...data,
});

const associate = (data: Pick<ExampleAssociate, 'profile_id' | 'title' | 'skills' | 'availability' | 'about' | 'wanted' | 'aside'>): ExampleAssociate => ({
  kind: 'talent',
  example: true,
  sector: null,
  stage: null,
  looking_for: null,
  nda_required: null,
  open_to_equity: null,
  short_name: 'Profil type',
  updated_at: '',
  ...data,
});

export const EXAMPLE_PROJECTS: ReadonlyArray<ExampleProject> = [
  project({
    profile_id: 'exemple-projet-repas',
    photo_url: EXAMPLE_LOGOS.repas,
    title: 'Repas partagés au bureau',
    sector: 'Restauration et hôtellerie',
    stage: 'mvp',
    tagline: 'Des repas de saison livrés en bocaux consignés aux petites entreprises',
    about: 'Les entreprises de moins de cinquante salariés n’ont pas de cantine, et leurs équipes déjeunent souvent d’un plat emballé. Le projet leur livre chaque matin des repas préparés par des cuisines locales, dans des bocaux repris le lendemain. L’entreprise paie un abonnement par salarié, les cuisines gagnent un revenu régulier et rien ne part à la poubelle.',
    progress: 'Un pilote tourne avec quatre entreprises et une cuisine partenaire. La prochaine étape : ouvrir une deuxième ville.',
    roles: [
      { role: 'Associé opérations', skills: ['Logistique', 'Gestion de production', 'Hygiène alimentaire'], mission: 'Organiser les tournées et choisir les cuisines partenaires' },
      { role: 'Associé commercial', skills: ['Vente B2B', 'Négociation'], mission: 'Signer les vingt premières entreprises clientes' },
    ],
    aside: [{ label: 'Engagement', value: 'Temps partiel, puis temps plein' }, { label: 'Démarrage', value: 'Dans les 3 mois' }, { label: 'Place au capital', value: 'De 10 à 25 %' }, { label: 'Rémunération', value: 'Après les premiers revenus' }],
  }),
  project({
    profile_id: 'exemple-projet-carnet',
    photo_url: EXAMPLE_LOGOS.carnet,
    title: 'Carnet de santé animal',
    sector: 'Santé et bien-être',
    stage: 'idea',
    tagline: 'Le suivi des vaccins et des soins, partagé entre le vétérinaire et la famille',
    about: 'Le carnet papier se perd et les rappels de vaccins passent à la trappe. L’application rassemble les vaccins, les ordonnances et les rendez-vous d’un animal, lisibles par toute la famille et par la clinique. Elle serait gratuite pour les propriétaires et vendue sur abonnement aux vétérinaires, qui gagneraient du temps sur les rappels.',
    progress: 'Douze entretiens menés avec des cliniques et une première maquette. La prochaine étape : un prototype testé par trois cliniques.',
    roles: [
      { role: 'Associé technique', skills: ['Développement mobile', 'API', 'Sécurité des données'], mission: 'Construire le prototype et choisir les outils' },
    ],
    aside: [{ label: 'Engagement', value: 'Temps partiel' }, { label: 'Démarrage', value: 'Dès que possible' }, { label: 'Place au capital', value: 'De 25 à 50 %' }, { label: 'Rémunération', value: 'À définir ensemble' }],
  }),
  project({
    profile_id: 'exemple-projet-chantier',
    photo_url: EXAMPLE_LOGOS.chantier,
    title: 'Matériaux de chantier réemployés',
    sector: 'Environnement et impact',
    stage: 'growth',
    tagline: 'Une place de marché locale pour les matériaux neufs restés sur les chantiers',
    about: 'Chaque chantier laisse des carreaux, des portes ou de l’isolant jamais posés, qui finissent souvent à la benne. Le projet les récupère, les trie dans un dépôt et les revend aux artisans du coin à prix réduit. Les entreprises du bâtiment économisent le coût de la benne, et le projet se rémunère sur chaque vente.',
    progress: 'Un dépôt ouvert et soixante artisans clients. La prochaine étape : signer avec des entreprises générales du bâtiment.',
    roles: [
      { role: 'Associé commercial', skills: ['Vente B2B', 'Réseau bâtiment', 'Négociation'], mission: 'Développer les partenariats avec les entreprises du bâtiment' },
      { role: 'Associé investisseur', skills: [], mission: 'Apporter un financement et prendre part aux décisions importantes' },
    ],
    aside: [{ label: 'Engagement', value: 'Temps plein pour le rôle commercial' }, { label: 'Démarrage', value: 'Dans les 3 mois' }, { label: 'Place au capital', value: 'Répartition à discuter' }, { label: 'Apport', value: 'Souhaité pour l’associé investisseur' }],
  }),
  project({
    profile_id: 'exemple-projet-atelier',
    photo_url: EXAMPLE_LOGOS.atelier,
    title: 'Ateliers de réparation mobiles',
    sector: 'Commerce et distribution',
    stage: 'mvp',
    tagline: 'Un camion-atelier qui répare le petit électroménager sur les marchés',
    about: 'Faute de réparateur à proximité, un petit appareil en panne est presque toujours jeté. Le camion s’installe chaque jour dans une commune différente et répare sur place grille-pain, aspirateurs et machines à café. Le client paie un forfait annoncé à l’avance et repart avec son appareil dans la matinée.',
    progress: 'Trois mois de test sur deux marchés, environ quinze réparations par jour. La prochaine étape : un second camion.',
    roles: [
      { role: 'Associé opérations', skills: ['Gestion d’équipe', 'Achats', 'Planification'], mission: 'Recruter les réparateurs et organiser les tournées' },
      { role: 'Associé finance', skills: ['Prévisionnel', 'Trésorerie'], mission: 'Construire le budget du second camion' },
    ],
    aside: [{ label: 'Engagement', value: 'Temps partiel' }, { label: 'Démarrage', value: 'Dans les 6 mois' }, { label: 'Place au capital', value: 'De 10 à 25 %' }, { label: 'Rémunération', value: 'Après les premiers revenus' }],
  }),
  project({
    profile_id: 'exemple-projet-formation',
    photo_url: EXAMPLE_LOGOS.formation,
    title: 'Gestes métiers en vidéo',
    sector: 'Éducation et formation',
    stage: 'idea',
    tagline: 'Des vidéos courtes pour transmettre les gestes des artisans qui partent à la retraite',
    about: 'Beaucoup d’artisans partent à la retraite sans avoir pu transmettre leur savoir-faire. Chaque vidéo de cinq minutes montre un geste précis, filmé de près et expliqué par l’artisan lui-même. Les centres de formation s’abonneraient au catalogue, les apprentis le consulteraient sur leur téléphone et chaque artisan filmé toucherait une part des revenus.',
    progress: 'Six vidéos tournées et un centre de formation intéressé. La prochaine étape : un catalogue de trente gestes.',
    roles: [
      { role: 'Associé produit', skills: ['Pédagogie', 'Conception produit', 'Vidéo'], mission: 'Définir le catalogue et le format des leçons' },
      { role: 'Associé marketing', skills: ['Réseaux sociaux', 'Partenariats'], mission: 'Faire connaître le catalogue aux centres de formation' },
    ],
    aside: [{ label: 'Engagement', value: 'Quelques heures par semaine' }, { label: 'Démarrage', value: 'À convenir' }, { label: 'Place au capital', value: 'De 25 à 50 %' }, { label: 'Rémunération', value: 'Pas de rémunération au départ' }],
  }),
  project({
    profile_id: 'exemple-projet-facture',
    photo_url: EXAMPLE_LOGOS.facture,
    title: 'Relances de factures pour artisans',
    sector: 'SaaS et logiciel',
    stage: 'established',
    tagline: 'Un outil simple qui relance les factures impayées à la place de l’artisan',
    about: 'Un artisan passe ses soirées à courir après ses factures, ou renonce à les réclamer. Il importe ses factures, l’outil envoie les relances au bon moment, avec un ton adapté, et signale celles qui demandent un appel. L’abonnement mensuel est sans engagement et s’adresse aux entreprises de un à dix salariés.',
    progress: 'Environ cent abonnés payants et une croissance régulière. La prochaine étape : se connecter aux logiciels de comptabilité.',
    roles: [
      { role: 'Associé technique', skills: ['Développement web', 'API', 'Architecture'], mission: 'Prendre en main la partie technique et les connexions' },
    ],
    aside: [{ label: 'Engagement', value: 'Temps plein' }, { label: 'Démarrage', value: 'Dans les 3 mois' }, { label: 'Place au capital', value: 'De 10 à 25 %' }, { label: 'Rémunération', value: 'Dès le départ' }],
  }),
];

export const EXAMPLE_ASSOCIATES: ReadonlyArray<ExampleAssociate> = [
  associate({
    profile_id: 'exemple-associe-web',
    title: 'Développement web et mobile',
    skills: ['Développement web', 'API', 'Architecture', 'Mobile'],
    availability: '2 jours par semaine',
    about: 'Dix ans d’expérience en développement, du prototype à la mise en production. Sait choisir des outils simples et livrer une première version en quelques semaines.',
    wanted: 'Un projet avec un problème clair et des premiers utilisateurs déjà identifiés.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé technique' }, { label: 'Secteurs', value: 'SaaS et logiciel, Santé et bien-être' }, { label: 'Mobilité', value: 'À distance' }, { label: 'Apport', value: 'Non' }],
  }),
  associate({
    profile_id: 'exemple-associe-commercial',
    title: 'Direction commerciale',
    skills: ['Vente B2B', 'Négociation', 'Recrutement commercial'],
    availability: 'Temps plein',
    about: 'A construit deux équipes de vente dans les services aux entreprises. À l’aise pour signer les premiers clients soi-même, puis pour former une équipe.',
    wanted: 'Une offre déjà testée, à vendre à des entreprises, avec une vraie place au capital.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé commercial' }, { label: 'Secteurs', value: 'Services aux entreprises, Industrie' }, { label: 'Mobilité', value: 'Sur place et à distance' }, { label: 'Apport', value: 'À discuter' }],
  }),
  associate({
    profile_id: 'exemple-associe-investisseur',
    title: 'Associé investisseur',
    skills: [],
    availability: 'Quelques heures par mois',
    about: 'A cédé son entreprise de services et souhaite accompagner un nouveau projet avec un financement, son réseau et un regard extérieur.',
    wanted: 'Une équipe déjà formée, avec une activité lancée, qui cherche un associé présent sur les décisions importantes.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé investisseur' }, { label: 'Implication', value: 'Participer aux décisions importantes' }, { label: 'Secteurs', value: 'Industrie, Environnement et impact' }, { label: 'Apport', value: 'Prêt à investir' }],
  }),
  associate({
    profile_id: 'exemple-associe-finance',
    title: 'Finance et gestion',
    skills: ['Prévisionnel', 'Trésorerie', 'Contrôle de gestion'],
    availability: '1 jour par semaine',
    about: 'Quinze ans de gestion en petites et moyennes entreprises : budgets, tableaux de bord et échanges avec les banques.',
    wanted: 'Un projet de commerce ou d’artisanat qui veut structurer ses chiffres avant de grandir.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé finance' }, { label: 'Secteurs', value: 'Commerce et distribution, Artisanat et bâtiment' }, { label: 'Mobilité', value: 'À distance' }, { label: 'Apport', value: 'À discuter' }],
  }),
  associate({
    profile_id: 'exemple-associe-design',
    title: 'Design et expérience utilisateur',
    skills: ['Design d’interface', 'Recherche utilisateur', 'Identité visuelle'],
    availability: '3 jours par semaine',
    about: 'Conçoit des applications et des sites faciles à prendre en main, en partant d’entretiens avec les futurs utilisateurs.',
    wanted: 'Un produit destiné au grand public, encore au début, où l’expérience fait la différence.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé produit' }, { label: 'Secteurs', value: 'E-commerce, Éducation et formation' }, { label: 'Mobilité', value: 'Sur place et à distance' }, { label: 'Apport', value: 'Non' }],
  }),
  associate({
    profile_id: 'exemple-associe-marketing',
    title: 'Marketing et communication',
    skills: ['Référencement naturel', 'Réseaux sociaux', 'Rédaction'],
    availability: '2 jours par semaine',
    about: 'A lancé plusieurs marques en ligne avec de petits budgets, en misant sur le contenu et les partenariats.',
    wanted: 'Une marque avec une histoire à raconter et un produit déjà disponible.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé marketing' }, { label: 'Secteurs', value: 'E-commerce, Restauration et hôtellerie' }, { label: 'Mobilité', value: 'À distance' }, { label: 'Apport', value: 'Non' }],
  }),
  associate({
    profile_id: 'exemple-associe-operations',
    title: 'Opérations et logistique',
    skills: ['Logistique', 'Achats', 'Gestion d’équipe'],
    availability: 'Temps plein dans 3 mois',
    about: 'A dirigé un entrepôt de trente personnes et sait organiser des tournées, des stocks et des plannings.',
    wanted: 'Une activité de terrain qui grandit et a besoin d’être mieux organisée.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé opérations' }, { label: 'Secteurs', value: 'E-commerce, Restauration et hôtellerie' }, { label: 'Mobilité', value: 'Sur place' }, { label: 'Apport', value: 'À discuter' }],
  }),
  associate({
    profile_id: 'exemple-associe-batiment',
    title: 'Expertise du bâtiment',
    skills: ['Conduite de travaux', 'Chiffrage', 'Réseau bâtiment'],
    availability: '1 jour par semaine',
    about: 'Vingt ans de conduite de travaux, un réseau d’artisans et une bonne connaissance des normes de la rénovation énergétique.',
    wanted: 'Un projet lié à la rénovation ou aux matériaux, qui a besoin d’une caution métier.',
    aside: [{ label: 'Rôle souhaité', value: 'Expert métier' }, { label: 'Secteurs', value: 'Artisanat et bâtiment, Environnement et impact' }, { label: 'Mobilité', value: 'Sur place et à distance' }, { label: 'Apport', value: 'Non' }],
  }),
  associate({
    profile_id: 'exemple-associe-produit',
    title: 'Gestion de produit numérique',
    skills: ['Conception produit', 'Priorisation', 'Analyse de données'],
    availability: 'Soirs et week-ends',
    about: 'Responsable de produits par abonnement, habitué à transformer des retours d’utilisateurs en améliorations concrètes.',
    wanted: 'Un logiciel utile à un métier précis, avec une personne technique déjà dans l’équipe.',
    aside: [{ label: 'Rôle souhaité', value: 'Associé produit' }, { label: 'Secteurs', value: 'SaaS et logiciel, Finance et assurance' }, { label: 'Mobilité', value: 'À distance' }, { label: 'Apport', value: 'Non' }],
  }),
];

export const EXAMPLE_ENTRIES: ReadonlyArray<ExampleProject | ExampleAssociate> = [...EXAMPLE_ASSOCIATES, ...EXAMPLE_PROJECTS];

export function exampleEntryPath(entry: ShowcaseEntry): string {
  return `/exemples/${entry.kind === 'project' ? 'projet' : 'associe'}/${entry.profile_id}`;
}
