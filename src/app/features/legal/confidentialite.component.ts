import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SUPPORT_EMAIL } from '../../core/config/offers';
import { FooterComponent } from '../../shared/components/footer/footer.component';

// Bloc de texte : une chaîne = un paragraphe, un tableau = une liste à puces.
type LegalBlock = string | readonly string[];

interface LegalSection {
  title: string;
  blocks: readonly LegalBlock[];
}

// Politique de confidentialité. PROJET à faire valider par un avocat avant la mise en ligne. Elle doit décrire ce que
// le site fait réellement : toute nouvelle donnée collectée, tout nouveau prestataire ou toute nouvelle durée de
// conservation = mise à jour de cette page et nouvelle PRIVACY_VERSION.
const PRIVACY_VERSION = '1er janvier 2027';

const SECTIONS: readonly LegalSection[] = [
  {
    title: '1. Responsable du traitement',
    blocks: [
      'Le responsable du traitement des données personnelles collectées sur Foundeel est Oasis Web Agency, SAS au capital de 1 000 €, 15 rue des Halles, 75001 Paris, RCS Paris 912 877 099, qui édite Foundeel. Pour toute question relative à vos données, écrivez à l’adresse indiquée en bas de cette page.',
    ],
  },
  {
    title: '2. Données collectées',
    blocks: [
      'Nous ne collectons que les données utiles au service :',
      [
        'Compte : nom, adresse e-mail, mot de passe (enregistré sous forme chiffrée, nous ne le connaissons pas), localisation, objectifs choisis sur Foundeel',
        'Profil : photo, présentation, intitulé, compétences, disponibilité, projet et rôle souhaités, disposition à investir (sans montant) et, pour un associé investisseur, manière de s’impliquer, liens LinkedIn, site et GitHub, recherche de reprise (type d’entreprise, budget, région), selon ce que vous renseignez. La photo est obligatoire pour apparaître comme associé dans la recherche ; sur les cartes de résultats, seuls le prénom et l’initiale du nom sont affichés',
        'Projet : description, secteur, stade, profils recherchés, partie confidentielle éventuelle',
        'Annonce de cession : informations et chiffres de l’entreprise, prix, photo publique facultative (réencodée avant l’envoi, sans le lieu ni l’appareil enregistrés dans le fichier d’origine), partie confidentielle du dossier, coordonnées que vous choisissez de communiquer aux repreneurs, justificatifs indiqués pour le dossier vérifié',
        'Échanges : messages envoyés par la messagerie, favoris, suivi privé des entreprises (étape, notes, date de relance, visibles de vous seul), notifications',
        'Analyse d’un dossier par l’intelligence artificielle : tant que l’annonce existe, remplacée dès que le dossier change',
        'Demandes d’accès à un dossier renforcé : votre nom, votre ville et votre présentation au moment de la demande, le budget et le projet de reprise que vous indiquez, la date de votre accord pour les partager avec le cédant et la réponse de celui-ci',
        'Délais de réponse : date du premier message envoyé au cédant après l’ouverture d’un dossier et, le cas échéant, examen du crédit (décision et motif)',
        'Engagements de confidentialité : version du texte accepté, date et heure, adresse IP, navigateur et noms des parties au moment de l’acceptation',
        'Paiements : produit acheté, montant, date, identifiant client chez Stripe, nom, adresse de facturation et, si vous l’indiquez, numéro de TVA ; nous n’avons jamais accès au numéro de carte',
        'Essai gratuit des offres professionnelles : une empreinte chiffrée de l’adresse e-mail et l’empreinte de la carte fournie par Stripe, pour n’accorder l’essai qu’une fois',
        'Vérification de profil : liens professionnels et numéro SIREN que vous transmettez ; jamais de pièce d’identité',
        'Statistiques des annonces : une vue est enregistrée par membre, par annonce et par jour',
        'Mesure d’audience du site, y compris pour les visiteurs sans compte : adresse de la page consultée, site de provenance, pays, type d’appareil, navigateur, système et temps de chargement, sans cookie ni identifiant permettant de vous suivre',
        'Formulaire de contact, y compris pour les visiteurs sans compte : nom, adresse e-mail, sujet et message',
        'Données techniques : journaux de connexion et de sécurité tenus par nos hébergeurs',
      ],
    ],
  },
  {
    title: '3. Finalités et bases légales',
    blocks: [
      [
        'Fournir le service (compte, profils, annonces, recherche, messagerie, mise en relation, e-mails liés à votre activité) : exécution du contrat qui vous lie à Foundeel',
        'Encaisser les paiements, gérer les abonnements et tenir la comptabilité : exécution du contrat et obligations légales',
        'Conserver la preuve des engagements de confidentialité : intérêt légitime des parties et de Foundeel à pouvoir prouver l’engagement',
        'Relire les annonces, traiter les signalements, prévenir la fraude et les abus (limites de contacts, essai gratuit unique, limites du formulaire de contact) : intérêt légitime à assurer la sécurité et la qualité du service',
        'Fournir aux cédants les statistiques de leurs annonces : intérêt légitime',
        'Mesurer la fréquentation du site (nombre de visites, pages les plus vues, provenance) pour l’améliorer : intérêt légitime',
        'Afficher votre profil ou votre projet de façon anonyme sur la page publique « Trouver un associé » : votre consentement, retirable à tout moment',
        'Préparer ou améliorer votre annonce avec l’intelligence artificielle : exécution du service que vous demandez',
        'Analyser le dossier d’une annonce avec l’intelligence artificielle pour les repreneurs qui l’ont débloqué : intérêt légitime à fournir ce service inclus dans le déblocage. L’analyse est faite une fois par annonce, à partir des informations du dossier, sans l’identité ni les coordonnées du cédant',
      ],
      'Vos données ne sont jamais vendues ni utilisées à des fins publicitaires.',
    ],
  },
  {
    title: '4. Qui peut voir vos données',
    blocks: [
      [
        'Les annonces de cession sont publiques sous une forme anonymisée : ni le nom de l’entreprise ni celui du cédant n’y figurent ; la photo que le cédant choisit d’ajouter est publique comme l’annonce',
        'Le dossier complet d’une annonce et les coordonnées choisies par le cédant ne sont accessibles qu’aux repreneurs qui ont accepté l’engagement de confidentialité et payé la mise en relation',
        'Les profils et projets sont visibles par les membres connectés selon vos réglages de visibilité ; un profil masqué n’apparaît pas dans la recherche. La partie confidentielle d’un projet n’est ouverte qu’aux personnes que son porteur autorise',
        'Une demande d’accès à un dossier renforcé (nom, ville, présentation, budget et projet) n’est transmise qu’au cédant de l’annonce, avec votre accord',
        'Votre adresse e-mail n’est jamais affichée aux autres membres',
        'L’équipe Foundeel accède aux données nécessaires à la relecture des annonces, au traitement des signalements et à l’assistance',
        'Nos prestataires techniques, uniquement pour ce qui est nécessaire à leur mission (article 6)',
      ],
    ],
  },
  {
    title: '5. Page publique « Trouver un associé »',
    blocks: [
      'La page publique /associes est visible sans compte. Un associé dont le profil est visible (case « Rendre mon profil visible », décochée par défaut et retirable à tout moment) y apparaît, comme dans la recherche des membres : son prénom et l’initiale de son nom, sa photo, obligatoire pour être visible, l’intitulé du profil, les compétences et la disponibilité. Un projet publié y apparaît aussi : son logo s’il en a un (facultatif), son nom, son accroche, le secteur, le stade, les profils et compétences recherchés. Le nom complet de la personne, la localisation, la présentation détaillée du projet et sa partie confidentielle n’y sont jamais affichés. Un profil masqué dans les paramètres n’apparaît pas non plus sur cette page.',
    ],
  },
  {
    title: '6. Prestataires et transferts hors de l’Union européenne',
    blocks: [
      [
        'Supabase : base de données, comptes et stockage des photos, des logos de projet et des photos d’annonces',
        'Cloudflare : hébergement du site et des services applicatifs, mesure d’audience sans cookie',
        'Stripe : paiements (Stripe traite également certaines données pour son propre compte, notamment pour lutter contre la fraude)',
        'Resend : envoi des e-mails',
        'OpenAI ou Anthropic : fonctions d’intelligence artificielle, uniquement pour les contenus que vous soumettez à ces fonctions et, lorsqu’un repreneur qui l’a débloqué demande son analyse, pour le dossier d’une annonce (sans l’identité ni les coordonnées du cédant)',
      ],
      'Certains de ces prestataires sont établis aux États-Unis ou y traitent des données. Ces transferts sont encadrés par les clauses contractuelles types de la Commission européenne ou par le cadre de protection des données entre l’Union européenne et les États-Unis.',
    ],
  },
  {
    title: '7. Durées de conservation',
    blocks: [
      [
        'Compte, profil, projets, annonces, messages, favoris et suivi privé : tant que votre compte existe. Lorsque vous supprimez votre compte, ces données sont effacées immédiatement, y compris vos conversations, pour vous comme pour vos interlocuteurs, ainsi que vos photos et logos de projet. Seule exception : une annonce dont des repreneurs ont déjà payé le dossier reste consultable par eux, retirée et détachée de votre compte, car ils l’ont acquise',
        'Preuves des engagements de confidentialité : tant que les comptes concernés existent, puis jusqu’à 10 ans après l’acceptation, pour permettre aux parties de faire valoir leurs droits',
        'Analyse d’un dossier par l’intelligence artificielle : tant que l’annonce existe, remplacée dès que le dossier change',
        'Demandes d’accès à un dossier renforcé : 12 mois après la demande, ou jusqu’à la suppression du compte du repreneur ou du cédant',
        'Paiements et factures : 10 ans, durée imposée par le Code de commerce',
        'Empreintes servant à n’accorder l’essai gratuit qu’une fois : 3 ans',
        'Messages envoyés par le formulaire de contact : 3 ans à compter de leur réception',
        'E-mails envoyés par le service : effacés de notre file d’envoi 90 jours après leur envoi',
        'Mesure d’audience : statistiques consultables pendant 6 mois chez Cloudflare',
        'Journaux techniques : selon les durées de nos hébergeurs, en général quelques semaines',
      ],
      'Les durées qui dépendent de Foundeel sont appliquées automatiquement chaque nuit.',
    ],
  },
  {
    title: '8. Cookies et stockage dans le navigateur',
    blocks: [
      'Foundeel n’utilise aucun cookie publicitaire.',
      'Pour connaître la fréquentation du site, nous utilisons Cloudflare Web Analytics. Selon Cloudflare, cet outil ne dépose aucun cookie, n’enregistre rien dans votre navigateur et ne vous suit pas dans le temps. Nous ne voyons que des statistiques globales, jamais la liste des visiteurs, et nous ne les relions pas à votre compte.',
      'Le site enregistre seulement dans votre navigateur ce qui est nécessaire à son fonctionnement : votre session de connexion et quelques préférences d’affichage (par exemple les étapes que vous avez choisi de ne plus voir sur votre tableau de bord). Ces éléments ne nécessitent pas votre consentement ; vous pouvez les effacer depuis les réglages de votre navigateur, ce qui vous déconnecte.',
    ],
  },
  {
    title: '9. Sécurité',
    blocks: [
      'Les échanges avec le site sont chiffrés. L’accès aux données est limité par des règles appliquées directement dans la base de données : par exemple, la partie confidentielle d’une annonce ou d’un projet ne peut être lue que par les personnes autorisées. Les accès de l’équipe Foundeel sont réservés aux personnes qui en ont besoin.',
    ],
  },
  {
    title: '10. Vos droits',
    blocks: [
      'Vous disposez d’un droit d’accès, de rectification, d’effacement, d’opposition, de limitation et de portabilité de vos données, ainsi que du droit de définir des directives sur leur sort après votre décès. Vous pouvez à tout moment retirer un consentement donné, sans effet sur ce qui a été fait auparavant.',
      'Vous pouvez modifier vos informations depuis votre profil, régler votre visibilité et vos notifications, et supprimer votre compte depuis les paramètres. Pour tout autre demande, écrivez-nous : nous répondons dans un délai d’un mois. Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL (cnil.fr).',
    ],
  },
  {
    title: '11. Modifications',
    blocks: [
      'Cette politique peut évoluer avec le service. En cas de changement important, les membres en sont informés avant son entrée en vigueur. La date de la version en vigueur figure en haut de cette page.',
    ],
  },
];

@Component({
  selector: 'app-confidentialite',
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
          <h1 class="mt-3 mb-4 text-3xl font-semibold text-primary sm:text-5xl">Politique de confidentialité</h1>
          <p class="mb-3 text-sm text-muted-foreground">Version du {{ version }}</p>
          <p class="mb-10 inline-flex rounded-md bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">Projet en cours de validation juridique</p>

          <div class="space-y-8 text-muted-foreground">
            @for (section of sections; track section.title) {
              <section>
                <h2 class="mb-3 text-lg font-semibold text-primary">{{ section.title }}</h2>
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
              <a routerLink="/conditions-generales" class="font-semibold text-accent hover:underline">conditions générales</a>
            </p>
          </section>
        </article>
      </section>

      <app-footer />
    </div>
  `
})
export class ConfidentialiteComponent {
  protected readonly version = PRIVACY_VERSION;
  protected readonly sections = SECTIONS;
  protected readonly supportEmail = SUPPORT_EMAIL;

  protected isList(block: LegalBlock): block is readonly string[] {
    return Array.isArray(block);
  }
}
