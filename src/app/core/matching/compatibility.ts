// Score de compatibilité entre un projet (ce qu'il recherche) et un talent (ce qu'il propose).
// Calcul par règles, sans IA : déterministe, gratuit et explicable par des raisons affichées.

import { INVESTOR_PROJECT_ROLE } from '../config/project-details';
import { FRANCE_ENTIERE, isLocation, regionOfLocation } from '../config/places';

export interface ProjectSide {
  // Compétences et profils recherchés : « CTO », « Angular », « commercial »...
  needs: string[];
  sector?: string;
  location?: string;
  // Le porteur accepte un associé qui entrerait au capital avec un apport.
  openToEquity?: boolean;
}

export interface TalentSide {
  // Compétences et intitulé du talent.
  offers: string[];
  // Texte libre (bio...) où chercher le secteur du projet.
  text?: string;
  location?: string;
  // Secteurs souhaités (« Le projet que je souhaite rejoindre », libellés de la liste fermée des secteurs).
  sectors?: string[];
  availableNow: boolean;
  // Prêt à entrer au capital avec un apport : yes, discuss, no ; absent = non précisé.
  investment?: 'yes' | 'discuss' | 'no';
  // Associé investisseur : son apport tient lieu de compétence.
  investor?: boolean;
}

export interface CompatibilityResult {
  score: number;
  reasons: string[];
}

const WEIGHTS = { skills: 50, location: 20, availability: 15, sector: 15 } as const;
// En plus : un bonus de 3 à 5 points quand l'apport de l'associé rencontre un projet ouvert à un apport (score plafonné à 100).

// Valeurs génériques ou de remplissage, qui ne disent rien du besoin réel.
const GENERIC_TERMS = new Set([
  'talent', 'talents', 'associe', 'associes', 'expertise', 'projet', 'projets', 'equipe', 'execution',
  'collaboration', 'projet entrepreneurial', 'profil', 'profils', 'tech',
]);

// Familles de compétences : un besoin « CTO » est couvert par un talent « Développeur full-stack ».
const SKILL_FAMILIES: string[][] = [
  ['cto', 'developpeur', 'developpement', 'dev', 'fullstack', 'full stack', 'backend', 'frontend', 'angular', 'react', 'vue', 'node', 'python', 'java', 'php', 'typescript', 'javascript', 'ingenieur', 'logiciel', 'mobile'],
  ['commercial', 'sales', 'vente', 'ventes', 'business developer', 'bizdev', 'account manager', 'cco'],
  ['marketing', 'growth', 'seo', 'acquisition', 'cmo', 'communication', 'contenu', 'social media'],
  ['design', 'designer', 'ux', 'ui', 'figma', 'product designer'],
  ['finance', 'cfo', 'comptable', 'comptabilite', 'controle de gestion', 'levee de fonds'],
  ['produit', 'product', 'product manager', 'product owner', 'cpo'],
  ['data', 'data scientist', 'machine learning', 'ia', 'analytics', 'sql'],
  ['juridique', 'juriste', 'avocat', 'legal'],
  ['operations', 'ops', 'coo', 'logistique', 'supply chain'],
];

const REMOTE_TERMS = ['distance', 'remote', 'teletravail', 'full remote'];

export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim();
}

function meaningful(values: string[]): string[] {
  const seen = new Set<string>();
  return values
    .map(value => value.trim())
    .filter(value => {
      const key = normalize(value);
      if (!key || GENERIC_TERMS.has(key) || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

function containsTerm(text: string, term: string): boolean {
  return ` ${text} `.includes(` ${term} `);
}

function families(value: string): Set<number> {
  const text = normalize(value);
  const found = new Set<number>();
  SKILL_FAMILIES.forEach((family, index) => {
    if (family.some(term => containsTerm(text, term))) {
      found.add(index);
    }
  });
  return found;
}

function needIsCovered(need: string, offers: string[]): boolean {
  const normalizedNeed = normalize(need);
  const needFamilies = families(need);

  return offers.some(offer => {
    const normalizedOffer = normalize(offer);

    if (normalizedOffer === normalizedNeed) {
      return true;
    }

    const shorter = normalizedOffer.length < normalizedNeed.length ? normalizedOffer : normalizedNeed;
    const longer = shorter === normalizedOffer ? normalizedNeed : normalizedOffer;
    if (shorter.length >= 3 && containsTerm(longer, shorter)) {
      return true;
    }

    return [...families(offer)].some(family => needFamilies.has(family));
  });
}

function city(location: string | undefined): string {
  return normalize((location ?? '').split(',')[0] ?? '');
}

// Localisation en liste fermée (places.ts) : « Nom (code) » → département et région.
function placeOf(location: string | undefined): { department: string; region: string | null } | null {
  if (!isLocation(location)) {
    return null;
  }
  return { department: location ?? '', region: regionOfLocation(location) };
}

// « SaaS et logiciel » → saas, logiciel : un de ces mots dans le parcours suffit.
function sectorTerms(sector: string): string[] {
  return normalize(sector).split(/,| et /).map(term => term.trim()).filter(term => term.length > 2);
}

// Part du critère « compétences » couverte par un apport : entière quand le projet cherche un associé investisseur, la moitié
// quand il accepte seulement un apport ; pour un autre associé, selon qu'il est prêt à investir ou à en discuter.
function contributionShare(project: ProjectSide, talent: TalentSide, seeksInvestor: boolean): number {
  if (talent.investor) {
    return seeksInvestor ? 1 : project.openToEquity ? 0.5 : 0;
  }
  return !seeksInvestor ? 0 : talent.investment === 'yes' ? 1 : talent.investment === 'discuss' ? 0.5 : 0;
}

export function computeCompatibility(project: ProjectSide, talent: TalentSide): CompatibilityResult {
  const reasons: string[] = [];
  let score = 0;

  // 1. Compétences : part des besoins du projet couverts par le talent.
  // Le secteur est parfois rangé dans les profils recherchés : il est évalué au critère 4, pas ici.
  const sectorKey = normalize(project.sector ?? '');
  const wanted = meaningful(project.needs).filter(need => normalize(need) !== sectorKey);
  // « Associé investisseur » se compare à l'apport, pas aux compétences.
  const investorNeed = normalize(INVESTOR_PROJECT_ROLE);
  const seeksInvestor = wanted.some(need => normalize(need) === investorNeed);
  const needs = wanted.filter(need => normalize(need) !== investorNeed);
  const offers = meaningful(talent.offers);
  const covered = needs.filter(need => needIsCovered(need, offers));
  // Besoins ou compétences non renseignés : critère neutre plutôt que pénalisant, sauf quand c'est voulu (projet qui ne
  // cherche qu'un investisseur, ou investisseur sans compétence).
  const neutralShare = (needs.length === 0 ? seeksInvestor : talent.investor) ? 0 : 0.3;
  const skillsShare = needs.length > 0 && offers.length > 0 ? covered.length / needs.length : neutralShare;
  const investorShare = contributionShare(project, talent, seeksInvestor);
  score += Math.round(Math.max(skillsShare, investorShare) * WEIGHTS.skills);
  const matched = [...(seeksInvestor && investorShare === 1 ? [INVESTOR_PROJECT_ROLE] : []), ...covered];
  if (matched.length > 0) {
    reasons.push(`Correspond à la recherche : ${matched.slice(0, 3).join(', ')}`);
  }

  // 2. Localisation : même département, puis même région (listes fermées), sinon même ville (anciennes saisies).
  const projectPlace = placeOf(project.location);
  const talentPlace = placeOf(talent.location);
  const projectCity = city(project.location);
  const talentCity = city(talent.location);
  const remote = [project.location, talent.location].some(location =>
    REMOTE_TERMS.some(term => normalize(location ?? '').includes(term))
  );
  const anywhere = [project.location, talent.location].some(location => location === FRANCE_ENTIERE);
  if (projectPlace?.region && talentPlace?.region && projectPlace.department === talentPlace.department) {
    score += WEIGHTS.location;
    reasons.push(`Même département : ${talentPlace.department}`);
  } else if (projectPlace?.region && projectPlace.region === talentPlace?.region) {
    score += Math.round(WEIGHTS.location * 0.75);
    reasons.push(`Même région : ${projectPlace.region}`);
  } else if (!projectPlace && !talentPlace && projectCity && projectCity === talentCity) {
    score += WEIGHTS.location;
    reasons.push(`Même ville : ${(talent.location ?? '').split(',')[0].trim()}`);
  } else if (remote) {
    score += Math.round(WEIGHTS.location * 0.7);
    reasons.push('Travail à distance possible');
  } else if (anywhere || !projectCity || !talentCity) {
    score += Math.round(WEIGHTS.location * 0.4);
  } else {
    score += Math.round(WEIGHTS.location * 0.2);
  }

  // 3. Disponibilité du talent.
  if (talent.availableNow) {
    score += WEIGHTS.availability;
    reasons.push('Disponible rapidement');
  } else {
    score += Math.round(WEIGHTS.availability * 0.3);
  }

  // 4. Secteur du projet présent dans le parcours du talent.
  if (!sectorKey) {
    score += Math.round(WEIGHTS.sector * 0.4);
  } else if ((talent.sectors ?? []).some(sector => normalize(sector) === sectorKey)) {
    score += WEIGHTS.sector;
    reasons.push(`Secteur souhaité : ${project.sector}`);
  } else if ([sectorKey, ...sectorTerms(project.sector ?? '')].some(term =>
    containsTerm(normalize([...talent.offers, talent.text ?? ''].join(' ')), term)
  )) {
    score += WEIGHTS.sector;
    reasons.push(`Expérience dans le secteur : ${project.sector}`);
  }

  // 5. Apport : petit bonus quand le projet est ouvert à un apport et que l'associé est prêt à investir (ou à en discuter).
  if (project.openToEquity && (talent.investment === 'yes' || talent.investment === 'discuss')) {
    score += talent.investment === 'yes' ? 5 : 3;
    reasons.push(talent.investment === 'yes' ? 'Prêt à investir, projet ouvert à un apport' : 'Apport possible, à discuter');
  }

  return { score: Math.min(100, Math.max(0, score)), reasons };
}
