import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SUPPORT_EMAIL } from '../../core/config/offers';
import { FooterComponent } from '../../shared/components/footer/footer.component';

@Component({
  selector: 'app-confidentialite',
  standalone: true,
  imports: [RouterLink, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary">
      <section class="px-4 pb-16 pt-28 sm:px-6 sm:pt-32 lg:px-8">
        <article class="mx-auto max-w-4xl rounded-3xl border border-border bg-white p-6 sm:p-10 lg:p-12">
          <a routerLink="/" class="mb-8 inline-flex text-sm font-semibold text-accent hover:underline">
            Retour à l'accueil
          </a>

          <p class="mb-4 inline-flex rounded-full bg-accent/10 px-4 py-2 text-sm font-semibold text-accent">
            Version provisoire à compléter juridiquement
          </p>
          <h1 class="mb-6 text-3xl font-semibold text-primary sm:text-5xl">Politique de confidentialité</h1>
          <p class="mb-10 text-lg leading-relaxed text-muted-foreground">
            Cette page présente les grands principes de traitement des données personnelles sur GoFounders. Le responsable de traitement
            est Oasis Web Agency, SAS au capital de 1 000 €, 15 rue des Halles, 75001 Paris (RCS Paris 912 877 099), qui édite GoFounders.
          </p>

          <div class="space-y-8 text-muted-foreground">
            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Données collectées</h2>
              <p class="leading-relaxed">
                GoFounders peut collecter les informations nécessaires à la création du compte, au profil utilisateur, à la messagerie, à la gestion
                des abonnements et à l'accès aux opportunités M&A.
              </p>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Finalités</h2>
              <p class="leading-relaxed">
                Les données sont utilisées pour fournir le service, sécuriser les comptes, gérer les paiements, faciliter les mises en relation
                et améliorer l'expérience utilisateur.
              </p>
              <p class="mt-3 leading-relaxed">
                Pour éviter qu'un même professionnel bénéficie plusieurs fois de l'essai gratuit, nous conservons une empreinte
                chiffrée de son adresse e-mail et l'empreinte de sa carte bancaire fournie par Stripe (aucun numéro de carte),
                y compris après la suppression de son compte.
              </p>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Page publique « Trouver un associé »</h2>
              <p class="leading-relaxed">
                Les porteurs de projet et les associés peuvent choisir d'apparaître de façon anonyme sur la page publique /associes, visible sans
                compte. Cet affichage n'a lieu qu'avec votre accord, donné à l'inscription ou dans les paramètres, et peut être retiré à tout moment.
                Pour un associé, seuls le titre du profil, les compétences et la disponibilité sont affichés ; pour un projet, le secteur, le stade,
                les profils et compétences recherchés, la demande d'engagement de confidentialité et l'ouverture au capital. Le nom, la photo, la
                localisation, le nom et la description du projet ne sont jamais affichés. Un profil masqué de la recherche n'apparaît pas non plus
                sur cette page.
              </p>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Partage et sous-traitants</h2>
              <p class="leading-relaxed">
                Les données ne sont jamais vendues. Elles sont transmises uniquement aux prestataires nécessaires au service : Supabase
                (comptes, base de données et fichiers), Vercel (hébergement du site et des services), Stripe (paiements), Resend (envoi des
                e-mails) et, pour les fonctions d'intelligence artificielle, OpenAI ou Anthropic. Certains de ces prestataires sont situés hors
                de l'Union européenne ; les transferts sont encadrés par leurs clauses contractuelles types.
              </p>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Droits des utilisateurs</h2>
              <p class="leading-relaxed">
                Vous disposez d'un droit d'accès, de rectification, d'opposition, d'effacement et de portabilité de vos données. Écrivez à
                <a class="font-semibold text-accent hover:underline" [href]="'mailto:' + supportEmail">{{ supportEmail }}</a>. Vous pouvez supprimer votre compte à tout
                moment depuis les paramètres et adresser une réclamation à la CNIL (cnil.fr).
              </p>
            </section>
          </div>

          <div class="mt-10 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-900">
            Cette politique est provisoire : les durées de conservation restent à préciser et l'ensemble doit être validé juridiquement
            avant la mise en ligne.
          </div>
        </article>
      </section>

      <app-footer />
    </div>
  `
})
export class ConfidentialiteComponent {
  protected readonly supportEmail = SUPPORT_EMAIL;
}
