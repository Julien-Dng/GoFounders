import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FEATURES } from '../../core/config/features';
import { OFFER_PRICES, PRO_TRIAL_LABEL, SUPPORT_EMAIL } from '../../core/config/offers';
import { FooterComponent } from '../../shared/components/footer/footer.component';

// Bloc de texte : une chaîne = un paragraphe, un tableau = une liste à puces.
type LegalBlock = string | readonly string[];

interface LegalSection {
  title: string;
  blocks: readonly LegalBlock[];
}

// Conditions générales d'utilisation et de vente. PROJET à faire valider par un avocat avant la mise en ligne
// (avec le NDA de core/legal/nda.ts). Les prix viennent de OFFER_PRICES : ne jamais écrire un montant en dur ici.
// Toute modification de fond = nouvelle LEGAL_VERSION et information des membres.
const LEGAL_VERSION = '1er janvier 2027';
const P = OFFER_PRICES;

const CGU: readonly LegalSection[] = [
  {
    title: '1. Objet et acceptation',
    blocks: [
      'Les présentes conditions générales encadrent l’utilisation du site Foundeel, édité par Oasis Web Agency (voir les mentions légales), ainsi que les achats qui y sont réalisés. La première partie (conditions d’utilisation) s’applique à toute personne qui utilise le site ; la seconde (conditions de vente) s’applique en plus à tout achat.',
      'La création d’un compte vaut acceptation des présentes conditions. Elles peuvent évoluer : les membres sont informés de toute modification importante avant son entrée en vigueur. Un achat reste régi par la version acceptée au moment de la commande.',
    ],
  },
  {
    title: '2. Le service',
    blocks: [
      'Foundeel est une plateforme en ligne qui permet notamment :',
      [
        'aux cédants de publier une annonce anonymisée de cession de leur entreprise',
        'aux repreneurs de consulter ces annonces et, contre paiement, d’accéder au dossier complet d’une entreprise et d’échanger avec son cédant',
        'aux porteurs de projet et aux personnes souhaitant s’associer de présenter leur projet ou leur profil et d’entrer en contact',
        'aux professionnels de l’accompagnement de figurer dans un annuaire',
      ],
      'Foundeel publie les contenus de ses membres et met à leur disposition des outils de mise en relation. Foundeel n’intervient pas dans les négociations, ne rédige aucun acte, ne perçoit aucune commission sur une vente ou une association et n’agit ni comme mandataire, ni comme agent, ni comme conseil juridique, financier, fiscal ou comptable d’un membre. Foundeel ne garantit pas qu’une mise en relation aboutisse à une cession, une association ou un financement.',
      'Les estimations de valeur sont indicatives et non contractuelles. Les scores de compatibilité sont calculés par des règles fixes à partir des informations déclarées et ne constituent pas une recommandation.',
    ],
  },
  {
    title: '3. Compte',
    blocks: [
      'Foundeel s’adresse aux professionnels : le compte est réservé aux personnes majeures et capables qui agissent dans le cadre d’une activité professionnelle ou en vue d’en exercer une (reprise ou création d’entreprise, recherche d’associés, accompagnement d’entreprises), pour elles-mêmes ou pour une personne morale qu’elles sont habilitées à représenter. Le service ne s’adresse pas aux consommateurs. Chaque personne ne détient qu’un compte.',
      'Le membre fournit des informations exactes et les tient à jour. Il garde ses identifiants confidentiels et répond des actions faites depuis son compte. En cas d’utilisation non autorisée, il prévient Foundeel sans délai.',
    ],
  },
  {
    title: '4. Annonces de cession',
    blocks: [
      'Le cédant déclare être habilité à céder l’entreprise présentée ou à agir pour le compte de son propriétaire. Il garantit que les informations et chiffres publiés sont sincères et exacts, et en assume seul la responsabilité.',
      'La partie publique de l’annonce ne doit permettre d’identifier ni l’entreprise ni son dirigeant. Chaque annonce est relue avant publication : Foundeel peut demander des corrections, refuser ou retirer une annonce contraire aux présentes conditions, avec indication du motif. Le cédant peut retirer son annonce à tout moment et s’engage à la retirer ou à la déclarer vendue lorsque l’entreprise n’est plus à céder.',
      'Le badge « Dossier vérifié » indique seulement que les chiffres annoncés ont été rapprochés des justificatifs fournis par le cédant. Il ne constitue ni un audit, ni une certification, ni une garantie de la situation de l’entreprise.',
    ],
  },
  {
    title: '5. Profils et projets',
    blocks: [
      'Les profils et projets doivent être exacts et loyaux. Le membre choisit leur visibilité depuis son espace : un profil masqué n’apparaît pas dans la recherche. L’affichage anonyme sur la page publique « Trouver un associé » n’a lieu qu’avec son accord.',
      'Un membre peut indiquer qu’il est prêt à entrer au capital d’un projet, et un porteur qu’il recherche un associé investisseur. Il s’agit d’une mise en relation entre futurs associés : Foundeel ne propose aucun placement, ne donne aucun conseil en investissement, ne reçoit aucun fonds et n’intervient ni dans la négociation ni dans l’entrée au capital. Il est interdit de publier un montant recherché, un rendement ou une promesse de gain. Entrer au capital d’une entreprise comporte un risque de perte, y compris de la totalité de l’apport : chaque membre se fait conseiller avant de s’engager.',
    ],
  },
  {
    title: '6. Confidentialité entre membres',
    blocks: [
      'L’accès au dossier complet d’une entreprise, ou à la partie confidentielle d’un projet lorsque son porteur l’exige, suppose d’accepter au préalable un engagement de confidentialité. Cet engagement est conclu directement entre les membres concernés : Foundeel n’y est pas partie. Foundeel conserve la preuve de son acceptation (version du texte, date, noms des parties).',
      'Le membre qui divulgue ou utilise des informations confidentielles en violation de cet engagement en répond seul ; son compte peut en outre être suspendu.',
    ],
  },
  {
    title: '7. Règles de conduite',
    blocks: [
      'Sont notamment interdits :',
      [
        'les contenus illicites, trompeurs, diffamatoires, discriminatoires ou portant atteinte aux droits d’un tiers',
        'les faux profils, l’usurpation d’identité et les annonces fictives',
        'le démarchage en masse, les messages publicitaires non sollicités et toute utilisation des coordonnées obtenues sur Foundeel à une autre fin que l’échange prévu',
        'l’extraction automatisée de données, le contournement des limites d’usage ou des mesures de sécurité',
      ],
      'Pour préserver la qualité des échanges, le nombre de nouvelles conversations ouvertes par jour est limité.',
    ],
  },
  {
    title: '8. Signalement et modération',
    blocks: [
      'Tout contenu ou comportement contraire aux présentes conditions peut être signalé depuis le site ou par le formulaire de contact. Foundeel examine les signalements et peut retirer un contenu, suspendre ou fermer un compte. Sauf urgence ou manquement grave, le membre est d’abord averti ; la décision lui est toujours motivée et il peut la contester en écrivant à Foundeel.',
    ],
  },
  {
    title: '9. Responsabilité',
    blocks: [
      'Foundeel fait ses meilleurs efforts pour assurer l’accès au service et la sécurité des données, sans pouvoir garantir une disponibilité ininterrompue. Des interruptions pour maintenance peuvent avoir lieu.',
      'Les contenus publiés (annonces, chiffres, profils, messages) le sont sous la seule responsabilité de leurs auteurs. Il appartient à chaque membre de procéder à ses propres vérifications et de se faire conseiller (expert-comptable, avocat, notaire) avant toute décision. Foundeel n’est responsable ni de l’exactitude des informations déclarées par les membres, ni de l’issue de leurs échanges ou de leurs transactions.',
      'Ces limites ne s’appliquent pas en cas de faute lourde ou intentionnelle de Foundeel.',
    ],
  },
  {
    title: '10. Propriété intellectuelle',
    blocks: [
      'Le membre conserve ses droits sur les contenus qu’il publie et autorise Foundeel, à titre gratuit et non exclusif, à les afficher sur le site pour les besoins du service, pendant la durée de leur publication. Les éléments du site (nom, marque, textes, interfaces) appartiennent à Oasis Web Agency.',
    ],
  },
  {
    title: '11. Données personnelles',
    blocks: [
      'Le traitement des données personnelles est décrit dans la politique de confidentialité.',
    ],
  },
  {
    title: '12. Durée et suppression du compte',
    blocks: [
      'Le compte est ouvert pour une durée indéterminée. Le membre peut le supprimer à tout moment depuis ses paramètres ; la suppression met fin aux abonnements en cours à l’échéance de la période payée. Certaines données sont conservées après la suppression lorsque la loi l’impose ou pour la preuve des engagements de confidentialité, dans les conditions de la politique de confidentialité.',
    ],
  },
];

function offersList(): string[] {
  const offers = [`Mise en relation avec le cédant d’une entreprise : ${P.INTRO.label} par entreprise, paiement unique`];
  if (FEATURES.associates) {
    offers.push(`Projet PRO (trouver un associé) : ${P.PRO.label}, abonnement mensuel sans engagement`);
    offers.push('Accompagnement : sur devis, selon les conditions du devis accepté');
  }
  if (FEATURES.sellerPaidOffers) {
    offers.push(`Mise en avant d’une annonce : ${P.FEATURE_7D.label} ou ${P.FEATURE_30D.label}, paiement unique`);
    offers.push(`Dossier vérifié : ${P.VERIFICATION.label}`);
  }
  if (FEATURES.pros) {
    offers.push(`Fiche dans l’annuaire des professionnels : ${P.PRO_DIRECTORY.label}, abonnement mensuel sans engagement, ${PRO_TRIAL_LABEL}`);
  }
  return offers;
}

const CGV: readonly LegalSection[] = [
  {
    title: '13. Champ d’application',
    blocks: [
      'Les présentes conditions de vente s’appliquent à tout achat réalisé sur Foundeel. Les services payants sont réservés aux professionnels et aux personnes qui agissent en vue de reprendre ou de créer une entreprise ; en passant commande, l’acheteur déclare agir à ce titre. Le vendeur est Oasis Web Agency. La publication d’une annonce de cession, la création d’un compte et l’usage de base du service sont gratuits.',
    ],
  },
  {
    title: '14. Offres et prix',
    blocks: [
      'Les offres proposées sont :',
      offersList(),
      'Les prix sont indiqués en euros toutes taxes comprises (TTC), TVA française au taux de 20 % incluse. Le prix applicable est celui affiché au moment de la commande. Une modification du prix d’un abonnement est annoncée au moins 30 jours avant de s’appliquer ; l’abonné peut résilier avant cette date.',
    ],
  },
  {
    title: '15. Commande et paiement',
    blocks: [
      'Le paiement se fait en ligne par carte bancaire, par l’intermédiaire du prestataire de paiement Stripe. Foundeel n’a jamais accès aux numéros de carte. La commande est ferme dès la confirmation du paiement, qui ouvre aussitôt l’accès acheté. Une facture qui indique le montant de la TVA est établie pour chaque paiement et reste disponible depuis l’espace « Offre et facturation ».',
    ],
  },
  {
    title: '16. Mise en relation avec un cédant',
    blocks: [
      'Le cédant choisit pour chaque annonce un dossier standard ou un dossier renforcé. Pour un dossier renforcé, le repreneur envoie d’abord gratuitement une demande d’accès (nom, ville, présentation, budget et projet de reprise, partagés avec le cédant avec son accord). Le cédant l’accepte ou la refuse ; il reçoit une relance après 24 heures et la demande expire sans réponse après 72 heures. Un accord n’est plus valable si l’annonce est modifiée et relue de nouveau.',
      'Après acceptation de l’engagement de confidentialité et paiement (et, pour un dossier renforcé, après l’accord du cédant), le repreneur accède aussitôt au dossier complet de l’entreprise choisie, aux coordonnées que le cédant a choisi de communiquer et à la messagerie avec lui. Le cédant est informé de cette ouverture. L’accès reste disponible si l’annonce est ensuite retirée ou déclarée vendue. Si le cédant supprime son compte, le dossier reste consultable mais la messagerie avec lui est fermée.',
      'Le cédant s’engage à répondre au premier message d’un repreneur ayant payé dans un délai de 7 jours et à confirmer la disponibilité de son entreprise tous les 30 jours ; sans confirmation, l’annonce est suspendue jusqu’à ce qu’il la confirme. Si le cédant ne répond pas au premier message dans les 7 jours, le repreneur peut recevoir, après vérification par Foundeel, un crédit du montant payé, utilisable pour ouvrir le dossier d’une autre entreprise. Ce crédit n’est ni remboursable ni convertible en argent et n’est pas accordé lorsque les échanges se sont poursuivis hors de la plateforme.',
      'Le contenu du dossier relève des déclarations du cédant. Foundeel ne garantit ni la réponse du cédant, ni la disponibilité de l’entreprise, ni la conclusion d’une vente. Si l’annonce se révèle frauduleuse et est retirée par Foundeel, le repreneur peut en demander le remboursement.',
    ],
  },
  {
    title: '17. Abonnements',
    blocks: [
      'Les abonnements sont mensuels, renouvelés automatiquement chaque mois et sans engagement de durée. L’abonné peut résilier à tout moment depuis l’espace « Offre et facturation » : la résiliation prend effet à la fin de la période déjà payée, sans remboursement de la période en cours.',
      'L’essai gratuit des offres professionnelles est accordé une seule fois par professionnel. À la fin de l’essai, l’abonnement devient payant automatiquement, sauf résiliation avant son terme.',
    ],
  },
  {
    title: '18. Options des cédants',
    blocks: [
      'La mise en avant place l’annonce en tête des résultats pendant la durée achetée, à compter de son activation, tant que l’annonce est en ligne.',
      'Le dossier vérifié consiste à rapprocher les chiffres annoncés des justificatifs fournis par le cédant. Le badge n’est attribué que si les justificatifs le permettent. À défaut, le cédant en est informé avec le motif et peut envoyer une fois, gratuitement, une nouvelle demande avec des justificatifs corrigés ou complétés ; si elle n’aboutit pas non plus, une nouvelle demande est de nouveau payante. Le prix payé rémunère l’examen du dossier et n’est pas remboursé en cas de refus.',
    ],
  },
  {
    title: '19. Réclamations',
    blocks: [
      'Toute réclamation peut être adressée par e-mail ou par le formulaire de contact. Foundeel y répond dans un délai de 15 jours et recherche en priorité une solution amiable.',
    ],
  },
  {
    title: '20. Droit applicable',
    blocks: [
      'Les présentes conditions sont soumises au droit français. À défaut de solution amiable, tout litige relatif à leur interprétation ou à leur exécution relève de la compétence exclusive du tribunal de commerce de Paris.',
    ],
  },
];

@Component({
  selector: 'app-cgu',
  standalone: true,
  imports: [RouterLink, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary">
      <section class="px-4 pb-16 pt-28 sm:px-6 sm:pt-32 lg:px-8">
        <article class="mx-auto max-w-4xl rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-10 lg:p-12">
          <a routerLink="/" class="mb-8 flex w-fit text-sm font-semibold text-accent hover:underline">
            Retour à l'accueil
          </a>

          <p class="eyebrow">Informations légales</p>
          <h1 class="mt-3 mb-4 text-3xl font-semibold text-primary sm:text-5xl">Conditions générales</h1>
          <p class="mb-3 text-sm text-muted-foreground">Utilisation et vente · version du {{ version }}</p>
          <p class="mb-6 inline-flex rounded-md bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">Projet en cours de validation juridique</p>
          <nav aria-label="Sommaire" class="mb-10 flex flex-wrap gap-3 text-sm">
            <a routerLink="." fragment="utilisation" class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary">Conditions d'utilisation</a>
            <a routerLink="." fragment="vente" class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary">Conditions de vente</a>
          </nav>

          <h2 id="utilisation" class="mb-6 scroll-mt-28 text-2xl font-semibold text-primary">Conditions d'utilisation</h2>
          <div class="space-y-8 text-muted-foreground">
            @for (section of cgu; track section.title) {
              <section>
                <h3 class="mb-3 text-lg font-semibold text-primary">{{ section.title }}</h3>
                @for (block of section.blocks; track $index) {
                  @if (isList(block)) {
                    <ul class="mb-3 list-disc space-y-1 pl-6 leading-relaxed">
                      @for (item of block; track $index) { <li>{{ item }}</li> }
                    </ul>
                  } @else {
                    <p class="mb-3 leading-relaxed">{{ block }}</p>
                  }
                }
              </section>
            }
          </div>

          <h2 id="vente" class="mb-6 mt-12 scroll-mt-28 text-2xl font-semibold text-primary">Conditions de vente</h2>
          <div class="space-y-8 text-muted-foreground">
            @for (section of cgv; track section.title) {
              <section>
                <h3 class="mb-3 text-lg font-semibold text-primary">{{ section.title }}</h3>
                @for (block of section.blocks; track $index) {
                  @if (isList(block)) {
                    <ul class="mb-3 list-disc space-y-1 pl-6 leading-relaxed">
                      @for (item of block; track $index) { <li>{{ item }}</li> }
                    </ul>
                  } @else {
                    <p class="mb-3 leading-relaxed">{{ block }}</p>
                  }
                }
              </section>
            }
          </div>

          <section class="mt-12 rounded-[10px] bg-secondary p-5 text-sm leading-relaxed text-muted-foreground sm:p-6">
            <h2 class="mb-2 text-base font-semibold text-primary">Contact</h2>
            <p>
              Oasis Web Agency (Foundeel), 15 rue des Halles, 75001 Paris ·
              <a class="font-semibold text-accent hover:underline" [href]="'mailto:' + supportEmail">{{ supportEmail }}</a> ·
              <a routerLink="/mentions-legales" class="font-semibold text-accent hover:underline">mentions légales</a> ·
              <a routerLink="/confidentialite" class="font-semibold text-accent hover:underline">politique de confidentialité</a>
            </p>
          </section>
        </article>
      </section>

      <app-footer />
    </div>
  `
})
export class CguComponent {
  protected readonly version = LEGAL_VERSION;
  protected readonly cgu = CGU;
  protected readonly cgv = CGV;
  protected readonly supportEmail = SUPPORT_EMAIL;

  protected isList(block: LegalBlock): block is readonly string[] {
    return Array.isArray(block);
  }
}
