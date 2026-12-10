// Fiche d'un associé (/profil/:id) : le projet qu'il souhaite rejoindre, renseigné sur « Mon profil d'associé ».
// Listes fermées identiques à la validation Supabase (associate_details_valid, 2026-12-10c-fiche-associe.sql).
// Rien n'est affiché qui n'a pas été renseigné ; jamais sur la vitrine publique.

export type AssociateRole = 'technique' | 'commercial' | 'marketing' | 'produit' | 'operations' | 'finance' | 'expert';
export type AssociateSector =
  | 'saas' | 'ecommerce' | 'services_b2b' | 'commerce' | 'restauration' | 'artisanat'
  | 'industrie' | 'sante' | 'education' | 'finance' | 'immobilier' | 'impact';
export type AssociateMobility = 'sur_place' | 'distance' | 'mixte';

export const ASSOCIATE_ROLES: ReadonlyArray<{ value: AssociateRole; label: string }> = [
  { value: 'technique', label: 'Associé technique' },
  { value: 'commercial', label: 'Associé commercial' },
  { value: 'marketing', label: 'Associé marketing' },
  { value: 'produit', label: 'Associé produit' },
  { value: 'operations', label: 'Associé opérations' },
  { value: 'finance', label: 'Associé finance' },
  { value: 'expert', label: 'Expert métier' },
];

export const ASSOCIATE_SECTORS: ReadonlyArray<{ value: AssociateSector; label: string }> = [
  { value: 'saas', label: 'SaaS et logiciel' },
  { value: 'ecommerce', label: 'E-commerce' },
  { value: 'services_b2b', label: 'Services aux entreprises' },
  { value: 'commerce', label: 'Commerce et distribution' },
  { value: 'restauration', label: 'Restauration et hôtellerie' },
  { value: 'artisanat', label: 'Artisanat et bâtiment' },
  { value: 'industrie', label: 'Industrie' },
  { value: 'sante', label: 'Santé et bien-être' },
  { value: 'education', label: 'Éducation et formation' },
  { value: 'finance', label: 'Finance et assurance' },
  { value: 'immobilier', label: 'Immobilier' },
  { value: 'impact', label: 'Environnement et impact' },
];

export const ASSOCIATE_MOBILITIES: ReadonlyArray<{ value: AssociateMobility; label: string }> = [
  { value: 'sur_place', label: 'Sur place' },
  { value: 'distance', label: 'À distance' },
  { value: 'mixte', label: 'Sur place et à distance' },
];

export const ASSOCIATE_WANTED_PROJECT_MAX = 300;
export const ASSOCIATE_SECTORS_MAX = 4;

export interface AssociateDetails {
  wantedProject: string;
  role: AssociateRole | null;
  sectors: AssociateSector[];
  mobility: AssociateMobility | null;
}

// Forme enregistrée dans Supabase (profiles.associate_details, jsonb).
export interface AssociateDetailsRow {
  wanted_project?: string;
  role?: string | null;
  sectors?: string[];
  mobility?: string | null;
}

export const EMPTY_ASSOCIATE_DETAILS: AssociateDetails = { wantedProject: '', role: null, sectors: [], mobility: null };

export function parseAssociateDetails(row: AssociateDetailsRow | null | undefined): AssociateDetails {
  return {
    wantedProject: (row?.wanted_project ?? '').slice(0, ASSOCIATE_WANTED_PROJECT_MAX),
    role: ASSOCIATE_ROLES.find(option => option.value === row?.role)?.value ?? null,
    sectors: ASSOCIATE_SECTORS.map(option => option.value).filter(value => row?.sectors?.includes(value)).slice(0, ASSOCIATE_SECTORS_MAX),
    mobility: ASSOCIATE_MOBILITIES.find(option => option.value === row?.mobility)?.value ?? null,
  };
}

export function associateDetailsToRow(details: AssociateDetails): AssociateDetailsRow {
  return {
    wanted_project: details.wantedProject.trim().slice(0, ASSOCIATE_WANTED_PROJECT_MAX),
    role: details.role,
    sectors: details.sectors.slice(0, ASSOCIATE_SECTORS_MAX),
    mobility: details.mobility,
  };
}

export function associateRoleLabel(value: AssociateRole | null | undefined): string {
  return ASSOCIATE_ROLES.find(option => option.value === value)?.label ?? '';
}

export function associateSectorLabels(values: readonly AssociateSector[] | undefined): string[] {
  return ASSOCIATE_SECTORS.filter(option => values?.includes(option.value)).map(option => option.label);
}

export function associateMobilityLabel(value: AssociateMobility | null | undefined): string {
  return ASSOCIATE_MOBILITIES.find(option => option.value === value)?.label ?? '';
}

export function hasAssociateDetails(details: AssociateDetails | null | undefined): boolean {
  return Boolean(details && (details.wantedProject.trim() || details.role || details.sectors.length > 0 || details.mobility));
}
