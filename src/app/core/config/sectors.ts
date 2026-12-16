// Secteurs : une seule liste fermée pour tout le site (projets, annonces, recherche de reprise), identique à la
// validation Supabase (2026-12-17b-listes-fermees.sql, générée par supabase/outils/generer-listes-fermees.mjs).
// Les libellés sont les valeurs enregistrées. Les secteurs souhaités par un associé (associate-details.ts) en sont un
// sous-ensemble, avec les mêmes libellés : le score de compatibilité les compare directement.
// Budgets et chiffres d'affaires : tranches fermées.

export const SECTORS: ReadonlyArray<string> = [
  'SaaS et logiciel',
  'E-commerce',
  'Services aux entreprises',
  'Commerce et distribution',
  'Restauration et hôtellerie',
  'Métiers de bouche',
  'Artisanat et bâtiment',
  'Industrie',
  'Santé et bien-être',
  'Éducation et formation',
  'Finance et assurance',
  'Immobilier',
  'Environnement et impact',
  'Transport et logistique',
  'Tourisme et loisirs',
  'Médias, marketing et communication',
  'Agriculture et agroalimentaire',
  'Beauté et services à la personne',
  'Autre',
];

// Budget de reprise ou ordre de grandeur de l'entreprise à céder.
export const BUDGET_RANGES: ReadonlyArray<string> = [
  'Moins de 100 k€',
  '100 à 300 k€',
  '300 k€ à 1 M€',
  '1 à 3 M€',
  '3 à 10 M€',
  'Plus de 10 M€',
];

export function isSector(value: string | null | undefined): boolean {
  return !value || SECTORS.includes(value);
}

export function isBudgetRange(value: string | null | undefined): boolean {
  return !value || BUDGET_RANGES.includes(value);
}

/** Message lisible quand Supabase refuse une valeur hors liste (VALEUR_HORS_LISTE, détail = type de liste). */
export function closedListError(message: string | null | undefined): string | null {
  if (!message?.includes('VALEUR_HORS_LISTE')) return null;
  return 'Choisissez le secteur, le département, la région ou la tranche dans la liste proposée.';
}
