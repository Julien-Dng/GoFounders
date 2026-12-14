// Fiche d'un professionnel de l'annuaire (/pros/:id) : informations choisies dans des listes fermées, identiques à
// la validation Supabase (pro_details_valid, 2026-12-10b-fiche-pro.sql). Rien n'est affiché qui n'a pas été renseigné.

export type ProService =
  | 'preparer_cession' | 'valoriser' | 'rechercher_repreneur' | 'negociation'
  | 'audit' | 'juridique' | 'fiscalite' | 'financement';
export type ProClientType = 'tpe' | 'pme' | 'cession' | 'reprise' | 'fonds_commerce' | 'en_ligne';
export type ProCoverage = 'regional' | 'national';
export type ProServiceIcon = 'document' | 'chart' | 'search' | 'handshake' | 'check' | 'scale' | 'percent' | 'coins';

export const PRO_SERVICES: ReadonlyArray<{ value: ProService; label: string; icon: ProServiceIcon }> = [
  { value: 'preparer_cession', label: 'Préparer la cession', icon: 'document' },
  { value: 'valoriser', label: 'Valoriser l’entreprise', icon: 'chart' },
  { value: 'rechercher_repreneur', label: 'Rechercher un repreneur', icon: 'search' },
  { value: 'negociation', label: 'Accompagner la négociation', icon: 'handshake' },
  { value: 'audit', label: 'Audit d’acquisition', icon: 'check' },
  { value: 'juridique', label: 'Actes et protocole de cession', icon: 'scale' },
  { value: 'fiscalite', label: 'Fiscalité de la cession', icon: 'percent' },
  { value: 'financement', label: 'Financement de la reprise', icon: 'coins' },
];

export const PRO_CLIENT_TYPES: ReadonlyArray<{ value: ProClientType; label: string }> = [
  { value: 'tpe', label: 'TPE' },
  { value: 'pme', label: 'PME' },
  { value: 'cession', label: 'Cession' },
  { value: 'reprise', label: 'Reprise' },
  { value: 'fonds_commerce', label: 'Fonds de commerce' },
  { value: 'en_ligne', label: 'Activités en ligne' },
];

export const PRO_COVERAGES: ReadonlyArray<{ value: ProCoverage; label: string }> = [
  { value: 'regional', label: 'Intervient dans sa région' },
  { value: 'national', label: 'Intervient dans toute la France' },
];

export const PRO_TAGLINE_MAX = 90;

export interface ProDetails {
  tagline: string;
  services: ProService[];
  clientTypes: ProClientType[];
  coverage: ProCoverage | null;
  // Modes d'intervention, cumulables : sur place, à distance (au moins un, demandé dès l'inscription).
  onSite: boolean;
  remote: boolean;
}

// Forme enregistrée dans Supabase (profiles.pro_details, jsonb).
export interface ProDetailsRow {
  tagline?: string;
  services?: string[];
  client_types?: string[];
  coverage?: string | null;
  on_site?: boolean;
  remote?: boolean;
}

export const EMPTY_PRO_DETAILS: ProDetails = { tagline: '', services: [], clientTypes: [], coverage: null, onSite: false, remote: false };

export function parseProDetails(row: ProDetailsRow | null | undefined): ProDetails {
  return {
    tagline: (row?.tagline ?? '').slice(0, PRO_TAGLINE_MAX),
    services: PRO_SERVICES.map(option => option.value).filter(value => row?.services?.includes(value)),
    clientTypes: PRO_CLIENT_TYPES.map(option => option.value).filter(value => row?.client_types?.includes(value)),
    coverage: PRO_COVERAGES.find(option => option.value === row?.coverage)?.value ?? null,
    // Fiches antérieures à 2026-12-14 : « remote » seul voulait dire « sur place », ou « à distance et sur place ».
    onSite: row?.on_site === true || (row?.on_site === undefined && typeof row?.remote === 'boolean'),
    remote: row?.remote === true,
  };
}

export function proDetailsToRow(details: ProDetails): ProDetailsRow {
  return {
    tagline: details.tagline.trim().slice(0, PRO_TAGLINE_MAX),
    services: details.services,
    client_types: details.clientTypes,
    coverage: details.coverage,
    on_site: details.onSite,
    remote: details.remote,
  };
}

// « Sur place », « À distance » ou « Sur place et à distance » ; vide si rien n'est renseigné.
export function proModesLabel(details: Pick<ProDetails, 'onSite' | 'remote'>): string {
  return details.onSite && details.remote ? 'Sur place et à distance'
    : details.onSite ? 'Sur place'
    : details.remote ? 'À distance'
    : '';
}
