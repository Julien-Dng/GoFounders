// Grille des offres « reprise » (branche refonte-reprise). Source unique des prix affichés.
// Les droits correspondants sont accordés côté serveur (simulate_purchase / simulate_listing_purchase en
// simulation, webhook Stripe ensuite) : voir supabase/2026-10-20b-offres-reprise.sql.

export type AccountProduct = 'PRO' | 'PREMIUM' | 'MA_ACCESS' | 'MA_PLUS' | 'PRO_DIRECTORY' | 'PRO_ACCOUNT';
// INTRO : mise en relation avec le cédant d'une annonce (payée par le repreneur, après acceptation).
export type ListingProduct = 'FEATURE_7D' | 'FEATURE_30D' | 'VERIFICATION' | 'INTRO';

export interface OfferPrice {
  amount: number;
  label: string;
}

export const OFFER_PRICES: Record<AccountProduct | ListingProduct, OfferPrice> = {
  // Prix de lancement à tester (associés & équipe), sans engagement.
  PRO: { amount: 29, label: '29 € / mois' },
  PREMIUM: { amount: 0, label: 'Sur devis' },
  // Ancien accès repreneur annuel : plus proposé (remplacé par INTRO), gardé pour les accès déjà payés.
  MA_ACCESS: { amount: 149, label: '149 € / an' },
  MA_PLUS: { amount: 390, label: '390 € / an' },
  FEATURE_7D: { amount: 14, label: '14 € (7 jours)' },
  FEATURE_30D: { amount: 49, label: '49 € (30 jours)' },
  VERIFICATION: { amount: 79, label: '79 € une fois' },
  INTRO: { amount: 50, label: '50 €' },
  PRO_DIRECTORY: { amount: 19, label: '19 € / mois' },
  PRO_ACCOUNT: { amount: 199, label: '199 € / mois' },
};

// Oasis Web Agency est redevable de la TVA : tous les prix affichés sont TTC (taux dans backend/app/payments.py).
export const PRICES_TAX_NOTE = 'Prix TTC, TVA de 20 % comprise';

// Générations de l'IA offertes au cédant par annonce (préparation et améliorations), comme LISTING_AI_LIMIT du back Python.
export const LISTING_AI_LIMIT = 5;

// Explication unique de la mise en relation (accueil, /ma, tarifs, fiche d'annonce, FAQ) : à garder identique partout.
export const INTRO_SUMMARY =
  `Les annonces anonymisées sont visibles par tous. Pour ${OFFER_PRICES.INTRO.label} par entreprise, après un engagement de confidentialité, ` +
  'le dossier complet et les coordonnées du cédant s’ouvrent aussitôt (pour un dossier renforcé, après l’accord du cédant, demandé gratuitement).';

// Nouveaux contacts par mois d'un porteur de projet en formule gratuite (à garder identique à
// free_quota_limits dans supabase/2026-11-05-associes-offres.sql).
export const FREE_CONTACTS_PER_MONTH = 5;

// Offres professionnelles (annuaire, compte pro) : essai gratuit, une fois par membre (backend/app/payments.py).
export const PRO_TRIAL_LABEL = '1 mois d’essai gratuit';

// Adresse de contact affichée sur le site (page contact, messages d'erreur). À changer en un seul endroit
// si le nom de domaine change.
export const SUPPORT_EMAIL = 'support@foundeel.com';
