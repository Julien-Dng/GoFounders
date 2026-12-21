import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PRO_CLIENT_TYPES, PRO_COVERAGES, PRO_SERVICES, parseProDetails, proModesLabel } from '../../core/config/pro-details';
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
    <div class="min-h-screen bg-secondary px-4 pb-28 pt-24 sm:px-6 sm:pt-28 lg:px-8 lg:pb-16">
      <div class="mx-auto max-w-6xl">
        <a routerLink="/pros" class="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">
          <span aria-hidden="true">←</span> Retour à l'annuaire
        </a>

        @if (loading()) {
          <div class="rounded-[1.125rem] bg-white p-10 text-center text-muted-foreground ring-1 ring-border" role="status">Chargement de la fiche…</div>
        } @else {
        @if (pro(); as entry) {
          <!-- En-tête : identité, accroche, métier, ville et mode d'intervention. -->
          <header class="overflow-hidden rounded-[1.125rem] bg-white ring-1 ring-border">
            <div class="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:gap-7 sm:p-8">
              @if (entry.photo_url) {
                <img [src]="entry.photo_url" [alt]="'Photo de ' + entry.display_name" class="h-24 w-24 flex-shrink-0 rounded-2xl object-cover sm:h-28 sm:w-28">
              } @else {
                <span class="flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-2xl bg-[#EAF0FF] text-3xl font-semibold text-accent sm:h-28 sm:w-28" aria-hidden="true">{{ initials() }}</span>
              }
              <div class="min-w-0 flex-1 sm:border-l sm:border-border sm:pl-7">
                <h1 class="text-2xl font-semibold tracking-tight text-primary sm:text-4xl">{{ entry.display_name }}</h1>
                @if (entry.title) {
                  <p class="mt-1 text-lg text-foreground/85 sm:text-xl">{{ entry.title }}</p>
                }
                @if (details().tagline) {
                  <p class="mt-1 text-base text-muted-foreground">{{ details().tagline }}</p>
                }
                <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-base text-foreground/80">
                  @if (categoryLabel()) {
                    <span class="rounded-full bg-[#EAF0FF] px-3 py-1 text-sm font-semibold text-accent">{{ categoryLabel() }}</span>
                  }
                  @if (entry.location) {
                    <span class="inline-flex items-center gap-1.5">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      {{ entry.location }}
                    </span>
                  }
                  @if (modesLabel()) {
                    <span class="inline-flex items-center gap-1.5 sm:border-l sm:border-border sm:pl-4">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg>
                      {{ modesLabel() }}
                    </span>
                  }
                  @if (entry.has_pro_account) {
                    <span class="rounded-full bg-primary px-3 py-1 text-sm font-semibold text-white">Compte pro</span>
                  }
                </div>
              </div>
            </div>
          </header>

          <div class="mt-6 grid gap-6 lg:grid-cols-3">
            <div class="space-y-6 lg:col-span-2">
              <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="pro-presentation">
                <h2 id="pro-presentation" class="text-xl font-semibold text-primary">Présentation</h2>
                <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ entry.bio || 'Ce professionnel n’a pas encore rédigé sa présentation' }}</p>
              </section>

              @if (services().length > 0) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="pro-domaines">
                  <h2 id="pro-domaines" class="text-xl font-semibold text-primary">Domaines d'intervention</h2>
                  <ul class="mt-4 grid gap-3 sm:grid-cols-2">
                    @for (service of services(); track service.value) {
                      <li class="flex items-center gap-3 rounded-[14px] border border-border px-4 py-3.5 font-semibold text-foreground">
                        <span class="flex-shrink-0 text-accent" aria-hidden="true">
                          @switch (service.icon) {
                            @case ('document') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg> }
                            @case ('chart') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V14M10 20V9M15 20V12M20 20V5"/></svg> }
                            @case ('search') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg> }
                            @case ('handshake') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8"/></svg> }
                            @case ('check') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="m9 12 2 2 4-4"/></svg> }
                            @case ('scale') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M7 21h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/></svg> }
                            @case ('percent') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg> }
                            @case ('coins') { <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M16.71 13.88l.7.71-2.82 2.82"/></svg> }
                          }
                        </span>
                        {{ service.label }}
                      </li>
                    }
                  </ul>
                </section>
              }

              @if (clientTypes().length > 0) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="pro-projets">
                  <h2 id="pro-projets" class="text-xl font-semibold text-primary">Pour quels projets ?</h2>
                  <ul class="mt-3 flex flex-wrap gap-2">
                    @for (client of clientTypes(); track client) {
                      <li class="rounded-full bg-secondary px-3.5 py-1.5 text-sm font-medium text-primary">{{ client }}</li>
                    }
                  </ul>
                </section>
              }
            </div>

            <!-- Contact et repères pratiques. -->
            <aside class="h-fit rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7 lg:sticky lg:top-24" aria-labelledby="pro-contact">
              <h2 id="pro-contact" class="text-xl font-semibold text-primary">Parlons de votre projet</h2>
              <p class="mt-1 text-muted-foreground">Présentez votre besoin à {{ firstName() }}</p>
              @if (!isOwn()) {
                <button type="button" (click)="contact()" class="mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                  Envoyer un message
                </button>
              } @else {
                <a routerLink="/profil/modifier" class="mt-5 flex w-full items-center justify-center rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm">Modifier ma fiche</a>
              }

              @if (entry.website_url || entry.linkedin_url) {
                <ul class="mt-5 space-y-3">
                  @if (entry.website_url) {
                    <li>
                      <a [href]="entry.website_url" (click)="trackWebsite()" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-3 font-semibold text-accent hover:underline">
                        <svg class="text-foreground/70" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>
                        Site du cabinet <span aria-hidden="true">↗</span>
                      </a>
                    </li>
                  }
                  @if (entry.linkedin_url) {
                    <li>
                      <a [href]="entry.linkedin_url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-3 font-semibold text-accent hover:underline">
                        <svg class="text-foreground/70" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.1c0-1.22-.02-2.78-1.7-2.78-1.7 0-1.96 1.33-1.96 2.7V21h-4z"/></svg>
                        LinkedIn <span aria-hidden="true">↗</span>
                      </a>
                    </li>
                  }
                </ul>
              }

              @if (entry.location || coverageLabel()) {
                <ul class="mt-5 space-y-3 border-t border-border pt-5 text-foreground/85">
                  @if (entry.location) {
                    <li class="flex items-center gap-3">
                      <svg class="flex-shrink-0 text-foreground/70" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      Implantation&nbsp;: {{ entry.location }}
                    </li>
                  }
                  @if (coverageLabel()) {
                    <li class="flex items-center gap-3">
                      <svg class="flex-shrink-0 text-foreground/70" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>
                      {{ coverageLabel() }}
                    </li>
                  }
                </ul>
              }
            </aside>
          </div>

          <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <p class="text-sm text-muted-foreground">
              GoFounders facilite la mise en relation. Les prestations sont convenues directement avec le professionnel, et GoFounders n'assure pas de conseil juridique
            </p>
            @if (!isOwn()) {
              <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="inline-flex flex-shrink-0 items-center gap-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-destructive hover:underline">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
                Signaler ce professionnel
              </a>
            }
          </div>

          <!-- Mobile : l'action principale reste à portée de pouce, comme sur la fiche d'une annonce. -->
          @if (!isOwn()) {
            <div class="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-border bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
              <div class="min-w-0">
                <p class="truncate font-semibold text-primary">{{ entry.display_name }}</p>
                @if (categoryLabel()) {
                  <p class="truncate text-sm text-muted-foreground">{{ categoryLabel() }}</p>
                }
              </div>
              <button type="button" (click)="contact()" class="flex flex-shrink-0 items-center gap-2 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Envoyer un message
              </button>
            </div>
          }
        } @else {
          <div class="rounded-[1.125rem] bg-white p-10 text-center ring-1 ring-border" role="alert">
            <h1 class="text-xl font-semibold text-primary">Cette fiche n'est pas accessible</h1>
            <p class="mt-2 text-muted-foreground">Ce professionnel n'apparaît plus dans l'annuaire</p>
            <a routerLink="/pros" class="mt-5 inline-block rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">Voir l'annuaire</a>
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
  readonly details = computed(() => parseProDetails(this.pro()?.pro_details));
  readonly services = computed(() => PRO_SERVICES.filter(option => this.details().services.includes(option.value)));
  readonly clientTypes = computed(() => PRO_CLIENT_TYPES.filter(option => this.details().clientTypes.includes(option.value)).map(option => option.label));
  readonly modesLabel = computed(() => proModesLabel(this.details()));
  readonly coverageLabel = computed(() => PRO_COVERAGES.find(option => option.value === this.details().coverage)?.label ?? '');
  readonly firstName = computed(() => {
    const name = (this.pro()?.display_name ?? '').replace(/^Ma[iî]tre\s+/i, '').trim();
    return name.split(/\s+/)[0] || 'ce professionnel';
  });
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
