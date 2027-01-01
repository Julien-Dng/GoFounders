import { normalize } from '../matching/compatibility';

// Domaines de compétences : filtre « Domaine » de /recherche et de /associes, et compétences proposées à la saisie.
// Les compétences restent libres (une saisie hors liste est acceptée). Le domaine n'est pas enregistré : il est déduit
// des compétences, de l'intitulé et du rôle. Une fiche peut en avoir plusieurs ; aucune correspondance → « Autres métiers ».

interface SkillDomain {
  label: string;
  // Mots reconnus, sans accents ni majuscules (normalize) ; testés sur chaque compétence séparément.
  match: RegExp;
  // Compétences proposées à la saisie (40 caractères au plus, comme dans Supabase).
  skills: ReadonlyArray<string>;
}

export const OTHER_SKILL_DOMAIN = 'Autres métiers';

const DOMAINS: ReadonlyArray<SkillDomain> = [
  {
    label: 'Informatique et web',
    match: /\b(cto|developpeu\w*|developpement (web|mobile|logiciels?|informatique|back\w*|front\w*|full\w*|d applications?)|dev|devops|(web|software|full ?stack|front ?end|back ?end|mobile) developer|full ?stack|back ?end|front ?end|informatiques?|logiciels?|programmation|apis?|cloud|aws|cybersecurite|securite (des donnees|informatique)|reseaux informatiques|angular|react|vue( js)?|node( js)?|python|java|javascript|typescript|php|symfony|laravel|ruby|rust|golang|sql|firebase|supabase|stripe|wordpress|shopify|no ?code|low ?code|bubble|ios|android|flutter|swift|kotlin|ingenieur (logiciel|informatique)|(associee?|co ?fondateur|co ?fondatrice|directeur|directrice|profil) techniques?)\b|^(developpement|tech|web|mobile|net)$|\bc(\+\+|#)/,
    skills: ['Développement web', 'Développement mobile', 'Développement logiciel', 'API', 'Cloud et DevOps', 'Cybersécurité', 'No-code', 'WordPress', 'Shopify', 'JavaScript', 'TypeScript', 'React', 'Angular', 'Node.js', 'Python', 'Java', 'PHP', 'iOS et Android'],
  },
  {
    label: 'Data et intelligence artificielle',
    match: /\b(data|ia|ml|mlops|machine learning|intelligence artificielle|analytics|analyse de donnees|bases? de donnees|statistiques?|tableaux? de bord|power bi|business intelligence|sql|automatisation)\b/,
    skills: ['Analyse de données', 'Intelligence artificielle', 'Machine learning', 'SQL', 'Tableaux de bord', 'Automatisation'],
  },
  {
    label: 'Produit et gestion de projet',
    match: /\b(produits?|product|cpo|chef(fe)? de projets?|gestion de projets?|conduite de projets?|agiles?|scrum|tests? utilisateurs?|discovery|priorisation|feuille de route|cahier des charges)\b/,
    skills: ['Gestion de produit', 'Conception produit', 'Gestion de projet', 'Méthodes agiles', 'Cahier des charges', 'Tests utilisateurs'],
  },
  {
    label: 'Design et création',
    match: /\b(design\w*|ux|ui|figma|graphi(sme|ste|que)s?|identite visuelle|branding|direction artistique|directeur artistique|directrice artistique|illustration|recherche utilisateurs?|motion|photoshop|illustrator|maquettes?)\b/,
    skills: ['Design d’interface', 'Recherche utilisateur', 'Identité visuelle', 'Graphisme', 'Direction artistique', 'Motion design', 'Figma'],
  },
  {
    label: 'Commercial et vente',
    match: /\b(commercia(l|le|ux|les)|ventes?|vendeu\w*|sales|closing|negociations?|prospection|business develop\w*|bizdev|account manager|grands comptes|partenariats?|relation client\w*|service client\w*|customer success|appels? d offres?|cco)\b/,
    skills: ['Vente B2B', 'Vente aux particuliers', 'Prospection', 'Négociation', 'Développement commercial', 'Grands comptes', 'Partenariats', 'Relation client', 'Appels d’offres'],
  },
  {
    label: 'Marketing',
    match: /\b(marketing|growth|seo|sea|ads|acquisition|publicite|referencement|crm|e ?mailing|etudes? de marche|cmo|e ?commerce|fidelisation)\b/,
    skills: ['Stratégie marketing', 'Marketing digital', 'Marketing B2B', 'Référencement naturel', 'Publicité en ligne', 'Acquisition', 'E-mailing', 'CRM', 'E-commerce', 'Étude de marché'],
  },
  {
    label: 'Communication et médias',
    match: /\b(communication|reseaux sociaux|social media|community|relations? presse|relations publiques|redact\w*|copywriting|contenus?|video\w*|photo(graphie|graphe)?|evenementiel|journalis\w*|podcasts?|influence)\b/,
    skills: ['Communication', 'Réseaux sociaux', 'Rédaction', 'Création de contenu', 'Vidéo', 'Photographie', 'Relations presse', 'Événementiel'],
  },
  {
    label: 'Finance et comptabilité',
    match: /\b(finances?|financi(er|ere|ers|eres)|financements?|cfo|daf|comptab(le|les|ilite)|controle(ur|use)? de gestion|tresorerie|previsionnel\w*|levees? de fonds|business plan|audit|fiscalite|banque|investissements?)\b/,
    skills: ['Comptabilité', 'Contrôle de gestion', 'Trésorerie', 'Prévisionnel', 'Financement', 'Levée de fonds', 'Direction financière', 'Fiscalité'],
  },
  {
    label: 'Juridique',
    match: /\b(juridiques?|jurist\w*|avocate?s?|droit|legal|contrats?|rgpd|propriete intellectuelle|conformite|reglementation|notaires?)\b/,
    skills: ['Droit des affaires', 'Droit social', 'Contrats', 'Propriété intellectuelle', 'RGPD', 'Réglementation'],
  },
  {
    label: 'Ressources humaines',
    match: /\b(rh|drh|hr|ressources humaines|recrutements?|recruteu\w*|paie|droit social|gestion des talents|formation des equipes|qvt|marque employeur)\b/,
    skills: ['Ressources humaines', 'Recrutement', 'Paie', 'Formation des équipes', 'Marque employeur'],
  },
  {
    label: 'Direction et stratégie',
    match: /\b(ceo|dg|dirigeante?s?|direction generale|directeur general|directrice generale|strategi\w*|management d equipes?|gestion d equipes?|entrepreneuriat|entrepreneure?|gerante?|conduite du changement|developpement international)\b|^(manager|management)$/,
    skills: ['Direction générale', 'Stratégie', 'Gestion d’équipe', 'Conduite du changement', 'Développement international'],
  },
  {
    label: 'Opérations et logistique',
    match: /\b(operations?|operationnel\w*|ops|coo|logistiques?|supply chain|achats?|acheteu\w*|stocks?|planification|transports?|organisation|approvisionnements?|qualite|assistanat|administratif|administrative)\b/,
    skills: ['Logistique', 'Achats', 'Gestion des stocks', 'Transport', 'Planification', 'Gestion administrative', 'Qualité'],
  },
  {
    label: 'Bâtiment et artisanat',
    match: /\b(batiments?|btp|travaux|chantiers?|chiffrage|artisan\w*|menuis\w*|plomb(erie|ier|iere)|electric(ite|ien|ienne)|maconn?\w*|renovation|architecte d interieur|couture|ebenist\w*|couvreu\w*|peintre|chauffagiste|paysagiste)\b/,
    skills: ['Conduite de travaux', 'Chiffrage', 'Rénovation', 'Électricité', 'Plomberie', 'Menuiserie', 'Fabrication artisanale'],
  },
  {
    label: 'Industrie et production',
    match: /\b(industri\w*|gestion de (la )?production|usines?|usinage|maintenance|mecanique|mecanicien\w*|electronique|robotique|methodes industrielles|prototypage|impression 3d|agricol\w*|agriculture|agroalimentaire|energies?)\b|^production$/,
    skills: ['Gestion de production', 'Maintenance', 'Génie industriel', 'Prototypage', 'Électronique', 'Mécanique', 'Agriculture'],
  },
  {
    label: 'Restauration et hôtellerie',
    match: /\b(restaurants?|restaurat(ion|eur|rice|eurs)|hotel\w*|cuisin\w*|chef de cuisine|patiss\w*|boulang\w*|traiteurs?|hygiene alimentaire|haccp|sommelier\w*|barman|tourisme|metiers de bouche)\b/,
    skills: ['Cuisine', 'Pâtisserie et boulangerie', 'Gestion de restaurant', 'Hôtellerie', 'Hygiène alimentaire', 'Tourisme'],
  },
  {
    label: 'Santé et bien-être',
    match: /\b(sante|medica(l|le|ux|les)|medecins?|infirmi\w*|soins?|pharma\w*|kine\w*|psycholog\w*|nutrition\w*|dietetique|bien etre|coach sportif|sport|esthetique|coiffure|aide a la personne)\b/,
    skills: ['Pratique médicale', 'Soins', 'Nutrition', 'Sport et coaching', 'Esthétique et coiffure', 'Aide à la personne'],
  },
  {
    label: 'Formation et pédagogie',
    match: /\b(pedagog\w*|enseign\w*|formatrice|formateurs?|formation professionnelle|professeure?s?|education|e ?learning|animation d ateliers)\b|^formation$/,
    skills: ['Pédagogie', 'Enseignement', 'Formation professionnelle', 'E-learning', 'Animation d’ateliers'],
  },
];

/** Domaines proposés dans les filtres, dans cet ordre. */
export const SKILL_DOMAINS: ReadonlyArray<string> = [...DOMAINS.map(domain => domain.label), OTHER_SKILL_DOMAIN];

/** Compétences proposées à la saisie, par ordre alphabétique. */
export const SUGGESTED_SKILLS: ReadonlyArray<string> = [...new Set(DOMAINS.flatMap(domain => domain.skills))]
  .sort((a, b) => a.localeCompare(b, 'fr'));

/** La fiche (compétences, intitulé, rôles) relève-t-elle de ce domaine ? Domaine vide : toujours vrai. */
export function matchesSkillDomain(domain: string, values: ReadonlyArray<string | null | undefined>): boolean {
  if (!domain) {
    return true;
  }
  const texts = values.map(value => normalize(value ?? '')).filter(Boolean);
  const found = DOMAINS.filter(item => texts.some(text => item.match.test(text)));
  return domain === OTHER_SKILL_DOMAIN ? found.length === 0 : found.some(item => item.label === domain);
}
