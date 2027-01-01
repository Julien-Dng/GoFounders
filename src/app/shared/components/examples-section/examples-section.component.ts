import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaListingData } from '../../../core/data/mock-platform.data';
import { AuthService } from '../../../core/services/auth.service';
import { ShowcaseEntry } from '../../../core/services/showcase.service';
import { ExampleMemberCardComponent } from '../example-member-card/example-member-card.component';
import { ListingCardComponent } from '../listing-card/listing-card.component';

export type ExampleKind = 'entreprises' | 'projets' | 'associes';

const TEXTS: Record<ExampleKind, { title: string; intro: string; launch: string; action?: string }> = {
  entreprises: {
    title: 'Découvrez nos exemples d’entreprises',
    intro: 'Ces annonces fictives montrent ce que vous trouverez ici. Elles ne sont pas à vendre et laisseront la place aux vraies annonces',
    launch: 'Déposez l’une des premières annonces, c’est gratuit',
  },
  projets: {
    title: 'Explorez des exemples de projets',
    intro: 'Ces projets fictifs montrent comment présenter le vôtre. Ils laisseront la place aux vrais projets',
    launch: 'Présentez l’un des premiers projets, c’est gratuit',
    action: 'Présenter mon projet',
  },
  associes: {
    title: 'Découvrez des exemples de profils',
    intro: 'Ces profils types ne correspondent à personne. Ils laisseront la place aux vrais associés',
    launch: 'Soyez parmi les premiers associés visibles, c’est gratuit',
    action: 'Proposer mon profil',
  },
};

// Rangée d'exemples sous les vraies fiches (core/data/examples.data.ts). Sans aucune vraie fiche, un encart annonce le
// lancement et invite à publier la première.
@Component({
  selector: 'app-examples-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ExampleMemberCardComponent, ListingCardComponent],
  host: { class: 'block' },
  template: `
    @if (launch()) {
      <div class="mt-8 flex flex-col gap-4 rounded-[1.125rem] bg-primary px-5 py-6 text-white sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div>
          <p class="text-xl font-bold">Foundeel vient d’ouvrir</p>
          <p class="mt-1 text-white/75">{{ texts().launch }}</p>
        </div>
        @if (showAction()) {
          <a [routerLink]="action().path" [queryParams]="action().params" class="flex-shrink-0 rounded-[10px] bg-white px-4 py-2 text-center text-sm font-semibold text-primary transition-colors hover:bg-white/90">{{ texts().action }}</a>
        }
      </div>
    }
    <section class="mt-10" [attr.aria-labelledby]="'examples-' + kind()">
      <h2 [id]="'examples-' + kind()" class="text-2xl font-semibold text-primary sm:text-3xl">{{ texts().title }}</h2>
      <p class="mt-2 max-w-[75ch] text-muted-foreground">{{ texts().intro }}</p>
      <ul class="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        @for (listing of listings(); track listing.id) {
          <li><app-listing-card [listing]="listing" /></li>
        }
        @for (entry of entries(); track entry.profile_id) {
          <li><app-example-member-card [entry]="entry" /></li>
        }
      </ul>
    </section>
  `,
})
export class ExamplesSectionComponent {
  private readonly auth = inject(AuthService);

  readonly kind = input.required<ExampleKind>();
  readonly listings = input<ReadonlyArray<MaListingData>>([]);
  readonly entries = input<ReadonlyArray<ShowcaseEntry>>([]);
  // Aucune vraie fiche dans cette catégorie.
  readonly launch = input(false);
  // « Déposer une annonce » est déjà en haut de /ma. Compte pro : ni projet ni profil à proposer.
  protected readonly showAction = computed(() => this.kind() !== 'entreprises' && this.auth.currentUser()?.profileType !== 'pro');
  protected readonly texts = computed(() => TEXTS[this.kind()]);
  protected readonly action = computed<{ path: string; params: Record<string, string> | null }>(() => {
    const project = this.kind() === 'projets';
    return this.auth.isAuthenticated()
      ? { path: project ? '/mon-projet' : '/profil/associe', params: null }
      : { path: '/inscription', params: { profil: project ? 'entrepreneur' : 'talent' } };
  });
}
