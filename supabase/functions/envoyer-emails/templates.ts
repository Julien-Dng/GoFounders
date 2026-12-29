// Modèles des e-mails métier. Règle : aucun e-mail ne contient d'information confidentielle (ni contenu de message,
// ni nom d'entreprise) ; seulement le libellé public de l'annonce (secteur, région), un motif de modération et un
// lien vers le site. Les valeurs entre accolades viennent de email_outbox.payload ; une valeur absente est laissée
// vide, et un paragraphe vide n'est pas affiché.

export interface Template {
  subject: string;
  paragraphs: readonly string[];
  cta: string;
  path: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

export const TEMPLATES: Readonly<Record<string, Template>> = {
  new_message: {
    subject: "Vous avez un nouveau message sur GoFounders",
    paragraphs: [
      "Vous avez reçu un nouveau message dans votre messagerie GoFounders.",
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
      "D'autres entreprises sont à reprendre sur GoFounders.",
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
      "D'autres entreprises sont à reprendre sur GoFounders.",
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

const FOOTER = 'GoFounders · Vous recevez cet e-mail car vous avez un compte sur GoFounders. Réglez vos e-mails dans Paramètres.';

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
export function render(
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
