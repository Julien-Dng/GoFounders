import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { hasUsage } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { NavStateService } from '../../../core/services/nav-state.service';

// En-tête commun de « Mes entreprises » : dossiers débloqués (achats à l'unité) et annonces à vendre. Les favoris
// sont regroupés à part, dans « Mes favoris ». Comme le menu (NavStateService) : un onglet n'apparaît que s'il sert
// (objectif reprise ou dossier débloqué ; objectif cession ou annonce, brouillon compris), la page ouverte toujours.
// Un seul onglet : pas de barre d'onglets, le titre devient celui de la page.
@Component({
  selector: 'app-mes-entreprises-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold text-primary sm:text-4xl">{{ title() }}</h1>
        @if (tabs().length > 1) {
          <p class="mt-2 text-muted-foreground">Retrouvez vos dossiers débloqués et vos annonces</p>
        }
      </div>
      <div class="flex items-center gap-4">
        <!-- Action principale selon l'onglet ouvert : chercher une entreprise (dossiers) ou en déposer une (annonces). -->
        @if (current() === 'dossiers') {
          @if (!hideAction()) {
          <a routerLink="/ma" class="rounded-[10px] bg-accent px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">Explorer les entreprises</a>
          }
        } @else {
          <a routerLink="/ma/deposer" class="rounded-[10px] bg-accent px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">Déposer une annonce</a>
          @if (showDossiers()) {
            <a routerLink="/ma" class="text-sm font-semibold text-accent hover:underline sm:hidden">Explorer les entreprises&nbsp;<span aria-hidden="true">→</span></a>
          }
        }
      </div>
    </div>
    @if (tabs().length > 1) {
    <nav class="mt-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Mes entreprises">
      @for (tab of tabs(); track tab.path) {
        <a [routerLink]="tab.path" routerLinkActive="border-accent !text-accent" [routerLinkActiveOptions]="{ exact: true }"
           #active="routerLinkActive" [attr.aria-current]="active.isActive ? 'page' : null"
           class="-mb-px flex-1 whitespace-nowrap border-b-2 border-transparent px-4 py-2.5 text-center sm:flex-none text-base font-semibold text-muted-foreground transition-colors hover:text-primary">
          {{ tab.label }}
        </a>
      }
    </nav>
    }
  `,
})
export class MesEntreprisesTabsComponent {
  private readonly auth = inject(AuthService);
  private readonly navState = inject(NavStateService);

  /** Page ouverte : son onglet reste affiché, même arrivé par lien direct. */
  readonly current = input.required<'dossiers' | 'annonces'>();
  /** Action déjà proposée dans la page (état vide) : pas de doublon en haut. */
  readonly hideAction = input(false);

  private readonly wantsDossiers = computed(() => hasUsage(this.auth.currentUser(), 'reprise') || this.navState.flags().dossier);
  private readonly wantsAnnonces = computed(() => hasUsage(this.auth.currentUser(), 'cession') || this.navState.flags().listing);
  // Ni l'un ni l'autre (aucun objectif lié) : les deux onglets, pour découvrir.
  private readonly neither = computed(() => !this.wantsDossiers() && !this.wantsAnnonces());

  readonly showDossiers = computed(() => this.current() === 'dossiers' || this.wantsDossiers() || this.neither());
  readonly showAnnonces = computed(() => this.current() === 'annonces' || this.wantsAnnonces() || this.neither());

  readonly tabs = computed(() => [
    ...(this.showDossiers() ? [{ path: '/ma/dossiers', label: 'Dossiers débloqués' }] : []),
    ...(this.showAnnonces() ? [{ path: '/ma/mes-annonces', label: 'Mes annonces' }] : []),
  ]);

  readonly title = computed(() => {
    if (this.tabs().length > 1) return 'Mes entreprises';
    return this.current() === 'annonces' ? 'Mes annonces' : 'Mes dossiers débloqués';
  });
}
