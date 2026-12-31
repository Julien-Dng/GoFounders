// GÉNÉRÉ par supabase/outils/generer-fonction-emails.mjs : ne pas modifier ici.
// À coller en entier dans Supabase > Edge Functions, fonction « envoyer-emails ».

// Modèles des e-mails métier. Règle : aucun e-mail ne contient d'information confidentielle (ni contenu de message,
// ni nom d'entreprise) ; seulement le libellé public de l'annonce (secteur, région), un motif de modération et un
// lien vers le site. Les valeurs entre accolades viennent de email_outbox.payload ; une valeur absente est laissée
// vide, et un paragraphe vide n'est pas affiché.

interface Template {
  subject: string;
  paragraphs: readonly string[];
  cta: string;
  path: string;
}

interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const TEMPLATES: Readonly<Record<string, Template>> = {
  new_message: {
    subject: "Vous avez un nouveau message sur Foundeel",
    paragraphs: [
      "Vous avez reçu un nouveau message dans votre messagerie Foundeel.",
      "Pour préserver la confidentialité de vos échanges, son contenu n'est pas reproduit dans cet e-mail.",
    ],
    cta: "Lire le message",
    path: "/messages",
  },
  access_request: {
    subject: "Un repreneur demande l'accès à votre dossier",
    paragraphs: [
      "Un repreneur demande l'accès au dossier de votre annonce « {listing_label} ».",
      "Il s'est présenté et a accepté l'engagement de confidentialité. Consultez son profil, puis acceptez ou refusez sa demande.",
    ],
    cta: "Voir la demande",
    path: "/ma/mes-annonces",
  },
  access_approved: {
    subject: "Le cédant accepte d'échanger avec vous",
    paragraphs: [
      "Bonne nouvelle : le cédant de l'annonce « {listing_label} » a accepté votre demande.",
      "Débloquez la mise en relation pour lire son dossier complet, obtenir ses coordonnées et lui écrire.",
    ],
    cta: "Débloquer la mise en relation",
    path: "/ma/annonce/{listing_id}",
  },
  contact_unlocked: {
    subject: "Un repreneur a ouvert votre dossier",
    paragraphs: [
      "Un repreneur a débloqué le dossier de votre annonce « {listing_label} », après avoir accepté l'engagement de confidentialité.",
      "Il peut lire votre dossier complet, voir vos coordonnées et vous écrire dans la messagerie. Son nom figure dans votre espace « Mes annonces ».",
    ],
    cta: "Voir qui a ouvert mon dossier",
    path: "/ma/mes-annonces",
  },
  project_invite: {
    subject: "Un porteur de projet vous ouvre son projet",
    paragraphs: [
      "Un porteur de projet a consulté votre profil d'associé et vous donne accès à la partie confidentielle de son projet.",
      "Pour préserver la confidentialité, ses détails ne figurent pas dans cet e-mail. Ils peuvent demander d'accepter d'abord un engagement de confidentialité.",
    ],
    cta: "Découvrir le projet",
    path: "/profil/{project_id}",
  },
  access_refused: {
    subject: "Votre demande d'accès n'a pas été retenue",
    paragraphs: [
      "Le cédant de l'annonce « {listing_label} » n'a pas donné suite à votre demande d'accès.",
      "D'autres entreprises sont à reprendre sur Foundeel.",
    ],
    cta: "Voir les annonces",
    path: "/ma",
  },
  listing_published: {
    subject: "Votre annonce est en ligne",
    paragraphs: [
      "Votre annonce « {listing_label} » a été relue par notre équipe : elle est maintenant visible des repreneurs.",
      "Vous serez prévenu à chaque demande d'accès à votre dossier.",
    ],
    cta: "Voir mon annonce",
    path: "/ma/annonce/{listing_id}",
  },
  listing_changes_requested: {
    subject: "Votre annonce est à corriger",
    paragraphs: [
      "Votre annonce « {listing_label} » n'est pas encore publiée : notre équipe vous demande une correction.",
      "{reason}",
      "Modifiez votre annonce depuis « Mes annonces », puis renvoyez-la en relecture. Elle sera publiée après validation.",
    ],
    cta: "Corriger mon annonce",
    path: "/ma/mes-annonces",
  },
  listing_rejected: {
    subject: "Votre annonce a été refusée",
    paragraphs: [
      "Votre annonce « {listing_label} » a été refusée par notre équipe, pour la raison suivante :",
      "{reason}",
      "Cette décision est définitive. Si vous pensez qu'il s'agit d'une erreur, écrivez-nous depuis la page contact.",
    ],
    cta: "Mes annonces",
    path: "/ma/mes-annonces",
  },
  listing_withdrawn: {
    subject: "Votre annonce a été retirée",
    paragraphs: [
      "Votre annonce « {listing_label} » a été retirée par la modération, pour la raison suivante :",
      "{reason}",
      "Contactez-nous depuis la page contact si vous souhaitez la remettre en ligne.",
    ],
    cta: "Mes annonces",
    path: "/ma/mes-annonces",
  },
  inquiry_received: {
    subject: "Un repreneur demande l'accès à votre dossier",
    paragraphs: [
      "Un repreneur demande l'accès au dossier de votre annonce « {listing_label} ». Il présente son budget et son projet de reprise.",
      "Votre dossier est renforcé : il ne peut payer qu'après votre accord. Répondez sous 72 heures, sinon sa demande expirera.",
    ],
    cta: "Voir la demande",
    path: "/ma/mes-annonces",
  },
  inquiry_reminder: {
    subject: "Une demande d'accès attend votre réponse",
    paragraphs: [
      "Un repreneur attend votre réponse pour le dossier de votre annonce « {listing_label} ».",
      "Sans réponse sous 48 heures, sa demande expirera.",
    ],
    cta: "Répondre à la demande",
    path: "/ma/mes-annonces",
  },
  inquiry_approved: {
    subject: "Le cédant accepte votre demande d'accès",
    paragraphs: [
      "Le cédant de l'annonce « {listing_label} » a accepté votre demande d'accès.",
      "Vous pouvez maintenant accepter l'engagement de confidentialité et débloquer le dossier complet, si vous le souhaitez. Aucun montant n'a été débité.",
    ],
    cta: "Voir l'annonce",
    path: "/ma/annonce/{listing_id}",
  },
  inquiry_refused: {
    subject: "Votre demande d'accès n'a pas été retenue",
    paragraphs: [
      "Le cédant de l'annonce « {listing_label} » n'a pas donné suite à votre demande d'accès. Aucun montant n'a été débité.",
      "D'autres entreprises sont à reprendre sur Foundeel.",
    ],
    cta: "Voir les annonces",
    path: "/ma",
  },
  inquiry_expired: {
    subject: "Votre demande d'accès a expiré",
    paragraphs: [
      "Le cédant de l'annonce « {listing_label} » n'a pas répondu sous 72 heures. Aucun montant n'a été débité.",
      "Vous pouvez renouveler votre demande depuis l'annonce.",
    ],
    cta: "Voir l'annonce",
    path: "/ma/annonce/{listing_id}",
  },
  availability_reminder: {
    subject: "Votre entreprise est-elle toujours à vendre ?",
    paragraphs: [
      "Confirmez que l'entreprise de votre annonce « {listing_label} » est toujours à vendre.",
      "Sans confirmation d'ici 3 jours, l'annonce sera retirée des résultats. Vous pourrez la réactiver à tout moment.",
    ],
    cta: "Confirmer la disponibilité",
    path: "/ma/mes-annonces",
  },
  listing_suspended: {
    subject: "Votre annonce est suspendue",
    paragraphs: [
      "Sans confirmation de disponibilité depuis 30 jours, votre annonce « {listing_label} » est retirée des résultats.",
      "Les repreneurs qui ont débloqué votre dossier le gardent. Confirmez que l'entreprise est toujours à vendre pour remettre l'annonce en ligne.",
    ],
    cta: "Confirmer et réactiver",
    path: "/ma/mes-annonces",
  },
  credit_granted: {
    subject: "Un crédit de 50 € vous est accordé",
    paragraphs: [
      "Un cédant n'a pas répondu sous 7 jours à votre premier message. Après vérification, notre équipe vous accorde un crédit de 50 €.",
      "Il remplace le paiement du dossier d'une autre entreprise, au moment de le débloquer. Il ne donne pas lieu à un remboursement bancaire.",
    ],
    cta: "Explorer les entreprises",
    path: "/ma",
  },
  credit_denied: {
    subject: "Votre crédit n'a pas été accordé",
    paragraphs: [
      "Après vérification, notre équipe n'accorde pas de crédit pour le dossier concerné, pour la raison suivante :",
      "{reason}",
      "Vous pouvez nous écrire depuis la page contact si vous pensez qu'il s'agit d'une erreur.",
    ],
    cta: "Mes dossiers",
    path: "/ma/dossiers",
  },
  listing_restored: {
    subject: "Votre annonce est de nouveau en ligne",
    paragraphs: [
      "Votre annonce « {listing_label} » est de nouveau visible des repreneurs.",
    ],
    cta: "Voir mon annonce",
    path: "/ma/annonce/{listing_id}",
  },
};

const FOOTER = 'Foundeel · Vous recevez cet e-mail car vous avez un compte sur Foundeel. Réglez vos e-mails dans Paramètres.';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#x27;');
}

function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

/** Texte et HTML d'un e-mail, ou null pour un modèle inconnu. */
function render(
  templateName: string,
  payload: Record<string, unknown> | null,
  siteUrl: string,
  recipientName?: string | null,
): RenderedEmail | null {
  const template = Object.hasOwn(TEMPLATES, templateName) ? TEMPLATES[templateName] : undefined;
  if (!template) {
    return null;
  }

  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(payload ?? {})) {
    if (value !== null && value !== undefined) {
      values[key] = String(value);
    }
  }

  const paragraphs = template.paragraphs.map(paragraph => fill(paragraph, values)).filter(paragraph => paragraph.trim());
  const link = siteUrl.replace(/\/+$/, '') + fill(template.path, values);
  const greeting = recipientName ? `Bonjour ${recipientName},` : 'Bonjour,';

  const text = [greeting, ...paragraphs, `${template.cta} : ${link}`, '—', FOOTER].join('\n\n');
  const body = paragraphs.map(paragraph => `<p style="margin:0 0 16px">${escapeHtml(paragraph)}</p>`).join('');
  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;color:#1E2633;max-width:560px;margin:0 auto;padding:24px;line-height:1.5">' +
    `<p style="margin:0 0 16px">${escapeHtml(greeting)}</p>${body}` +
    `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#2450E8;color:#ffffff;padding:12px 20px;` +
    `border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(template.cta)}</a></p>` +
    `<p style="margin:32px 0 0;font-size:13px;color:#4A5463">${escapeHtml(FOOTER)}</p></div>`;

  return { subject: template.subject, text, html };
}

// Envoi d'un lot d'e-mails de la file email_outbox (supabase/2026-12-29-emails-supabase.sql) :
// claim_pending_emails réserve le lot, Resend envoie, finish_email rend compte de chaque envoi.

const RESEND_API = 'https://api.resend.com/emails';
const BATCH_SIZE = 20;

interface SendConfig {
  supabaseUrl: string;
  serviceKey: string;
  resendKey: string;
  from: string;
  siteUrl: string;
}

interface PendingEmail {
  id: string;
  template: string;
  payload: Record<string, unknown> | null;
  attempts: number;
  email: string | null;
  display_name: string | null;
}

interface SendReport {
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
async function sendPending(config: SendConfig, fetchFn: Fetch = fetch): Promise<SendReport> {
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

// Fonction Supabase « envoyer-emails » : appelée toutes les minutes par pg_cron (trigger_email_sending,
// supabase/2026-12-29-emails-supabase.sql), elle envoie avec Resend les e-mails de la file email_outbox.
// Déployée sans vérification du jeton Supabase : elle n'accepte que les appels portant le secret CRON_SECRET.
// Secrets (Edge Functions > Secrets) : RESEND_API_KEY, RESEND_FROM, SITE_URL, CRON_SECRET.
// SUPABASE_URL et la clé secrète (SUPABASE_SECRET_KEYS, ou l'ancienne SUPABASE_SERVICE_ROLE_KEY) sont fournis par Supabase.

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function sameSecret(given: string, expected: string): boolean {
  if (given.length !== expected.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < given.length; index++) {
    difference |= given.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

// Nouvelles clés de Supabase (objet JSON, clé « default »), sinon l'ancienne clé service_role.
function secretKey(): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, unknown>;
    const key = keys['default'] ?? Object.values(keys)[0];
    if (typeof key === 'string' && key) {
      return key;
    }
  } catch {
    // Valeur illisible : on se rabat sur l'ancienne clé.
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
}

Deno.serve(async request => {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  if (request.method !== 'POST' || secret.length < 32 || !sameSecret(request.headers.get('x-cron-secret') ?? '', secret)) {
    return json({ error: 'Accès refusé' }, 401);
  }

  const resendKey = Deno.env.get('RESEND_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = secretKey();
  if (!resendKey || !supabaseUrl || !serviceKey) {
    return json({ error: 'RESEND_API_KEY, SUPABASE_URL ou clé secrète Supabase manquant' }, 503);
  }

  try {
    const report = await sendPending({
      supabaseUrl,
      serviceKey,
      resendKey,
      from: Deno.env.get('RESEND_FROM') ?? 'Foundeel <noreply@foundeel.com>',
      siteUrl: Deno.env.get('SITE_URL') ?? 'https://foundeel.com',
    });
    return json({ ...report });
  } catch (error) {
    console.error('File d’e-mails indisponible', error);
    return json({ error: 'File d’e-mails indisponible' }, 500);
  }
});
