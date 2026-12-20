// Dossiers standards et renforcés, délais et crédit (supabase/2026-12-20-dossiers-renforces-delais-credit.sql).
// Les durées doivent rester alignées sur process_ma_deadlines() et sur les conditions générales.

export type ConfidentialityMode = 'standard' | 'reinforced';

export const CONFIDENTIALITY_MODES: ReadonlyArray<{ value: ConfidentialityMode; label: string; description: string }> = [
  {
    value: 'standard',
    label: 'Standard',
    description: 'Le repreneur accepte l’engagement de confidentialité et paie : le dossier et vos coordonnées s’ouvrent aussitôt. Vous êtes prévenu à chaque ouverture',
  },
  {
    value: 'reinforced',
    label: 'Renforcé',
    description: 'Le repreneur vous envoie d’abord une demande gratuite (nom, ville, présentation, budget et projet). Vous acceptez ou refusez sous 72 heures ; il ne peut payer qu’après votre accord',
  },
];

// Demande préalable : relance du cédant après 24 h, expiration après 72 h.
export const INQUIRY_REMINDER_HOURS = 24;
export const INQUIRY_EXPIRY_HOURS = 72;
// Disponibilité confirmée tous les 30 jours, rappel 3 jours avant.
export const AVAILABILITY_DAYS = 30;
export const AVAILABILITY_REMINDER_DAYS = 27;
// Crédit : 7 jours après le premier message du repreneur sans réponse du cédant.
export const CREDIT_REPLY_DAYS = 7;

export function isConfidentialityMode(value: unknown): value is ConfidentialityMode {
  return value === 'standard' || value === 'reinforced';
}

const DAY_MS = 86_400_000;

// Date limite de confirmation de la disponibilité.
export function availabilityDueAt(confirmedAt: string | null | undefined): Date | null {
  return confirmedAt ? new Date(new Date(confirmedAt).getTime() + AVAILABILITY_DAYS * DAY_MS) : null;
}

// Confirmation à demander maintenant (à partir du 27e jour).
export function availabilityReminderDue(confirmedAt: string | null | undefined, now = Date.now()): boolean {
  return !!confirmedAt && new Date(confirmedAt).getTime() + AVAILABILITY_REMINDER_DAYS * DAY_MS <= now;
}

// « 2 jours », « 5 heures », « moins d'une heure » : temps restant avant une échéance.
export function remainingLabel(deadline: string | Date, now = Date.now()): string {
  const left = new Date(deadline).getTime() - now;
  if (left <= 0) {
    return 'délai écoulé';
  }
  const hours = Math.floor(left / 3_600_000);
  if (hours >= 48) {
    return `${Math.floor(hours / 24)} jours`;
  }
  if (hours >= 1) {
    return `${hours} heure${hours > 1 ? 's' : ''}`;
  }
  return 'moins d’une heure';
}
