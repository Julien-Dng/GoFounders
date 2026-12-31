// Fiche d'un projet qui cherche des associés (/profil/:id, « Mon projet ») : qu'est-ce qu'on construit, où en est-on,
// quelle place puis-je prendre. Un à trois rôles recherchés, chacun avec ses compétences, ses responsabilités et ses
// conditions. Listes fermées identiques à project_details_valid() (2026-12-16-fiche-projet.sql,
// 2026-12-31b-associe-investisseur.sql).
// Rien n'est affiché qui n'a pas été renseigné ; une donnée absente n'est jamais présentée comme zéro.
import { AssociateMobility } from './associate-details';

// Stades (valeurs historiques de projects.stage, libellés de la fiche).
export const PROJECT_STAGES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'idea', label: 'Idée' },
  { value: 'mvp', label: 'Prototype' },
  { value: 'growth', label: 'Produit lancé' },
  { value: 'established', label: 'Activité en croissance' },
];

export function projectStageLabel(stage: string | null | undefined): string {
  return PROJECT_STAGES.find(option => option.value === stage)?.label ?? '';
}

// Rôles recherchés (libellés repris dans projects.looking_for pour les filtres et les cartes de la recherche).
// Associé qui rejoint le projet avec un apport : ni compétence, ni temps, ni rémunération exigés pour publier.
export const INVESTOR_PROJECT_ROLE = 'Associé investisseur';
export const PROJECT_ROLES: ReadonlyArray<string> = [
  'Associé technique',
  'Associé commercial',
  'Associé marketing',
  'Associé produit',
  'Associé opérations',
  'Associé finance',
  'Expert métier',
  INVESTOR_PROJECT_ROLE,
];
export const PROJECT_ROLES_MAX = 3;
export const PROJECT_ROLE_SKILLS_MAX = 5;
export const PROJECT_TEXT_MAX = 300;
export const PROJECT_TAGLINE_MAX = 120;
export const PROJECT_TEAM_SKILLS_MAX = 8;

export type ProjectCommitment = 'quelques_heures' | 'temps_partiel' | 'temps_plein';
export type ProjectStart = 'des_que_possible' | 'trois_mois' | 'six_mois' | 'a_definir';
export type ProjectRemuneration = 'aucune' | 'apres_revenus' | 'des_depart' | 'a_discuter';
export type ProjectEquity = 'moins_10' | '10_25' | '25_50' | 'plus_50' | 'a_discuter';
export type ProjectContribution = 'non' | 'oui' | 'a_discuter';

export const PROJECT_COMMITMENTS: ReadonlyArray<{ value: ProjectCommitment; label: string }> = [
  { value: 'quelques_heures', label: 'Quelques heures par semaine' },
  { value: 'temps_partiel', label: 'Temps partiel' },
  { value: 'temps_plein', label: 'Temps plein' },
];

export const PROJECT_STARTS: ReadonlyArray<{ value: ProjectStart; label: string }> = [
  { value: 'des_que_possible', label: 'Dès que possible' },
  { value: 'trois_mois', label: 'Dans les 3 mois' },
  { value: 'six_mois', label: 'Dans les 6 mois' },
  { value: 'a_definir', label: 'À convenir' },
];

export const PROJECT_REMUNERATIONS: ReadonlyArray<{ value: ProjectRemuneration; label: string }> = [
  { value: 'aucune', label: 'Pas de rémunération au départ' },
  { value: 'apres_revenus', label: 'Après une levée ou les premiers revenus' },
  { value: 'des_depart', label: 'Dès le départ' },
  { value: 'a_discuter', label: 'À définir ensemble' },
];

export const PROJECT_EQUITIES: ReadonlyArray<{ value: ProjectEquity; label: string }> = [
  { value: 'moins_10', label: 'Moins de 10 %' },
  { value: '10_25', label: 'De 10 à 25 %' },
  { value: '25_50', label: 'De 25 à 50 %' },
  { value: 'plus_50', label: 'Plus de 50 %' },
  { value: 'a_discuter', label: 'Répartition à discuter' },
];

// Apport demandé à l'associé : sans montant (aucune sollicitation d'investissement sur la plateforme).
export const PROJECT_CONTRIBUTIONS: ReadonlyArray<{ value: ProjectContribution; label: string }> = [
  { value: 'non', label: 'Non demandé' },
  { value: 'oui', label: 'Souhaité' },
  { value: 'a_discuter', label: 'À discuter' },
];

export const PROJECT_WORK_MODES: ReadonlyArray<{ value: AssociateMobility; label: string }> = [
  { value: 'sur_place', label: 'Sur place' },
  { value: 'distance', label: 'À distance' },
  { value: 'mixte', label: 'Sur place et à distance' },
];

export interface ProjectTraction {
  users: number | null;
  customers: number | null;
  monthlyRevenue: number | null;
}

export interface ProjectRole {
  role: string;
  skills: string[];
  responsibilities: string;
  commitment: ProjectCommitment | null;
  start: ProjectStart | null;
  remuneration: ProjectRemuneration | null;
  equity: ProjectEquity | null;
  contribution: ProjectContribution | null;
}

export interface ProjectDetails {
  tagline: string;
  alreadyBuilt: string;
  toBuild: string;
  traction: ProjectTraction;
  workMode: AssociateMobility | null;
  team: string;
  teamSkills: string[];
  motivation: string;
  roles: ProjectRole[];
}

// Forme enregistrée dans Supabase (projects.project_details, jsonb).
export interface ProjectRoleRow {
  role?: string;
  skills?: string[];
  responsibilities?: string;
  commitment?: string | null;
  start?: string | null;
  remuneration?: string | null;
  equity?: string | null;
  contribution?: string | null;
}

export interface ProjectDetailsRow {
  tagline?: string;
  already_built?: string;
  to_build?: string;
  traction?: { users?: number | null; customers?: number | null; monthly_revenue?: number | null };
  work_mode?: string | null;
  team?: string;
  team_skills?: string[];
  motivation?: string;
  roles?: ProjectRoleRow[];
}

export const EMPTY_PROJECT_ROLE: ProjectRole = {
  role: '',
  skills: [],
  responsibilities: '',
  commitment: null,
  start: null,
  remuneration: null,
  equity: null,
  contribution: null,
};

export const EMPTY_PROJECT_DETAILS: ProjectDetails = {
  tagline: '',
  alreadyBuilt: '',
  toBuild: '',
  traction: { users: null, customers: null, monthlyRevenue: null },
  workMode: null,
  team: '',
  teamSkills: [],
  motivation: '',
  roles: [],
};

function pick<T extends string>(options: ReadonlyArray<{ value: T }>, value: unknown): T | null {
  return options.find(option => option.value === value)?.value ?? null;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1_000_000_000 ? Math.round(value) : null;
}

function text(value: unknown, max = PROJECT_TEXT_MAX): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function tags(value: unknown, max: number): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string').map(item => item.trim().slice(0, 40)).filter(Boolean))].slice(0, max)
    : [];
}

function parseRole(row: ProjectRoleRow): ProjectRole | null {
  const role = PROJECT_ROLES.find(option => option === row.role);
  if (!role) {
    return null;
  }
  return {
    role,
    skills: tags(row.skills, PROJECT_ROLE_SKILLS_MAX),
    responsibilities: text(row.responsibilities),
    commitment: pick(PROJECT_COMMITMENTS, row.commitment),
    start: pick(PROJECT_STARTS, row.start),
    remuneration: pick(PROJECT_REMUNERATIONS, row.remuneration),
    equity: pick(PROJECT_EQUITIES, row.equity),
    contribution: pick(PROJECT_CONTRIBUTIONS, row.contribution),
  };
}

export function parseProjectDetails(row: ProjectDetailsRow | null | undefined): ProjectDetails {
  return {
    tagline: text(row?.tagline, PROJECT_TAGLINE_MAX),
    alreadyBuilt: text(row?.already_built),
    toBuild: text(row?.to_build),
    traction: {
      users: count(row?.traction?.users),
      customers: count(row?.traction?.customers),
      monthlyRevenue: count(row?.traction?.monthly_revenue),
    },
    workMode: pick(PROJECT_WORK_MODES, row?.work_mode),
    team: text(row?.team),
    teamSkills: tags(row?.team_skills, PROJECT_TEAM_SKILLS_MAX),
    motivation: text(row?.motivation),
    roles: Array.isArray(row?.roles)
      ? row!.roles.map(parseRole).filter((role): role is ProjectRole => role !== null).slice(0, PROJECT_ROLES_MAX)
      : [],
  };
}

export function projectDetailsToRow(details: ProjectDetails): ProjectDetailsRow {
  return {
    tagline: details.tagline.trim().slice(0, PROJECT_TAGLINE_MAX),
    already_built: details.alreadyBuilt.trim().slice(0, PROJECT_TEXT_MAX),
    to_build: details.toBuild.trim().slice(0, PROJECT_TEXT_MAX),
    traction: {
      users: details.traction.users,
      customers: details.traction.customers,
      monthly_revenue: details.traction.monthlyRevenue,
    },
    work_mode: details.workMode,
    team: details.team.trim().slice(0, PROJECT_TEXT_MAX),
    team_skills: details.teamSkills.slice(0, PROJECT_TEAM_SKILLS_MAX),
    motivation: details.motivation.trim().slice(0, PROJECT_TEXT_MAX),
    roles: details.roles
      .filter(role => PROJECT_ROLES.includes(role.role))
      .slice(0, PROJECT_ROLES_MAX)
      .map(role => ({
        role: role.role,
        skills: role.skills.slice(0, PROJECT_ROLE_SKILLS_MAX),
        responsibilities: role.responsibilities.trim().slice(0, PROJECT_TEXT_MAX),
        commitment: role.commitment,
        start: role.start,
        remuneration: role.remuneration,
        equity: role.equity,
        contribution: role.contribution,
      })),
  };
}

export function labelIn<T extends string>(options: ReadonlyArray<{ value: T; label: string }>, value: T | null | undefined): string {
  return options.find(option => option.value === value)?.label ?? '';
}

// Un rôle est publiable avec son intitulé, une compétence, le temps attendu, la rémunération et la place au capital ;
// un associé investisseur, avec la place au capital et l'apport (souhaité ou à discuter).
export function isProjectRoleComplete(role: ProjectRole): boolean {
  if (role.role === INVESTOR_PROJECT_ROLE) {
    return !!role.equity && (role.contribution === 'oui' || role.contribution === 'a_discuter');
  }
  return !!role.role && role.skills.length > 0 && !!role.commitment && !!role.remuneration && !!role.equity;
}

// Colonnes historiques tenues à jour à partir des rôles (recherche, filtres, matching).
export function rolesLookingFor(roles: ProjectRole[]): string[] {
  return [...new Set(roles.map(role => role.role).filter(Boolean))];
}

export function rolesSkills(roles: ProjectRole[]): string[] {
  return [...new Set(roles.flatMap(role => role.skills))].slice(0, 12);
}

export function rolesOpenToContribution(roles: ProjectRole[]): boolean {
  return roles.some(role => role.contribution === 'oui' || role.contribution === 'a_discuter');
}

// Conditions d'un rôle sur la fiche, seulement celles renseignées.
export function roleConditionRows(role: ProjectRole): Array<{ label: string; value: string }> {
  return [
    { label: 'Engagement', value: labelIn(PROJECT_COMMITMENTS, role.commitment) },
    { label: 'Démarrage', value: labelIn(PROJECT_STARTS, role.start) },
    { label: 'Capital', value: labelIn(PROJECT_EQUITIES, role.equity) },
    { label: 'Rémunération', value: labelIn(PROJECT_REMUNERATIONS, role.remuneration) },
    { label: 'Apport financier', value: labelIn(PROJECT_CONTRIBUTIONS, role.contribution) },
  ].filter(row => row.value);
}

// « Lyon et à distance », « À distance », « Lyon »…
export function projectPlaceLabel(location: string, workMode: AssociateMobility | null): string {
  const place = location.trim();
  if (workMode === 'distance') {
    return place ? `${place} ou à distance` : 'À distance';
  }
  if (workMode === 'mixte') {
    return place ? `${place} et à distance` : 'Sur place et à distance';
  }
  return place;
}

// « Où nous en sommes » : ce qui existe, les premiers résultats déclarés, puis la prochaine étape.
export function projectProgressItems(details: ProjectDetails): string[] {
  const traction: string[] = [];
  if (details.traction.users !== null) {
    traction.push(`${details.traction.users.toLocaleString('fr-FR')} utilisateur${details.traction.users > 1 ? 's' : ''}`);
  }
  if (details.traction.customers !== null) {
    traction.push(`${details.traction.customers.toLocaleString('fr-FR')} client${details.traction.customers > 1 ? 's' : ''} payant${details.traction.customers > 1 ? 's' : ''}`);
  }
  if (details.traction.monthlyRevenue !== null) {
    traction.push(`${details.traction.monthlyRevenue.toLocaleString('fr-FR')} € de revenus par mois`);
  }
  return [
    details.alreadyBuilt,
    traction.length ? `Premiers résultats : ${traction.join(', ')}` : '',
    details.toBuild ? `Prochaine étape : ${details.toBuild.charAt(0).toLowerCase()}${details.toBuild.slice(1)}` : '',
  ].map(item => item.trim().replace(/(?<!\.)\.$/, '')).filter(Boolean);
}
