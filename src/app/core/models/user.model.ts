import { ProDetails } from '../config/pro-details';
import { AssociateDetails, isInvestorAssociate } from '../config/associate-details';
import { INVESTOR_PROJECT_ROLE } from '../config/project-details';

// Compte multi-usages (docs/PLAN-COMPTE-MULTI-USAGES.md) : un membre cumule des usages, modifiables à tout moment.
// Les usages personnalisent le site ; les droits viennent des actions et des achats (règles Supabase).
// profileType ne sert plus qu'à distinguer les comptes pro (role = 'pro') ; pour un membre, il reprend son premier usage.
export type ProfileType = 'entrepreneur' | 'talent' | 'buyer' | 'seller' | 'pro';
export type Usage = 'reprise' | 'cession' | 'projet' | 'associe';
// reprise : recherche de reprise ; cession : informations de la société (transférées dans une annonce) ; a_confirmer :
// compte qui avait les deux objectifs, la personne choisit.
export type MaFieldsPurpose = 'reprise' | 'cession' | 'a_confirmer';

// Objectifs (Paramètres) : personnalisent le site, n'ouvrent aucun droit.
export const USAGE_OPTIONS: ReadonlyArray<{ value: Usage; label: string }> = [
  { value: 'reprise', label: 'Reprendre une entreprise' },
  { value: 'cession', label: 'Vendre une entreprise' },
  { value: 'projet', label: 'Trouver des associés' },
  { value: 'associe', label: 'Rejoindre un projet' },
];

// Libellé court d'un usage, pour décrire un membre (« Porteur de projet, Repreneur »).
export const USAGE_SHORT_LABELS: Record<Usage, string> = { projet: 'Porteur de projet', associe: 'Associé', reprise: 'Repreneur', cession: 'Cédant' };

export function usageSummary(user: Pick<User, 'profileType' | 'usages'> | null | undefined): string {
  if (user?.profileType === 'pro') {
    return 'Professionnel';
  }

  return usagesOf(user).map(usage => USAGE_SHORT_LABELS[usage]).join(', ') || 'Membre';
}

const USAGE_TO_PROFILE_TYPE: Record<Usage, ProfileType> = { projet: 'entrepreneur', associe: 'talent', reprise: 'buyer', cession: 'seller' };
const PROFILE_TYPE_TO_USAGE: Partial<Record<ProfileType, Usage>> = { entrepreneur: 'projet', talent: 'associe', buyer: 'reprise', seller: 'cession' };

// Rôle enregistré pour information : celui du premier usage (comme la règle Supabase handle_new_auth_user).
export function primaryProfileType(usages: readonly Usage[]): ProfileType {
  return usages.length > 0 ? USAGE_TO_PROFILE_TYPE[usages[0]] : 'talent';
}

// Usages d'un membre ; anciens comptes sans usages : déduits de leur rôle.
export function usagesOf(user: Pick<User, 'profileType' | 'usages'> | null | undefined): Usage[] {
  if (!user || user.profileType === 'pro') {
    return [];
  }

  if (user.usages && user.usages.length > 0) {
    return user.usages;
  }

  const fallback = PROFILE_TYPE_TO_USAGE[user.profileType];
  return fallback ? [fallback] : [];
}

export function hasUsage(user: Pick<User, 'profileType' | 'usages'> | null | undefined, usage: Usage): boolean {
  return usagesOf(user).includes(usage);
}

export type Plan = 'FREE' | 'PRO' | 'PREMIUM';

export const PROFILE_TYPE_LABELS: Record<ProfileType, string> = {
  entrepreneur: 'Porteur de projet',
  talent: 'Associé',
  buyer: 'Acheteur / Repreneur',
  seller: 'Vendeur M&A',
  pro: 'Professionnel',
};

// Professionnels de la transmission (refonte « reprise ») : annuaire et comptes pros.
export type ProCategory = 'expert_comptable' | 'avocat' | 'cabinet_cession' | 'notaire' | 'autre';

export const PRO_CATEGORY_LABELS: Record<ProCategory, string> = {
  expert_comptable: 'Expert-comptable',
  avocat: 'Avocat',
  cabinet_cession: 'Cabinet de cession',
  notaire: 'Notaire',
  autre: 'Autre professionnel',
};

export function isActiveUntil(value: string | undefined): boolean {
  return !!value && new Date(value).getTime() > Date.now();
}

// Membre intéressé par les associés (projet ou rejoindre un projet) : personnalisation seulement.
export function usesTeamMarketplace(user: Pick<User, 'profileType' | 'usages'> | null | undefined): boolean {
  return hasUsage(user, 'projet') || hasUsage(user, 'associe');
}

// Ce qu'un associé apporte : au moins une compétence, ou un apport s'il est associé investisseur
// (2026-12-31b-associe-investisseur.sql).
export function bringsSkillOrContribution(user: Pick<User, 'skills' | 'associateDetails'> | null | undefined): boolean {
  return (user?.skills?.length ?? 0) > 0 || isInvestorAssociate(user?.associateDetails);
}

// Profil d'associé proposé (case « Proposer mon profil aux porteurs de projet ») avec au moins une compétence ou un apport :
// c'est ce qui ouvre les projets (is_associate côté Supabase), pas l'objectif.
export function offersAssociateProfile(user: Pick<User, 'profileType' | 'associateOfferedAt' | 'skills' | 'associateDetails'> | null | undefined): boolean {
  return !!user && user.profileType !== 'pro' && !!user.associateOfferedAt && bringsSkillOrContribution(user);
}

// Apport de l'associé (2026-11-25-apport-associe.sql) : miroir de « projet ouvert à un apport ».
export type InvestmentReadiness = 'yes' | 'discuss' | 'no';
export const INVESTMENT_OPTIONS: ReadonlyArray<{ value: InvestmentReadiness; label: string; badge: string }> = [
  { value: 'yes', label: 'Oui, prêt à investir', badge: 'Prêt à investir' },
  { value: 'discuss', label: 'À discuter selon le projet', badge: 'Apport à discuter' },
  { value: 'no', label: 'Non, compétences seulement', badge: 'Sans apport' },
];
// Profil d'associé commencé : un champ propre à l'associé a été renseigné par le membre (proposition du profil, réponse
// sur l'apport ou premier enregistrement du formulaire). Les champs partagés avec le profil général (intitulé,
// présentation, compétences), en partie préremplis à l'inscription, ne comptent pas.
export function hasStartedAssociateProfile(user: Pick<User, 'associateStartedAt' | 'associateOfferedAt' | 'investmentReadiness'> | null | undefined): boolean {
  return !!user && (!!user.associateStartedAt || !!user.associateOfferedAt || !!user.investmentReadiness);
}

// Onglets de « Mon profil » : objectif choisi OU contenu déjà commencé. Retirer l'objectif garde l'onglet tant qu'un
// contenu existe ; rien n'est supprimé, dépublié ni masqué. Aucun droit n'en dépend. Comptes pro : aucun de ces onglets.
export function profileTabsFor(
  user: Pick<User, 'profileType' | 'usages' | 'associateStartedAt' | 'associateOfferedAt' | 'investmentReadiness'> | null | undefined,
  ownsProject: boolean,
): { associe: boolean; projet: boolean } {
  if (!user || user.profileType === 'pro') {
    return { associe: false, projet: false };
  }
  return {
    associe: hasUsage(user, 'associe') || hasStartedAssociateProfile(user),
    projet: hasUsage(user, 'projet') || ownsProject,
  };
}

// Cédant seul : uniquement l'objectif « Vendre », sans projet, profil d'associé commencé, ni recherche de reprise
// renseignée (même si l'objectif « Reprendre » a été décoché). Son profil se limite au général : pas de bloc
// société (l'annonce fait foi), pas de titre ni de pourcentage de complétion.
// Intitulé créé automatiquement à l'inscription par d'anciennes versions (« Recherche M&A - secteur »,
// « Cession M&A - secteur ») : il n'a pas été écrit par le membre, on ne l'affiche pas comme son intitulé.
export function isAutoMaTitle(title: string | null | undefined): boolean {
  return /^(Recherche|Cession) M&A - /.test(title?.trim() ?? '');
}

export function isSellerOnly(
  user: Pick<User, 'profileType' | 'usages' | 'associateStartedAt' | 'associateOfferedAt' | 'investmentReadiness' | 'maFieldsPurpose' | 'maSector' | 'maBudget' | 'maRegion'> | null | undefined,
  ownsProject: boolean,
): boolean {
  if (!user || user.profileType === 'pro') {
    return false;
  }
  const usages = usagesOf(user);
  const tabs = profileTabsFor(user, ownsProject);
  return usages.length === 1 && usages[0] === 'cession' && !tabs.associe && !tabs.projet
    && user.maFieldsPurpose !== 'a_confirmer' && !(user.maFieldsPurpose === 'reprise' && hasRepriseSearch(user));
}

export function hasRepriseSearch(user: Pick<User, 'maSector' | 'maBudget' | 'maRegion'> | null | undefined): boolean {
  return !!(user?.maSector?.trim() || user?.maBudget?.trim() || user?.maRegion?.trim());
}

// Repreneur seul : la progression ne compte que ce qui sert au cédant (type d'entreprise, budget, région, présentation).
export function isBuyerOnly(user: Pick<User, 'profileType' | 'usages' | 'associateStartedAt' | 'associateOfferedAt' | 'investmentReadiness'> | null | undefined, ownsProject: boolean): boolean {
  if (!user || user.profileType === 'pro') {
    return false;
  }
  const usages = usagesOf(user);
  const tabs = profileTabsFor(user, ownsProject);
  return usages.length === 1 && usages[0] === 'reprise' && !tabs.associe && !tabs.projet;
}

export function repriseSearchProgress(user: Pick<User, 'maSector' | 'maBudget' | 'maRegion' | 'maFieldsPurpose' | 'bio'> | null | undefined): { done: number; total: number; items: Array<{ label: string; done: boolean }> } {
  // Valeurs marquées « cession » : elles décrivent la société, pas la recherche.
  const search = user?.maFieldsPurpose === 'cession' ? null : user;
  const items = [
    { label: 'Type d’entreprise recherchée', done: !!search?.maSector?.trim() },
    { label: 'Budget indicatif', done: !!search?.maBudget?.trim() },
    { label: 'Zone ou région visée', done: !!search?.maRegion?.trim() },
    { label: 'Présentation', done: (user?.bio?.trim().length ?? 0) >= 30 },
  ];
  return { done: items.filter(item => item.done).length, total: items.length, items };
}

export function investmentBadge(value: InvestmentReadiness | null | undefined): string | null {
  return value === 'yes' || value === 'discuss' ? INVESTMENT_OPTIONS.find(option => option.value === value)!.badge : null;
}

// Cartes d'associé (recherche, tableau de bord, favoris) : deux mentions ; pour un associé investisseur, son apport d'abord.
export function associateHighlights(associate: { skills: string[]; associateDetails?: AssociateDetails; investmentReadiness?: InvestmentReadiness }): string[] {
  const contribution = isInvestorAssociate(associate.associateDetails) ? investmentBadge(associate.investmentReadiness ?? 'discuss') : null;
  return [...(contribution ? [contribution] : []), ...associate.skills].slice(0, 2);
}

// Prise de contact (2026-11-17-visibilite-contact.sql) : présentation d'au moins 50 caractères, vérifiée aussi par Supabase.
export const MIN_PRESENTATION_LENGTH = 50;

// Profil d'associé complété : intitulé, au moins une compétence (ou un apport, associé investisseur), présentation. Suffit pour écrire à un porteur de
// projet, même sans être visible dans la recherche (associate_profile_complete côté Supabase).
export function isAssociateProfileComplete(user: Pick<User, 'profileType' | 'profileTitle' | 'skills' | 'bio' | 'associateDetails'> | null | undefined): boolean {
  return !!user && user.profileType !== 'pro'
    && !!user.profileTitle?.trim()
    && bringsSkillOrContribution(user)
    && (user.bio?.trim().length ?? 0) >= MIN_PRESENTATION_LENGTH;
}

// Projet présenté : titre, présentation, au moins une compétence ou un associé investisseur recherché. Suffit pour écrire à un associé, même en
// brouillon ; obligatoire pour publier (project_presented et enforce_project_minimum côté Supabase).
export function isProjectPresented(project: { name: string; description: string; skillsNeeded: string[]; lookingFor: string[] } | null | undefined): boolean {
  return !!project && !!project.name.trim()
    && project.description.trim().length >= MIN_PRESENTATION_LENGTH
    && seeksAssociates(project);
}

// Le porteur a dit qui il cherche : une compétence, ou un associé investisseur.
export function seeksAssociates(project: { skillsNeeded: string[]; lookingFor: string[] }): boolean {
  return project.skillsNeeded.length > 0 || project.lookingFor.includes(INVESTOR_PROJECT_ROLE);
}

// Reprise : tout membre (hors compte pro) peut ouvrir un dossier pour 50 € ; les droits sont vérifiés par Supabase.
export function canBuyMaDossier(user: Pick<User, 'profileType'> | null | undefined): boolean {
  return !!user && user.profileType !== 'pro';
}

// Publication d'annonce : tout membre, et les pros avec un compte pro en cours (règle aussi vérifiée par Supabase).
export function canPublishMa(user: Pick<User, 'profileType' | 'proAccountUntil'> | null | undefined): boolean {
  return !!user && (user.profileType !== 'pro' || isActiveUntil(user.proAccountUntil));
}

export function hasBuyerPlus(user: Pick<User, 'buyerPlusUntil'> | null | undefined): boolean {
  return !!user && isActiveUntil(user.buyerPlusUntil);
}

// Matching intelligent (PRO) : les raisons détaillées du score sont réservées aux plans payants.
export const MATCH_REASONS_UPSELL = 'Passez en PRO pour voir pourquoi ce profil vous correspond';

export function canSeeMatchReasons(plan: Plan | undefined): boolean {
  return plan === 'PRO' || plan === 'PREMIUM';
}

// Recherche avancée (mots-clés, compétences, score minimum) : PRO et PREMIUM.
export function canUseAdvancedSearch(plan: Plan | undefined): boolean {
  return plan === 'PRO' || plan === 'PREMIUM';
}

// Projets mis en avant dans la recherche des associés : porteur de projet en PRO ou PREMIUM.
export function isFeaturedProjectPlan(plan: Plan | undefined | null): boolean {
  return plan === 'PRO' || plan === 'PREMIUM';
}

export interface User {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  location: string;
  profileType: ProfileType;
  // Usages choisis par le membre (personnalisation, aucun droit) ; voir usagesOf().
  usages?: Usage[];
  profileTitle?: string;
  bio?: string;
  skills?: string[];
  lookingFor?: string[];
  availabilityLabel?: string;
  // Infos M&A des acheteurs (cible recherchée) et vendeurs (entreprise cédée).
  maSector?: string;
  maBudget?: string;
  // Date de vérification du profil par l'équipe (badge « Profil vérifié »).
  profileVerifiedAt?: string;
  // Profil d'associé proposé aux porteurs de projet : choix explicite, distinct de l'objectif « Rejoindre un projet ».
  associateOfferedAt?: string;
  // Premier enregistrement de « Mon profil d'associé » (2026-11-26-profil-associe-commence.sql) : garde l'onglet affiché.
  associateStartedAt?: string;
  // Prêt à entrer au capital avec un apport (sans montant) ; non précisé si absent.
  investmentReadiness?: InvestmentReadiness;
  maRegion?: string;
  // À quoi correspondent secteur / budget / région (2026-12-05b-recherche-reprise-cession.sql).
  maFieldsPurpose?: MaFieldsPurpose;
  githubUrl?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  plan: Plan;
  // Accès M&A acheteur payé et non expiré.
  maAccess: boolean;
  maAccessExpiresAt?: string;
  // Offres « reprise » : accès Plus (repreneur), annuaire et compte pro.
  buyerPlusUntil?: string;
  proDirectoryUntil?: string;
  proAccountUntil?: string;
  proCategory?: ProCategory;
  // Fiche d'annuaire du pro : accroche, domaines, projets accompagnés, zone (listes fermées, config/pro-details.ts).
  proDetails?: ProDetails;
  associateDetails?: AssociateDetails;
  isAdmin?: boolean;
  stripeCustomerId?: string;
  createdAt: Date;
  lastActive: Date;
  profileComplete: number;
  verified: boolean;
}

// Nom affiché sur les cartes d'associés : prénom et initiale du nom (« Thomas D. »), le nom complet reste sur la fiche.
export function shortDisplayName(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    return parts[0] ?? '';
  }
  const initial = parts[parts.length - 1].match(/\p{L}/u)?.[0];
  return initial ? `${parts[0]} ${initial.toUpperCase()}.` : parts[0];
}
