// Engagements de confidentialité (NDA) types : projet (porteur ↔ associé) et reprise (cédant ↔ repreneur).
// Un texte de base, complété par des options choisies par celui qui protège ses informations, dans une liste
// fermée (NdaOptions) : chaque phrase possible est relue une fois par l'avocat, jamais de texte libre ni généré.
// GoFounders n'est pas partie à l'engagement : la société éditrice n'y est pas nommée (voir les mentions légales).
//
// TEXTE PROVISOIRE : à faire valider par un avocat avant la mise en ligne.
// Toute modification du texte = nouvelle version (NDA_VERSION, MA_NDA_VERSION). Les options acceptées sont
// enregistrées par Supabase avec la preuve (snapshot.nda_options, 2026-12-09b-options-nda.sql).

export const NDA_VERSION = 'v1-provisoire-2026-12-09';

export const NDA_DURATION_CHOICES = [2, 3, 5] as const;
export type NdaDurationYears = (typeof NDA_DURATION_CHOICES)[number];

export interface NdaOptions {
  // Durée des obligations après la dernière communication d'informations confidentielles.
  durationYears: NdaDurationYears;
  // Interdiction de démarcher salariés, clients, fournisseurs ou partenaires pendant cette durée.
  nonSolicitation: boolean;
  // Engagement réciproque : l'autre partie protège aussi ce qu'on lui confie.
  mutual: boolean;
}

export const DEFAULT_NDA_OPTIONS: NdaOptions = { durationYears: 3, nonSolicitation: false, mutual: false };

// Forme enregistrée dans Supabase (projects.nda_options, ma_listings.nda_options, colonne jsonb).
export interface NdaOptionsRow {
  duration_years?: number;
  non_solicitation?: boolean;
  mutual?: boolean;
}

export function parseNdaOptions(row: NdaOptionsRow | null | undefined): NdaOptions {
  const duration = NDA_DURATION_CHOICES.find(choice => choice === row?.duration_years) ?? DEFAULT_NDA_OPTIONS.durationYears;
  return { durationYears: duration, nonSolicitation: row?.non_solicitation === true, mutual: row?.mutual === true };
}

export function ndaOptionsToRow(options: NdaOptions): Required<NdaOptionsRow> {
  return { duration_years: options.durationYears, non_solicitation: options.nonSolicitation, mutual: options.mutual };
}

// Résumé lisible des options (preuve téléchargeable, aperçu).
export function ndaOptionsSummary(options: NdaOptions): string[] {
  return [
    `Durée : ${options.durationYears} ans après la dernière communication`,
    `Non-sollicitation : ${options.nonSolicitation ? 'oui' : 'non'}`,
    `Engagement réciproque : ${options.mutual ? 'oui' : 'non'}`,
  ];
}

function durationParagraph(options: NdaOptions): string {
  return `Le présent engagement prend effet à son acceptation en ligne. Les obligations de confidentialité durent pendant les échanges entre les Parties puis pendant ${options.durationYears} ans après la dernière communication d'Informations confidentielles, et aussi longtemps qu'une information relève du secret des affaires (articles L. 151-1 et suivants du Code de commerce).`;
}

function proofParagraph(subject: string, accepter: string): string {
  return `L'acceptation en ligne a la même valeur qu'une signature manuscrite (articles 1366 et 1367 du Code civil). GoFounders enregistre l'identité des comptes, ${subject}, la version du texte et les options retenues, la date et l'heure, l'adresse IP et le navigateur ${accepter}, et les conserve tant que les comptes des Parties existent, puis jusqu'à 10 ans après l'acceptation, pour la preuve, sur la base de l'intérêt légitime des Parties. Chaque Partie peut en obtenir une copie.`;
}

export interface NdaParties {
  ownerName: string;
  associateName: string;
  projectName: string;
}

export interface NdaArticle {
  title: string;
  paragraphs: string[];
}

export function ndaArticles(parties: NdaParties, options: NdaOptions = DEFAULT_NDA_OPTIONS): NdaArticle[] {
  const { ownerName, associateName, projectName } = parties;
  const obligations = [
    "L'Associé s'engage à : garder les Informations confidentielles strictement secrètes et ne pas les communiquer à un tiers ; ne les utiliser que pour la Finalité ; ne pas développer ni exploiter, seul ou avec d'autres, un projet reprenant de façon substantielle les Informations confidentielles ; ne déposer aucun titre de propriété intellectuelle portant sur elles ; ne pas les copier ni en faire de captures, sauf ce qui est strictement nécessaire à la Finalité ; les protéger avec au moins le même soin que ses propres informations confidentielles ; ne les communiquer à ses conseils (avocat, expert-comptable) que s'ils sont tenus au secret ; prévenir sans délai le Porteur de projet de toute divulgation ou utilisation non autorisée.",
  ];
  if (options.nonSolicitation) {
    obligations.push(`Pendant les échanges puis pendant ${options.durationYears} ans après la dernière communication d'Informations confidentielles, l'Associé s'interdit en outre, directement ou par personne interposée, pour son compte ou celui d'un tiers, de démarcher les clients, partenaires et collaborateurs du Projet dont il a eu connaissance grâce aux Informations confidentielles.`);
  }
  if (options.mutual) {
    obligations.push("Le présent engagement est réciproque : le Porteur de projet est tenu des mêmes obligations, dans les mêmes conditions, pour les informations confidentielles que l'Associé lui communique (notamment son parcours, ses projets et sa situation financière).");
  }

  return [
    {
      title: 'Parties et préambule',
      paragraphs: [
        `Entre ${ownerName}, porteur du projet « ${projectName} » (le Porteur de projet), et ${associateName} (l'Associé), tous deux utilisateurs de la plateforme GoFounders (GoFounders).`,
        "L'Associé souhaite étudier la possibilité de rejoindre le Projet, notamment en qualité d'associé, de co-fondateur ou de collaborateur (la Finalité). Le Porteur de projet accepte de lui communiquer des informations confidentielles à la condition que l'Associé s'engage à les garder secrètes et à ne les utiliser que pour la Finalité.",
      ],
    },
    {
      title: 'Article 1 – Informations confidentielles',
      paragraphs: [
        "Toutes les informations relatives au Projet communiquées par le Porteur de projet à l'Associé à compter de l'acceptation du présent engagement, quels qu'en soient la forme et le support : notamment la partie confidentielle de la fiche du Projet, le concept détaillé, le produit et son code, le savoir-faire, les données de marché, les clients, prospects et partenaires, les informations financières et la stratégie, ainsi que les échanges dans la messagerie GoFounders et lors des rendez-vous liés à la Finalité.",
      ],
    },
    {
      title: "Article 2 – Obligations de l'Associé",
      paragraphs: obligations,
    },
    {
      title: 'Article 3 – Exceptions',
      paragraphs: [
        "Ces obligations ne s'appliquent pas aux informations dont l'Associé prouve qu'elles étaient déjà publiques ou le sont devenues sans faute de sa part, qu'il détenait déjà licitement sans obligation de confidentialité, qu'un tiers libre de les divulguer lui a transmises, ou qu'il a développées de façon indépendante. Une idée générale ou un concept largement connu ne devient pas confidentiel du seul fait qu'il figure dans le Projet.",
        "Si la loi ou une autorité impose une divulgation, l'Associé prévient le Porteur de projet dès que possible et ne divulgue que ce qui est strictement exigé.",
      ],
    },
    {
      title: 'Article 4 – Restitution, absence de droits et de contrat',
      paragraphs: [
        "À la demande du Porteur de projet, ou dès que l'Associé renonce à rejoindre le Projet, l'Associé cesse d'utiliser les Informations confidentielles et restitue ou détruit sous 15 jours les documents et copies qui les contiennent. La fin de l'accès sur GoFounders ne met pas fin à ses obligations.",
        "Les Informations confidentielles restent la propriété du Porteur de projet ; leur communication ne confère aucun droit ni licence à l'Associé. Le présent engagement n'oblige aucune Partie à conclure un accord d'association ou tout autre contrat ; une éventuelle entrée au capital sera négociée dans un document distinct.",
      ],
    },
    {
      title: 'Article 5 – Durée',
      paragraphs: [durationParagraph(options)],
    },
    {
      title: 'Article 6 – Manquement',
      paragraphs: [
        "Tout manquement engage la responsabilité de l'Associé et l'oblige à réparer l'intégralité du préjudice subi par le Porteur de projet, qui peut aussi demander en justice toute mesure pour faire cesser la divulgation ou l'utilisation non autorisée.",
      ],
    },
    {
      title: 'Article 7 – Rôle de GoFounders, preuve et données personnelles',
      paragraphs: [
        "GoFounders n'est pas partie au présent engagement : elle met ce modèle type à disposition et conserve la preuve de son acceptation. Elle ne fournit aucun conseil juridique et ne garantit ni l'exécution de l'engagement, ni l'issue d'un litige. Pour un accord sur mesure, les Parties peuvent être mises en relation avec les experts juridiques partenaires de GoFounders.",
        proofParagraph('le Projet', "de l'Associé"),
      ],
    },
    {
      title: 'Article 8 – Droit applicable',
      paragraphs: [
        "Le présent engagement est soumis au droit français. Les Parties recherchent d'abord une solution amiable ; à défaut, le litige est porté devant la juridiction compétente selon les règles de droit commun.",
      ],
    },
  ];
}

export interface NdaProof {
  version: string;
  acceptedAt: string;
  ip?: string | null;
  userAgent?: string | null;
  // Options enregistrées avec la preuve (absentes des engagements acceptés avant les options : texte par défaut).
  options?: NdaOptions;
}

// Texte complet + preuve d'acceptation, pour le fichier téléchargeable par chaque Partie.
export function ndaProofDocument(parties: NdaParties, proof: NdaProof): string {
  const acceptedAt = new Date(proof.acceptedAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'medium' });
  const lines = [
    'ENGAGEMENT DE CONFIDENTIALITÉ — PREUVE D\'ACCEPTATION',
    '',
    `Projet : ${parties.projectName}`,
    `Porteur de projet : ${parties.ownerName}`,
    `Associé : ${parties.associateName}`,
    `Version du texte : ${proof.version}`,
    `Accepté le : ${acceptedAt}`,
    `Adresse IP : ${proof.ip || 'non enregistrée'}`,
    `Navigateur : ${proof.userAgent || 'non enregistré'}`,
    ...ndaOptionsSummary(proof.options ?? DEFAULT_NDA_OPTIONS),
    '',
    '----------------------------------------',
    '',
  ];

  for (const article of ndaArticles(parties, proof.options ?? DEFAULT_NDA_OPTIONS)) {
    lines.push(article.title.toUpperCase(), '', ...article.paragraphs.flatMap(paragraph => [paragraph, '']));
  }

  lines.push('----------------------------------------', 'Document généré par GoFounders, qui n’est pas partie à cet engagement.');
  return lines.join('\n');
}

export function downloadTextFile(fileName: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------------------------------------
// Engagement de confidentialité accepté par un repreneur avant d'ouvrir le dossier complet d'une annonce
// (unlock_listing_contact). Options choisies par le cédant au dépôt de l'annonce.
// TEXTE PROVISOIRE : à faire valider par un avocat avant la mise en ligne. Toute modification = nouvelle version.

export const MA_NDA_VERSION = 'ma-v1-provisoire-2026-12-09';

export interface MaNdaParties {
  buyerName: string;
  listingLabel: string;
}

export function maNdaArticles(parties: MaNdaParties, options: NdaOptions = DEFAULT_NDA_OPTIONS): NdaArticle[] {
  const { buyerName, listingLabel } = parties;
  const obligations = [
    "Le Repreneur s'engage à : garder les Informations confidentielles strictement secrètes et ne pas les communiquer à un tiers ; ne les utiliser que pour la Finalité ; ne pas révéler à quiconque que l'entreprise est à vendre ; ne pas contacter les salariés, clients, fournisseurs ou partenaires de l'entreprise sans l'accord écrit du Cédant ; ne pas utiliser les Informations confidentielles pour concurrencer l'entreprise ; les protéger avec au moins le même soin que ses propres informations confidentielles ; ne les communiquer à ses conseils (avocat, expert-comptable, banque) que s'ils sont tenus au secret et pour la seule Finalité ; prévenir sans délai le Cédant de toute divulgation ou utilisation non autorisée.",
  ];
  if (options.nonSolicitation) {
    obligations.push(`Sauf si la cession est conclue entre les Parties, le Repreneur s'interdit en outre, pendant les échanges puis pendant ${options.durationYears} ans après la dernière communication d'Informations confidentielles, directement ou par personne interposée, d'embaucher ou de solliciter les salariés de l'entreprise et de démarcher ses clients et fournisseurs dont il a eu connaissance grâce aux Informations confidentielles.`);
  }
  if (options.mutual) {
    obligations.push("Le présent engagement est réciproque : le Cédant garde de la même façon confidentielles les informations que le Repreneur lui communique (notamment son identité, sa situation financière et son projet de reprise) et ne les utilise que pour la Finalité.");
  }

  return [
    {
      title: 'Parties et préambule',
      paragraphs: [
        `Entre le cédant de l'entreprise présentée dans l'annonce « ${listingLabel} » (le Cédant) et ${buyerName} (le Repreneur), tous deux utilisateurs de la plateforme GoFounders (GoFounders).`,
        "Le Repreneur souhaite étudier le rachat éventuel de l'entreprise ou de son activité (la Finalité). Le Cédant accepte de lui communiquer des informations confidentielles à la condition que le Repreneur s'engage à les garder secrètes et à ne les utiliser que pour la Finalité.",
      ],
    },
    {
      title: 'Article 1 – Informations confidentielles',
      paragraphs: [
        "Toutes les informations relatives à l'entreprise communiquées par le Cédant au Repreneur à compter de l'acceptation du présent engagement, quels qu'en soient la forme et le support : notamment le dossier complet de l'annonce, l'identité de l'entreprise et de ses dirigeants, les chiffres et documents financiers, les clients, fournisseurs, salariés et partenaires, les outils, le code et le savoir-faire, ainsi que les échanges dans la messagerie GoFounders et lors des rendez-vous liés à la Finalité.",
      ],
    },
    {
      title: 'Article 2 – Obligations du Repreneur',
      paragraphs: obligations,
    },
    {
      title: 'Article 3 – Exceptions',
      paragraphs: [
        "Ces obligations ne s'appliquent pas aux informations dont le Repreneur prouve qu'elles étaient déjà publiques ou le sont devenues sans faute de sa part, qu'il détenait déjà licitement sans obligation de confidentialité, ou qu'un tiers libre de les divulguer lui a transmises.",
        "Si la loi ou une autorité impose une divulgation, le Repreneur prévient le Cédant dès que possible et ne divulgue que ce qui est strictement exigé.",
      ],
    },
    {
      title: 'Article 4 – Restitution, absence de droits et de contrat',
      paragraphs: [
        "À la demande du Cédant, ou dès que le Repreneur renonce au projet de reprise, le Repreneur cesse d'utiliser les Informations confidentielles et restitue ou détruit sous 15 jours les documents et copies qui les contiennent.",
        "La communication des Informations confidentielles ne confère aucun droit au Repreneur. Le présent engagement n'oblige aucune Partie à conclure la cession ; une éventuelle offre ou lettre d'intention fera l'objet d'un document distinct.",
      ],
    },
    {
      title: 'Article 5 – Durée',
      paragraphs: [durationParagraph(options)],
    },
    {
      title: 'Article 6 – Manquement',
      paragraphs: [
        "Tout manquement engage la responsabilité du Repreneur et l'oblige à réparer l'intégralité du préjudice subi par le Cédant, qui peut aussi demander en justice toute mesure pour faire cesser la divulgation ou l'utilisation non autorisée.",
      ],
    },
    {
      title: 'Article 7 – Rôle de GoFounders, preuve et données personnelles',
      paragraphs: [
        "GoFounders n'est pas partie au présent engagement : elle met ce modèle type à disposition et conserve la preuve de son acceptation. Elle ne fournit aucun conseil juridique et ne garantit ni l'exécution de l'engagement, ni l'issue d'un litige.",
        proofParagraph("l'annonce", 'du Repreneur'),
      ],
    },
    {
      title: 'Article 8 – Droit applicable',
      paragraphs: [
        "Le présent engagement est soumis au droit français. Les Parties recherchent d'abord une solution amiable ; à défaut, le litige est porté devant la juridiction compétente selon les règles de droit commun.",
      ],
    },
  ];
}
