// Indicateurs propres à chaque type d'activité (2026-12-15e-indicateurs-secteur.sql) : listes fermées, toutes
// facultatives et déclarées par le cédant. Les clés et bornes doivent rester identiques à valid_sector_metrics().

export type ActivityKind = 'commerce' | 'restauration' | 'artisanat' | 'services' | 'industrie' | 'ecommerce' | 'abonnement' | 'autre';

export const ACTIVITY_KINDS: ReadonlyArray<{ value: ActivityKind; label: string }> = [
  { value: 'commerce', label: 'Commerce de proximité' },
  { value: 'restauration', label: 'Restauration, café, hôtellerie' },
  { value: 'artisanat', label: 'Artisanat, BTP' },
  { value: 'services', label: 'Services aux entreprises' },
  { value: 'industrie', label: 'Industrie, production' },
  { value: 'ecommerce', label: 'E-commerce' },
  { value: 'abonnement', label: 'Logiciel (SaaS), abonnements' },
  { value: 'autre', label: 'Autre activité' },
];

export type LicenceKind = 'licence_iv' | 'licence_iii' | 'petite_restauration' | 'restauration' | 'aucune';

export const LICENCES: ReadonlyArray<{ value: LicenceKind; label: string }> = [
  { value: 'licence_iv', label: 'Licence IV' },
  { value: 'licence_iii', label: 'Licence III' },
  { value: 'restauration', label: 'Licence restaurant' },
  { value: 'petite_restauration', label: 'Petite licence restaurant' },
  { value: 'aucune', label: 'Aucune licence' },
];

export type NumericMetricKey =
  | 'surface_m2' | 'monthly_rent' | 'lease_years_left' | 'daily_covers' | 'average_basket'
  | 'order_book_months' | 'recurring_clients_pct' | 'top_client_pct' | 'contract_revenue_pct'
  | 'capacity_use_pct' | 'orders_per_month' | 'repeat_customers_pct' | 'mrr' | 'active_customers' | 'churn_pct';

export type SectorMetrics = Partial<Record<NumericMetricKey, number>> & { licence?: LicenceKind };

type MetricUnit = 'eur' | 'eur_month' | 'percent' | 'm2' | 'years' | 'months' | 'count';

export const METRIC_DEFS: Record<NumericMetricKey, { label: string; unit: MetricUnit; max: number; placeholder: string }> = {
  surface_m2: { label: 'Surface (m²)', unit: 'm2', max: 1_000_000, placeholder: 'Ex. 80' },
  monthly_rent: { label: 'Loyer mensuel hors charges (€)', unit: 'eur_month', max: 10_000_000, placeholder: 'Ex. 1 800' },
  lease_years_left: { label: 'Durée restante du bail (années)', unit: 'years', max: 99, placeholder: 'Ex. 6' },
  daily_covers: { label: 'Couverts par jour', unit: 'count', max: 100_000, placeholder: 'Ex. 60' },
  average_basket: { label: 'Panier moyen (€)', unit: 'eur', max: 10_000_000, placeholder: 'Ex. 24' },
  order_book_months: { label: 'Carnet de commandes (mois)', unit: 'months', max: 120, placeholder: 'Ex. 4' },
  recurring_clients_pct: { label: 'Part de clients récurrents (%)', unit: 'percent', max: 100, placeholder: 'Ex. 60' },
  top_client_pct: { label: 'Part du premier client dans le CA (%)', unit: 'percent', max: 100, placeholder: 'Ex. 15' },
  contract_revenue_pct: { label: 'Part du CA sous contrat récurrent (%)', unit: 'percent', max: 100, placeholder: 'Ex. 70' },
  capacity_use_pct: { label: 'Utilisation de la capacité de production (%)', unit: 'percent', max: 100, placeholder: 'Ex. 75' },
  orders_per_month: { label: 'Commandes par mois', unit: 'count', max: 100_000_000, placeholder: 'Ex. 900' },
  repeat_customers_pct: { label: 'Part de clients qui reviennent (%)', unit: 'percent', max: 100, placeholder: 'Ex. 35' },
  mrr: { label: 'Revenu récurrent mensuel, MRR (€)', unit: 'eur_month', max: 100_000_000, placeholder: 'Ex. 12 000' },
  active_customers: { label: 'Clients actifs ou abonnés', unit: 'count', max: 100_000_000, placeholder: 'Ex. 120' },
  churn_pct: { label: 'Désabonnement mensuel (%)', unit: 'percent', max: 100, placeholder: 'Ex. 2' },
};

// Champs proposés au dépôt, dans l'ordre ; le premier renseigné sert d'indicateur sur les cartes.
export const KIND_METRICS: Record<ActivityKind, NumericMetricKey[]> = {
  commerce: ['lease_years_left', 'surface_m2', 'monthly_rent', 'average_basket'],
  restauration: ['daily_covers', 'lease_years_left', 'surface_m2', 'monthly_rent', 'average_basket'],
  artisanat: ['order_book_months', 'recurring_clients_pct', 'top_client_pct', 'monthly_rent'],
  services: ['contract_revenue_pct', 'top_client_pct', 'recurring_clients_pct'],
  industrie: ['order_book_months', 'capacity_use_pct', 'top_client_pct', 'surface_m2'],
  ecommerce: ['orders_per_month', 'average_basket', 'repeat_customers_pct'],
  abonnement: ['mrr', 'active_customers', 'churn_pct'],
  autre: [],
};

// Visiteurs mensuels : seulement pour les activités en ligne (ou non classées).
export function showsVisitors(kind: ActivityKind): boolean {
  return kind === 'ecommerce' || kind === 'abonnement' || kind === 'autre';
}

export function hasLicence(kind: ActivityKind): boolean {
  return kind === 'restauration';
}

const KIND_KEYWORDS: Array<[RegExp, ActivityKind]> = [
  [/saas|logiciel|abonnement|application|plateforme/i, 'abonnement'],
  [/e-?commerce|boutique en ligne|vente en ligne|marketplace|place de marché/i, 'ecommerce'],
  [/restaura|café|bar\b|brasserie|hôtel|hotel|traiteur|pizzeria|snack/i, 'restauration'],
  [/artisan|btp|bâtiment|batiment|plomb|électric|electric|menuis|maçon|macon|couvreur|peintr|charpent/i, 'artisanat'],
  [/industr|usine|production|fabrication|mécanique|mecanique/i, 'industrie'],
  [/service|conseil|cabinet|agence|b2b|formation|nettoyage|transport|logistique/i, 'services'],
  [/commerce|bouche|boutique|magasin|boulang|pâtiss|patiss|boucher|fleur|coiff|librair|épicerie|epicerie|pharma|opticien|tabac|presse/i, 'commerce'],
];

// Type d'activité deviné à partir du secteur (texte libre), quand le cédant ne l'a pas choisi.
export function guessActivityKind(sector: string | null | undefined): ActivityKind {
  const text = sector ?? '';
  return KIND_KEYWORDS.find(([pattern]) => pattern.test(text))?.[1] ?? 'autre';
}

export function isActivityKind(value: unknown): value is ActivityKind {
  return typeof value === 'string' && ACTIVITY_KINDS.some(kind => kind.value === value);
}

export function parseSectorMetrics(value: unknown): SectorMetrics {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const source = value as Record<string, unknown>;
  const metrics: SectorMetrics = {};

  for (const key of Object.keys(METRIC_DEFS) as NumericMetricKey[]) {
    const raw = source[key];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= METRIC_DEFS[key].max) {
      metrics[key] = raw;
    }
  }

  if (LICENCES.some(licence => licence.value === source['licence'])) {
    metrics.licence = source['licence'] as LicenceKind;
  }

  return metrics;
}

function compactEuros(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M€`;
  }
  if (value >= 10_000) {
    return `${Math.round(value / 1000).toLocaleString('fr-FR')} k€`;
  }
  return `${value.toLocaleString('fr-FR')} €`;
}

export function formatMetric(key: NumericMetricKey, value: number): string {
  const number = value.toLocaleString('fr-FR');

  switch (METRIC_DEFS[key].unit) {
    case 'eur': return compactEuros(value);
    case 'eur_month': return `${compactEuros(value)} / mois`;
    case 'percent': return `${number} %`;
    case 'm2': return `${number} m²`;
    case 'years': return `${number} an${value > 1 ? 's' : ''}`;
    case 'months': return `${number} mois`;
    default: return number;
  }
}

// Libellés courts pour les cartes (« Bail : 6 ans restants », « MRR : 12 k€ / mois »…).
const SHORT_LABELS: Record<NumericMetricKey, string> = {
  surface_m2: 'Surface',
  monthly_rent: 'Loyer',
  lease_years_left: 'Durée restante du bail',
  daily_covers: 'Couverts par jour',
  average_basket: 'Panier moyen',
  order_book_months: 'Carnet de commandes',
  recurring_clients_pct: 'Clients récurrents',
  top_client_pct: 'Part du 1er client',
  contract_revenue_pct: 'CA sous contrat',
  capacity_use_pct: 'Capacité utilisée',
  orders_per_month: 'Commandes par mois',
  repeat_customers_pct: 'Clients qui reviennent',
  mrr: 'MRR',
  active_customers: 'Clients actifs',
  churn_pct: 'Désabonnement',
};

export interface MetricFact {
  label: string;
  shortLabel: string;
  value: string;
}

// Indicateurs renseignés, dans l'ordre du type d'activité (puis les autres clés éventuelles).
export function metricFacts(kind: ActivityKind, metrics: SectorMetrics): MetricFact[] {
  const order = [...KIND_METRICS[kind], ...(Object.keys(METRIC_DEFS) as NumericMetricKey[]).filter(key => !KIND_METRICS[kind].includes(key))];
  const facts: MetricFact[] = order
    .filter(key => metrics[key] !== undefined)
    .map(key => ({ label: METRIC_DEFS[key].label.replace(/ \((%|mois|années|m²|€)\)$/, ''), shortLabel: SHORT_LABELS[key], value: formatMetric(key, metrics[key]!) }));

  if (metrics.licence) {
    const label = LICENCES.find(licence => licence.value === metrics.licence)?.label ?? '';
    facts.splice(kind === 'restauration' ? 1 : facts.length, 0, { label: 'Licence', shortLabel: 'Licence', value: label });
  }

  return facts;
}
