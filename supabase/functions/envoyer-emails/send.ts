// Envoi d'un lot d'e-mails de la file email_outbox (supabase/2026-12-29-emails-supabase.sql) :
// claim_pending_emails réserve le lot, Resend envoie, finish_email rend compte de chaque envoi.
import { render, type RenderedEmail } from './templates.ts';

export const RESEND_API = 'https://api.resend.com/emails';
export const BATCH_SIZE = 20;

export interface SendConfig {
  supabaseUrl: string;
  serviceKey: string;
  resendKey: string;
  from: string;
  siteUrl: string;
}

export interface PendingEmail {
  id: string;
  template: string;
  payload: Record<string, unknown> | null;
  attempts: number;
  email: string | null;
  display_name: string | null;
}

export interface SendReport {
  sent: number;
  failed: number;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

async function rpc<T>(config: SendConfig, fetchFn: Fetch, name: string, args: Record<string, unknown>): Promise<T> {
  const response = await fetchFn(`${config.supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      // Seule l'ancienne clé service_role est un jeton (eyJ…) ; une clé sb_secret_… passe par apikey seulement.
      ...(config.serviceKey.startsWith('eyJ') ? { Authorization: `Bearer ${config.serviceKey}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!response.ok) {
    throw new Error(`Supabase ${name} (${response.status}) : ${(await response.text()).slice(0, 200)}`);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function sendWithResend(config: SendConfig, fetchFn: Fetch, to: string, email: RenderedEmail): Promise<void> {
  const response = await fetchFn(RESEND_API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: config.from, to: [to], subject: email.subject, text: email.text, html: email.html }),
  });
  if (!response.ok) {
    throw new Error(`Resend (${response.status}) : ${(await response.text()).slice(0, 200)}`);
  }
}

function finish(config: SendConfig, fetchFn: Fetch, id: string, sent: boolean, error?: string, final = false): Promise<unknown> {
  return rpc(config, fetchFn, 'finish_email', { p_id: id, p_sent: sent, p_error: error ?? null, p_final: final });
}

/** Envoie un lot d'e-mails en attente. Un e-mail en échec ne bloque pas les suivants ; il sera retenté plus tard. */
export async function sendPending(config: SendConfig, fetchFn: Fetch = fetch): Promise<SendReport> {
  const items = (await rpc<PendingEmail[] | null>(config, fetchFn, 'claim_pending_emails', { p_limit: BATCH_SIZE })) ?? [];
  const report: SendReport = { sent: 0, failed: 0 };

  for (const item of items) {
    try {
      if (!item.email) {
        report.failed++;
        await finish(config, fetchFn, item.id, false, 'Adresse e-mail introuvable', true);
        continue;
      }
      // Comptes de démonstration (@….test) : adresses inexistantes, dont les rejets abîmeraient la réputation du domaine.
      if (item.email.trim().toLowerCase().endsWith('.test')) {
        await finish(config, fetchFn, item.id, false, 'Compte de démonstration', true);
        continue;
      }
      const firstName = (item.display_name ?? '').trim().split(' ')[0] || null;
      const email = render(item.template, item.payload, config.siteUrl, firstName);
      if (!email) {
        report.failed++;
        await finish(config, fetchFn, item.id, false, `Modèle inconnu : ${item.template}`, true);
        continue;
      }
      await sendWithResend(config, fetchFn, item.email, email);
    } catch (error) {
      report.failed++;
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`Envoi d'e-mail impossible (${item.id}) : ${message}`);
      try {
        await finish(config, fetchFn, item.id, false, message);
      } catch {
        // Le verrou de 5 minutes expirera et l'e-mail sera repris au lot suivant.
      }
      continue;
    }

    // Envoyé : un compte rendu impossible n'en fait pas un échec (il partirait deux fois).
    report.sent++;
    try {
      await finish(config, fetchFn, item.id, true);
    } catch (error) {
      console.error(`E-mail ${item.id} envoyé, mais non marqué comme tel`, error);
    }
  }

  return report;
}
