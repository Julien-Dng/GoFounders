import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PRO_CATEGORY_LABELS } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { MaService, ProDirectoryEntry } from '../../core/services/ma.service';
import { StatsService } from '../../core/services/stats.service';

// Fiche d'un professionnel de l'annuaire (/pros/:id) : présentation, activité, ville et contact, sans les rubriques
// propres aux associés et aux projets. Réservée aux membres connectés (un visiteur passe par la connexion puis revient ici).
@Component({
  selector: 'app-pro-fiche',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 lg:px-8">
      <div class="mx-auto max-w-4xl">
        <a routerLink="/pros" class="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">
          <span aria-hidden="true">←</span> Retour à l'annuaire
        </a>

        @if (loading()) {
          <div class="rounded-2xl bg-white p-10 text-center text-muted-foreground shadow-lg ring-1 ring-border" role="status">Chargement de la fiche…</div>
        } @else {
        @if (pro(); as entry) {
          <article class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-8">
            <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
              @if (entry.photo_url) {
                <img [src]="entry.photo_url" [alt]="'Photo de ' + entry.display_name" class="h-24 w-24 flex-shrink-0 rounded-2xl object-cover sm:h-28 sm:w-28">
              } @else {
                <span class="flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-2xl bg-primary text-3xl font-semibold text-white sm:h-28 sm:w-28" aria-hidden="true">{{ initials() }}</span>
              }
              <div class="min-w-0 flex-1">
                <h1 class="text-2xl font-semibold text-primary sm:text-3xl">{{ entry.display_name }}</h1>
                @if (entry.title) {
                  <p class="mt-1 text-lg font-semibold text-foreground/85">{{ entry.title }}</p>
                }
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  @if (categoryLabel()) {
                    <span class="rounded-full bg-primary px-3 py-1 text-sm font-semibold text-white">{{ categoryLabel() }}</span>
                  }
                  @if (entry.location) {
                    <span class="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-foreground/80">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                      </svg>
                      {{ entry.location }}
                    </span>
                  }
                  @if (entry.has_pro_account) {
                    <span class="rounded-full bg-amber-500 px-3 py-1 text-sm font-semibold text-white">Compte pro</span>
                  }
                </div>
                @if (!isOwn()) {
                  <button type="button" (click)="contact()" class="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 font-semibold text-white transition-colors hover:bg-primary/90">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                    </svg>
                    Envoyer un message
                  </button>
                }
              </div>
            </div>

            <section class="mt-8 border-t border-border pt-6" aria-labelledby="pro-presentation">
              <h2 id="pro-presentation" class="text-lg font-semibold text-primary">Présentation</h2>
              <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ entry.bio || 'Ce professionnel n’a pas encore rédigé sa présentation' }}</p>
            </section>

            @if (entry.website_url || entry.linkedin_url) {
              <section class="mt-6 border-t border-border pt-6" aria-labelledby="pro-liens">
                <h2 id="pro-liens" class="text-lg font-semibold text-primary">Liens</h2>
                <div class="mt-3 flex flex-wrap gap-2">
                  @if (entry.website_url) {
                    <a [href]="entry.website_url" (click)="trackWebsite()" target="_blank" rel="noopener noreferrer" class="rounded-lg border border-border px-4 py-2 text-sm font-semibold transition-colors hover:border-accent">Site web <span aria-hidden="true">↗</span></a>
                  }
                  @if (entry.linkedin_url) {
                    <a [href]="entry.linkedin_url" target="_blank" rel="noopener noreferrer" class="rounded-lg border border-border px-4 py-2 text-sm font-semibold transition-colors hover:border-accent">LinkedIn <span aria-hidden="true">↗</span></a>
                  }
                </div>
              </section>
            }

            <p class="mt-8 rounded-xl bg-secondary px-4 py-3 text-sm leading-relaxed text-muted-foreground">
              GoFounders vous met en relation avec ce professionnel ; il n'intervient pas dans votre échange et n'assure pas de conseil juridique
            </p>
          </article>
        } @else {
          <div class="rounded-2xl bg-white p-10 text-center shadow-lg ring-1 ring-border" role="alert">
            <h1 class="text-xl font-semibold text-primary">Cette fiche n'est pas accessible</h1>
            <p class="mt-2 text-muted-foreground">Ce professionnel n'apparaît plus dans l'annuaire</p>
            <a routerLink="/pros" class="mt-5 inline-block rounded-lg bg-primary px-6 py-3 font-semibold text-white hover:bg-primary/90">Voir l'annuaire</a>
          </div>
        }
        }
      </div>
    </div>
  `,
})
export class ProFicheComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly maService = inject(MaService);
  private readonly stats = inject(StatsService);

  readonly pro = signal<ProDirectoryEntry | null>(null);
  readonly loading = signal(true);
  readonly categoryLabel = computed(() => {
    const category = this.pro()?.pro_category;
    return category ? PRO_CATEGORY_LABELS[category] : '';
  });
  readonly initials = computed(() =>
    (this.pro()?.display_name ?? '').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('')
  );
  readonly isOwn = computed(() => this.auth.currentUser()?.uid === this.pro()?.id);

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    try {
      const entry = id ? await this.maService.getProDirectoryEntry(id) : null;
      this.pro.set(entry);
      if (entry && !this.isOwn()) {
        void this.stats.recordProEvent(entry.id, 'profile');
      }
    } finally {
      this.loading.set(false);
    }
  }

  contact(): void {
    const id = this.pro()?.id;
    if (id) {
      void this.router.navigate(['/messages'], { queryParams: { conversation: id } });
    }
  }

  trackWebsite(): void {
    const id = this.pro()?.id;
    if (id) {
      void this.stats.recordProEvent(id, 'website');
    }
  }
}
