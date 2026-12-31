import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SUPPORT_EMAIL } from '../../core/config/offers';
import { FooterComponent } from '../../shared/components/footer/footer.component';

@Component({
  selector: 'app-mentions-legales',
  standalone: true,
  imports: [RouterLink, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary">
      <section class="px-4 pb-16 pt-28 sm:px-6 sm:pt-32 lg:px-8">
        <article class="mx-auto max-w-4xl rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-10 lg:p-12">
          <a routerLink="/" class="mb-8 inline-flex text-sm font-semibold text-accent hover:underline">
            Retour à l'accueil
          </a>

          <p class="eyebrow">Informations légales</p>
          <h1 class="mt-3 mb-6 text-3xl font-semibold text-primary sm:text-5xl">Mentions légales</h1>
          <p class="mb-10 text-lg leading-relaxed text-muted-foreground">
            Foundeel est un service édité par la société Oasis Web Agency.
          </p>

          <div class="space-y-8 text-muted-foreground">
            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Éditeur du site</h2>
              <ul class="space-y-1 leading-relaxed">
                <li>Oasis Web Agency, société par actions simplifiée (SAS) au capital de 1 000 €</li>
                <li>Siège social&nbsp;: 15 rue des Halles, 75001 Paris</li>
                <li>Immatriculée au RCS de Paris sous le numéro 912 877 099</li>
                <li>SIRET du siège&nbsp;: 912 877 099 00016</li>
                <li>Numéro de TVA intracommunautaire&nbsp;: FR45912877099</li>
                <li>Foundeel est un nom commercial d'Oasis Web Agency</li>
              </ul>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Directeur de la publication</h2>
              <p class="leading-relaxed">Julien Duong, Président</p>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Contact</h2>
              <p class="leading-relaxed">
                Par e-mail à <a class="font-semibold text-accent hover:underline" [href]="'mailto:' + supportEmail">{{ supportEmail }}</a>,
                par le <a routerLink="/contact" class="font-semibold text-accent hover:underline">formulaire de contact</a>
                ou par courrier au siège social
              </p>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Hébergement</h2>
              <ul class="space-y-1 leading-relaxed">
                <li>Site et services applicatifs&nbsp;: Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis (cloudflare.com)</li>
                <li>Base de données, comptes et fichiers&nbsp;: Supabase Inc. (supabase.com)</li>
              </ul>
            </section>

            <section>
              <h2 class="mb-3 text-xl font-semibold text-primary">Propriété intellectuelle</h2>
              <p class="leading-relaxed">
                Le nom Foundeel, les textes, interfaces et éléments graphiques du site appartiennent à Oasis Web Agency, sauf mention contraire.
                Toute reproduction sans autorisation écrite est interdite. Les annonces et profils restent la propriété de leurs auteurs, qui en
                sont responsables.
              </p>
            </section>
          </div>
        </article>
      </section>

      <app-footer />
    </div>
  `
})
export class MentionsLegalesComponent {
  protected readonly supportEmail = SUPPORT_EMAIL;
}
