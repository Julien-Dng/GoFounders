import { ChangeDetectionStrategy, Component, OnDestroy, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

// Adresse inconnue : on le dit clairement au lieu de renvoyer en silence vers l'accueil.
@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen items-center bg-primary px-4 pb-16 pt-28 text-white sm:px-6 lg:px-8">
      <div class="mx-auto w-full max-w-[78rem]">
        <p class="tabular text-lg font-bold text-white/50">Erreur 404</p>
        <h1 class="mt-3 max-w-[18ch] text-[length:calc(2.6rem*var(--text-scale,1)*var(--title-scale,1))] leading-[1.08] sm:text-6xl">Cette page n'existe pas ou n'existe plus</h1>
        <p class="mt-5 max-w-[52ch] text-lg leading-relaxed text-white/70">
          L'adresse <span class="break-all font-semibold text-white">{{ path }}</span> ne mène nulle part. Si vous cherchiez une annonce, elle a peut-être été vendue ou retirée
        </p>
        <div class="mt-9 flex flex-col gap-3 sm:flex-row">
          <a routerLink="/ma" class="rounded-[10px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Voir les annonces</a>
          @if (auth.isAuthenticated()) {
            <a routerLink="/dashboard" class="rounded-[10px] border border-white/30 px-4 py-2 text-center font-semibold text-white transition-colors hover:border-white/70 text-sm">Mon tableau de bord</a>
          } @else {
            <a routerLink="/" class="rounded-[10px] border border-white/30 px-4 py-2 text-center font-semibold text-white transition-colors hover:border-white/70 text-sm">Retour à l'accueil</a>
          }
          <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="px-2 py-3.5 text-center font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Signaler un lien cassé</a>
        </div>
      </div>
    </div>
  `,
})
export class NotFoundComponent implements OnDestroy {
  readonly auth = inject(AuthService);
  readonly path = inject(Router).url.split(/[?#]/)[0];
  // Titre de l'onglet le temps de la page, rendu ensuite (les autres pages ne le changent pas).
  private readonly title = inject(Title);
  private readonly previousTitle = this.title.getTitle();

  constructor() {
    this.title.setTitle('Page introuvable · GoFounders');
  }

  ngOnDestroy(): void {
    this.title.setTitle(this.previousTitle);
  }
}
