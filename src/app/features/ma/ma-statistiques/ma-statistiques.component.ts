import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SectorIconComponent } from '../../../shared/components/sector-icon/sector-icon.component';
import { AuthService } from '../../../core/services/auth.service';
import { DailyViews, ProStats, SellerStats, StatsService } from '../../../core/services/stats.service';

const EMPTY_STATS: SellerStats = { listings: [], daily: [], contacts: { contacts_total: 0, contacts_period: 0 } };

// Tableau de bord du vendeur : vues de ses annonces, dossiers consultés par les repreneurs, contacts reçus.
@Component({
  selector: 'app-ma-statistiques',
  standalone: true,
  imports: [RouterLink, SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-6xl">
        <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 class="text-2xl font-semibold text-primary sm:text-4xl">Mes statistiques</h1>
            <p class="mt-2 text-muted-foreground">L'intérêt suscité par vos annonces auprès des repreneurs</p>
          </div>
          @if (showPeriods()) {
          <div class="flex gap-2" role="group" aria-label="Période">
            @for (option of periods; track option) {
              <button
                type="button"
                (click)="setPeriod(option)"
                [attr.aria-pressed]="days() === option"
                [class]="days() === option
                  ? 'rounded-full border border-primary bg-white px-4 py-2 text-sm font-semibold text-primary ring-1 ring-primary'
                  : 'rounded-full border border-input bg-white px-4 py-2 text-sm font-semibold text-foreground/80 transition-colors hover:border-primary/40'"
              >{{ option }} jours</button>
            }
          </div>
          }
        </div>

        @if (!isLoading() && proStats(); as pro) {
          <section class="mb-6 rounded-[1.125rem] bg-white ring-1 ring-border p-6" aria-labelledby="pro-stats-title">
            <div class="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
              <h2 id="pro-stats-title" class="text-lg font-semibold">Votre fiche dans l'annuaire</h2>
              @if (!pro.is_listed) {
                <a routerLink="/tarifs" fragment="pros" class="text-sm font-semibold text-accent hover:underline">Apparaître dans l'annuaire</a>
              }
            </div>
            @if (pro.is_listed) {
              <div class="mt-4 grid gap-4 sm:grid-cols-2">
                <div class="rounded-[14px] border border-border p-4">
                  <div class="text-sm font-semibold text-muted-foreground">Vues de votre fiche</div>
                  <div class="mt-1 text-3xl font-semibold text-primary">{{ pro.profile_views_period }}</div>
                  <div class="text-sm text-muted-foreground">sur {{ days() }} jours · {{ pro.profile_views_total }} au total</div>
                </div>
                <div class="rounded-[14px] border border-border p-4">
                  <div class="text-sm font-semibold text-muted-foreground">Clics vers votre site</div>
                  <div class="mt-1 text-3xl font-semibold text-primary">{{ pro.website_clicks_period }}</div>
                  <div class="text-sm text-muted-foreground">sur {{ days() }} jours · {{ pro.website_clicks_total }} au total</div>
                </div>
              </div>
              <p class="mt-3 text-sm text-muted-foreground">Les messages reçus sont comptés dans « Contacts reçus »</p>
            } @else {
              <p class="mt-2 text-sm text-muted-foreground">Votre fiche n'est pas visible dans l'annuaire. Activez l'offre Annuaire ou Compte pro pour être trouvé par les cédants et les repreneurs</p>
            }
          </section>
        }

        @if (isLoading()) {
          <p class="text-muted-foreground">Chargement…</p>
        } @else if (stats().listings.length === 0) {
          <div class="rounded-[1.125rem] bg-white border border-dashed border-input p-10 text-center">
            <p class="text-muted-foreground">Vous n'avez pas encore d'annonce</p>
            <p class="mt-1 text-sm text-muted-foreground">Contacts reçus sur {{ days() }} jours : {{ stats().contacts.contacts_period }} ({{ stats().contacts.contacts_total }} au total)</p>
            <a routerLink="/ma/deposer" class="mt-4 inline-block rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-[#173bc3]">Déposer une annonce</a>
          </div>
        } @else {
          @if (!hasPublished()) {
          <div class="rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6" role="status">
            <p class="font-semibold text-primary">Vos statistiques commenceront à la publication de votre annonce</p>
            <p class="mt-1 text-sm text-muted-foreground">Une fois relue et en ligne, vous suivrez ici ses vues, les dossiers ouverts et les contacts reçus</p>
            <a routerLink="/ma/mes-annonces" class="mt-4 inline-block rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-[#173bc3]">Voir mes annonces</a>
          </div>
          } @else {
          <div class="grid grid-cols-3 gap-2 sm:gap-4">
            @for (tile of tiles(); track tile.label) {
              <div class="rounded-[1.125rem] bg-white p-3.5 ring-1 ring-border sm:p-5">
                <div class="text-xs font-semibold text-muted-foreground sm:text-sm">{{ tile.label }}</div>
                <div class="mt-1.5 text-2xl font-semibold text-primary sm:mt-2 sm:text-4xl">{{ tile.value }}</div>
                <div class="mt-1 text-xs text-muted-foreground sm:text-sm">{{ tile.detail }}</div>
              </div>
            }
          </div>

          <section class="mt-4 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:mt-6 sm:p-6" aria-labelledby="chart-title">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 id="chart-title" class="text-lg font-semibold">Vues de vos annonces par jour</h2>
              <span class="h-5 text-sm text-foreground/80" aria-live="polite">{{ hoveredLabel() }}</span>
            </div>

            <div class="mt-4 flex gap-3">
              <div class="flex h-40 flex-col justify-between text-right text-sm text-muted-foreground" aria-hidden="true">
                <span>{{ chartMax() }}</span>
                <span>0</span>
              </div>
              <div class="min-w-0 flex-1">
                <div
                  class="flex h-40 items-end gap-[2px] border-b border-border"
                  role="img"
                  [attr.aria-label]="chartSummary()"
                  (mouseleave)="hovered.set(null)"
                >
                  @for (point of stats().daily; track point.day; let index = $index) {
                    <div
                      class="flex h-full flex-1 cursor-default items-end"
                      (mouseenter)="hovered.set(index)"
                    >
                      <div
                        class="w-full rounded-t-[4px] transition-colors"
                        [class]="hovered() === index ? 'bg-primary' : 'bg-accent'"
                        [style.height.%]="barHeight(point)"
                        [style.min-height.px]="point.page_views > 0 ? 2 : 0"
                      ></div>
                    </div>
                  }
                </div>
                <div class="mt-2 flex justify-between text-sm text-muted-foreground" aria-hidden="true">
                  <span>{{ shortDate(firstDay()) }}</span>
                  <span>{{ shortDate(lastDay()) }}</span>
                </div>
              </div>
            </div>

            <details class="mt-4 text-sm">
              <summary class="cursor-pointer font-semibold text-accent">Voir les données</summary>
              <div class="mt-3 max-h-64 overflow-y-auto">
                <table class="w-full text-left text-sm">
                  <thead class="text-sm text-muted-foreground">
                    <tr><th class="py-1 pr-4">Jour</th><th class="py-1 pr-4">Vues</th><th class="py-1">Dossiers consultés</th></tr>
                  </thead>
                  <tbody>
                    @for (point of stats().daily; track point.day) {
                      <tr class="border-t border-border"><td class="py-1 pr-4">{{ shortDate(point.day) }}</td><td class="py-1 pr-4">{{ point.page_views }}</td><td class="py-1">{{ point.dossier_views }}</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </details>
          </section>
          }

          @if (shownListings().length) {
          <section class="mt-4 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:mt-6 sm:p-6" aria-labelledby="detail-title">
            <h2 id="detail-title" class="text-lg font-semibold">Détail par annonce</h2>
            <ul class="mt-4 space-y-3">
              @for (listing of shownListings(); track listing.listing_id) {
                <li class="rounded-[14px] border border-border p-4">
                  <div class="flex items-start gap-3">
                    <app-sector-icon [sector]="listing.sector" class="!h-10 !w-10 flex-shrink-0 !rounded-xl" />
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <a [routerLink]="['/ma/annonce', listing.listing_id]" class="font-semibold text-primary hover:text-accent">{{ listing.sector }}@if (listing.region) { · {{ listing.region }}}</a>
                        <span class="rounded-full px-2.5 py-0.5 text-xs font-medium" [class]="listing.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-secondary text-muted-foreground'">{{ statusLabel(listing.status) }}</span>
                      </div>
                      <dl class="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                        <div><dt class="text-muted-foreground">Vues ({{ days() }} j)</dt><dd class="mt-0.5 text-base font-semibold text-primary">{{ listing.page_views_period }}</dd></div>
                        <div><dt class="text-muted-foreground">Dossiers ({{ days() }} j)</dt><dd class="mt-0.5 text-base font-semibold text-primary">{{ listing.dossier_views_period }}</dd></div>
                        <div class="col-span-2 sm:col-span-1"><dt class="text-muted-foreground">Depuis la publication</dt><dd class="mt-0.5 text-primary">{{ listing.page_views_total }} vues · {{ listing.dossier_views_total }} dossiers</dd></div>
                      </dl>
                    </div>
                    @if (listing.status === 'active' || listing.status === 'sold') {
                      <a [routerLink]="['/ma/vendue', listing.listing_id]" class="hidden flex-shrink-0 rounded-[10px] border border-input bg-white px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-secondary sm:inline-block">{{ listing.status === 'sold' ? 'Mon témoignage' : "J'ai vendu" }}</a>
                    }
                  </div>
                  @if (listing.status === 'active' || listing.status === 'sold') {
                    <a [routerLink]="['/ma/vendue', listing.listing_id]" class="mt-3 block rounded-[10px] border border-input bg-white px-4 py-2 text-center text-sm font-semibold text-primary transition-colors hover:bg-secondary sm:hidden">{{ listing.status === 'sold' ? 'Mon témoignage' : "J'ai vendu" }}</a>
                  }
                </li>
              }
            </ul>
            <p class="mt-4 text-sm text-muted-foreground">
              Une vue est comptée au plus une fois par jour pour un membre connecté ; vos propres visites ne sont pas comptées.
              « Dossier consulté » : un repreneur avec un accès en cours a ouvert le dossier complet
            </p>
          </section>
          }
        }
      </div>
    </div>
  `,
})
export class MaStatistiquesComponent implements OnInit {
  private readonly statsService = inject(StatsService);
  private readonly auth = inject(AuthService);

  readonly periods = [7, 30, 90];
  readonly days = signal(30);
  readonly stats = signal<SellerStats>(EMPTY_STATS);
  readonly isLoading = signal(true);
  readonly hovered = signal<number | null>(null);
  // Professionnels uniquement : statistiques de la fiche annuaire.
  readonly proStats = signal<ProStats | null>(null);

  // Annonce déjà publiée (en ligne, retirée ou vendue) : sinon, ni chiffres ni graphique.
  // Brouillons et annonces jamais publiées : pas de chiffres à montrer.
  readonly shownListings = computed(() => this.stats().listings.filter(listing => listing.status !== 'draft'));
  // Période inutile tant qu'aucune annonce n'a été publiée (sauf fiche d'annuaire ou contacts reçus sans annonce).
  readonly showPeriods = computed(() => this.isLoading() || !!this.proStats() || this.stats().listings.length === 0 || this.hasPublished());
  readonly hasPublished = computed(() => this.stats().listings.some(listing => ['active', 'withdrawn', 'sold'].includes(listing.status)));

  readonly tiles = computed(() => {
    const { listings, contacts } = this.stats();
    const pageViews = listings.reduce((total, listing) => total + listing.page_views_period, 0);
    const dossierViews = listings.reduce((total, listing) => total + listing.dossier_views_period, 0);
    const days = this.days();

    return [
      { label: 'Vues des annonces', value: pageViews, detail: `sur ${days} jours` },
      { label: 'Dossiers consultés', value: dossierViews, detail: `par des repreneurs, sur ${days} jours` },
      { label: 'Contacts reçus', value: contacts.contacts_period, detail: `sur ${days} jours · ${contacts.contacts_total} au total` },
    ];
  });

  readonly firstDay = computed(() => this.stats().daily.at(0)?.day);
  readonly lastDay = computed(() => this.stats().daily.at(-1)?.day);
  readonly chartMax = computed(() => Math.max(1, ...this.stats().daily.map(point => point.page_views)));
  readonly hoveredLabel = computed(() => {
    const index = this.hovered();
    const point = index === null ? undefined : this.stats().daily[index];
    return point ? `${this.shortDate(point.day)} : ${point.page_views} vue${point.page_views > 1 ? 's' : ''}, ${point.dossier_views} dossier${point.dossier_views > 1 ? 's' : ''}` : '';
  });
  readonly chartSummary = computed(() => {
    const total = this.stats().daily.reduce((sum, point) => sum + point.page_views, 0);
    return `Vues par jour sur ${this.days()} jours : ${total} au total, maximum ${this.chartMax()} en une journée.`;
  });

  ngOnInit(): void {
    void this.load();
  }

  setPeriod(days: number): void {
    this.days.set(days);
    void this.load();
  }

  barHeight(point: DailyViews): number {
    return (point.page_views / this.chartMax()) * 100;
  }

  shortDate(day: string | undefined): string {
    return day ? new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '';
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = { active: 'En ligne', sold: 'Vendue', withdrawn: 'Retirée', draft: 'Brouillon', changes_requested: 'À corriger', refused: 'Refusée' };
    return labels[status] ?? status;
  }

  private async load(): Promise<void> {
    this.isLoading.set(true);
    this.hovered.set(null);
    const isPro = this.auth.currentUser()?.profileType === 'pro';
    const [stats, proStats] = await Promise.all([
      this.statsService.getSellerStats(this.days()),
      isPro ? this.statsService.getProStats(this.days()) : Promise.resolve(null),
    ]);
    this.stats.set(stats);
    this.proStats.set(proStats);
    this.isLoading.set(false);
  }
}
