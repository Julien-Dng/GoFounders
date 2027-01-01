import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { StickyBarDirective } from '../../../shared/directives/sticky-bar.directive';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MaListingData } from '../../../core/data/mock-platform.data';
import { INTRO_SUMMARY, OFFER_PRICES } from '../../../core/config/offers';
import { canPublishMa, hasBuyerPlus } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { MaService } from '../../../core/services/ma.service';
import { NavStateService } from '../../../core/services/nav-state.service';
import { FEATURES } from '../../../core/config/features';
import { formatEuros, formatMultiple, listingMetrics, publishedLabel } from '../../../core/ma/listing-metrics';
import { lastGrowth, revenueSeries } from '../../../core/ma/listing-options';

type SortKey = 'pertinence' | 'recent' | 'prix-asc' | 'prix-desc' | 'ca-desc' | 'benefice-desc' | 'multiple-asc';
import { FavoriteButtonComponent } from '../../../shared/components/favorite-button/favorite-button.component';
import { VerifiedBadgeComponent } from '../../../shared/components/verified-badge/verified-badge.component';
import { RevealDirective } from '../../../shared/directives/reveal.directive';
import { MetricFact, guessActivityKind, metricFacts } from '../../../core/ma/activity-kinds';
import { SECTORS } from '../../../core/config/sectors';
import { ListingCoverComponent } from '../../../shared/components/listing-cover/listing-cover.component';
import { ListingCardComponent } from '../../../shared/components/listing-card/listing-card.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';
import { ExamplesSectionComponent } from '../../../shared/components/examples-section/examples-section.component';
import { RepriseStepsComponent } from '../../../shared/components/reprise-steps/reprise-steps.component';
import { EXAMPLE_LISTINGS, showExamples } from '../../../core/data/examples.data';


@Component({
  selector: 'app-ma-home',
  standalone: true,
  imports: [FooterComponent, NgClass, RouterLink, StickyBarDirective, VerifiedBadgeComponent, RevealDirective, FavoriteButtonComponent, ListingCoverComponent, ListingCardComponent, ExamplesSectionComponent, RepriseStepsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary">
      @if (isMember()) {
        <!-- Membre connecté : même cadre que l'espace membre, titre compact puis directement la recherche. -->
        <div class="px-4 pt-24 sm:px-6 sm:pt-28 lg:px-8">
          <div class="mx-auto flex max-w-[78rem] flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 class="text-2xl font-semibold text-primary sm:text-4xl">Entreprises à reprendre</h1>
              <p class="mt-2 text-muted-foreground">Des entreprises de tous secteurs, partout en France. Dossier et contact du cédant : 50 € par entreprise</p>
            </div>
            @if (hasListing()) {
              <a routerLink="/ma/mes-annonces" class="inline-block flex-shrink-0 self-start rounded-[10px] border border-input bg-white px-4 py-2 text-center text-sm font-semibold text-primary transition-colors hover:bg-secondary sm:self-auto">Mes annonces</a>
            } @else if (canDepositListing()) {
              <a routerLink="/ma/deposer" class="inline-block flex-shrink-0 self-start rounded-[10px] border border-input bg-white px-4 py-2 text-center text-sm font-semibold text-primary transition-colors hover:bg-secondary sm:self-auto">Déposer une annonce</a>
            }
          </div>
        </div>
      } @else {
      <!-- V3 : en-tête clair, titre et prix du dossier ; la recherche et les filtres suivent juste dessous. -->
      <section class="bg-secondary px-4 pb-6 pt-24 sm:px-6 sm:pb-8 sm:pt-28 lg:px-8 lg:pt-32">
        <div class="mx-auto flex max-w-[78rem] flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 class="text-[length:calc(2.25rem*var(--text-scale,1)*var(--title-scale,1))] leading-tight text-primary sm:text-5xl">Entreprises à reprendre</h1>
            <p class="mt-3 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
              Consultez les annonces librement. Le dossier et le contact du cédant coûtent {{ introPrice }} par entreprise
            </p>
          </div>
          @if (canDepositListing()) {
            <a routerLink="/ma/deposer" class="inline-block flex-shrink-0 self-start rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] lg:self-auto text-sm">
              Déposer une annonce
            </a>
          }
        </div>
      </section>
      }
      <section id="ma-listings" class="scroll-mt-20 px-4 pb-16 pt-2 sm:px-6 sm:pt-4 lg:px-8">
        <div class="mx-auto max-w-[78rem]">
          <div appStickyBar (dismiss)="filtersOpen.set(false)">
            <!-- Barre de recherche, puis filtres en pastilles (appliqués aussitôt) ; « Filtres » ouvre les autres critères. -->
            <div class="relative">
              <label for="ma-search" class="sr-only">Rechercher une entreprise</label>
              <svg class="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              <input id="ma-search" type="search" [value]="query()" (input)="query.set($any($event.target).value)" placeholder="Boulangerie, BTP, e-commerce, Lyon…"
                     class="w-full rounded-full border border-input bg-white py-3.5 pl-14 pr-12 text-base text-primary shadow-sm outline-none transition-colors hover:border-primary focus:border-primary focus:ring-2 focus:ring-accent/20 [&::-webkit-search-cancel-button]:hidden">
              @if (query()) {
                <button type="button" (click)="query.set('')" aria-label="Effacer la recherche" class="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-primary hover:bg-secondary">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
                </button>
              }
            </div>
            <div class="mt-3 scrollbar-none -mx-1 flex flex-nowrap items-center gap-2.5 overflow-x-auto px-1 py-0.5 sm:flex-wrap sm:overflow-visible [&>*]:flex-shrink-0">
              <button type="button" (click)="filtersOpen.set(!filtersOpen())" [attr.aria-expanded]="filtersOpen()" aria-controls="ma-filters"
                      class="inline-flex items-center gap-2 rounded-full border bg-white py-2 pl-4 font-semibold max-sm:text-[16px] text-primary transition-colors hover:border-primary text-sm"
                      [ngClass]="moreFilterCount() > 0 || filtersOpen() ? 'border-primary pr-2.5' : 'border-input pr-4'">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>
                Filtres
                @if (moreFilterCount() > 0) {
                  <span class="flex h-6 min-w-6 items-center justify-center rounded-full border border-primary px-1.5 text-sm font-bold">{{ moreFilterCount() }}<span class="sr-only"> actifs</span></span>
                }
              </button>
              <div class="relative" [ngClass]="selectedSector() !== '' ? 'text-primary' : 'text-foreground/75'">
                <label for="filter-sector" class="sr-only">Secteur</label>
                <select id="filter-sector" [value]="selectedSector()" (change)="selectedSector.set($any($event.target).value)"
                        class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                        [ngClass]="selectedSector() !== '' ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                  <option value="">Secteur</option>
                  @for (sector of sectors(); track sector) {
                    <option [value]="sector" [selected]="sector === selectedSector()">{{ sector }}</option>
                  }
                </select>
                <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
              </div>
              <div class="relative" [ngClass]="region() !== '' ? 'text-primary' : 'text-foreground/75'">
                <label for="filter-region" class="sr-only">Région</label>
                <select id="filter-region" [value]="region()" (change)="region.set($any($event.target).value)"
                        class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                        [ngClass]="region() !== '' ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                  <option value="">Région</option>
                  @for (item of regions(); track item) {
                    <option [value]="item" [selected]="item === region()">{{ item }}</option>
                  }
                </select>
                <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
              </div>
              <div class="relative" [ngClass]="selectedPrice() !== '' ? 'text-primary' : 'text-foreground/75'">
                <label for="filter-price" class="sr-only">Budget</label>
                <select id="filter-price" [value]="selectedPrice()" (change)="selectedPrice.set($any($event.target).value)"
                        class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                        [ngClass]="selectedPrice() !== '' ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                  @for (range of priceRanges; track range.value) {
                    <option [value]="range.value" [selected]="range.value === selectedPrice()">{{ range.value ? range.label : 'Budget' }}</option>
                  }
                </select>
                <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
              </div>
              @if (activeFilterCount() > 0) {
                <button type="button" (click)="resetFilters()" class="inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-2.5 font-semibold text-accent transition-colors hover:bg-white">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                  Réinitialiser
                </button>
              }
            </div>

            <div id="ma-filters" [attr.inert]="filtersOpen() ? null : ''" [attr.aria-hidden]="!filtersOpen()"
               class="absolute inset-x-0 top-full z-10 mt-1 origin-top transition-[opacity,transform,visibility] duration-200 ease-out grid max-h-[65vh] overflow-y-auto gap-4 rounded-2xl bg-white p-5 shadow-lg ring-1 ring-border sm:grid-cols-2 lg:grid-cols-3"
               [ngClass]="filtersOpen() ? 'visible translate-y-0 opacity-100' : 'pointer-events-none invisible -translate-y-1 opacity-0'">
              <div>
                <label class="mb-1.5 block text-sm font-medium text-foreground/85" for="filter-type">Type de cession</label>
                <select id="filter-type" [value]="selectedType()" (change)="selectedType.set($any($event.target).value)" class="w-full rounded border border-input bg-white px-3 py-2.5 text-base outline-none focus:border-primary">
                  <option value="">Tous les types</option>
                  @for (type of types(); track type) {
                    <option [value]="type" [selected]="type === selectedType()">{{ type }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="mb-1.5 block text-sm font-medium text-foreground/85" for="filter-revenue">Chiffre d'affaires</label>
                <select id="filter-revenue" [value]="selectedRevenue()" (change)="selectedRevenue.set($any($event.target).value)" class="w-full rounded border border-input bg-white px-3 py-2.5 text-base outline-none focus:border-primary">
                  @for (range of revenueRanges; track range.value) {
                    <option [value]="range.value" [selected]="range.value === selectedRevenue()">{{ range.label }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="mb-1.5 block text-sm font-medium text-foreground/85" for="filter-margin">Marge nette</label>
                <select id="filter-margin" [value]="minMargin()" (change)="minMargin.set($any($event.target).value)" class="w-full rounded border border-input bg-white px-3 py-2.5 text-base outline-none focus:border-primary">
                  @for (option of marginOptions; track option.value) {
                    <option [value]="option.value" [selected]="option.value === minMargin()">{{ option.label }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="ma-sort" class="mb-1.5 block text-sm font-medium text-foreground/85">Trier</label>
                <select id="ma-sort" [value]="sort()" (change)="sort.set($any($event.target).value)" class="w-full rounded border border-input bg-white px-3 py-2.5 text-base outline-none focus:border-primary">
                  @for (option of sortOptions; track option.value) {
                    <option [value]="option.value" [selected]="option.value === sort()">{{ option.label }}</option>
                  }
                </select>
              </div>
              <label class="flex cursor-pointer items-center gap-3 self-end pb-2.5 text-base text-foreground/85">
                <input type="checkbox" [checked]="verifiedOnly()" (change)="verifiedOnly.set($any($event.target).checked)" class="h-4 w-4 rounded border-input accent-[#2450E8]">
                Justificatifs contrôlés uniquement
              </label>
            </div>
          </div>

          @if (!loaded()) {
            <p class="py-16 text-center text-muted-foreground" role="status">Chargement…</p>
          } @else if (filteredListings().length === 0) {
            <div class="py-16 text-center">
              <p class="text-base text-muted-foreground">Aucune annonce ne correspond à ces critères</p>
              @if (activeFilterCount() > 0) {
                <button type="button" (click)="resetFilters()" class="mt-3 font-medium text-accent underline-offset-4 hover:underline">Effacer les filtres</button>
              }
            </div>
          } @else {
            @if (featured().length > 0) {
              <!-- À la une : annonces en vedette, 2 à la fois sur ordinateur, 1 sur mobile. -->
              <section class="mt-8" aria-labelledby="ma-featured-title" aria-roledescription="carrousel">
                <div class="flex items-center justify-between gap-4">
                  <h2 id="ma-featured-title" class="text-2xl text-primary sm:text-3xl">À la une</h2>
                  @if (featuredPages() > 1) {
                    <div class="flex items-center gap-2">
                      <p class="tabular mr-1 text-sm text-muted-foreground lg:hidden">{{ featuredPage() + 1 }} / {{ featuredPages() }}</p>
                      <button type="button" (click)="moveFeatured(-1)" aria-label="Annonces à la une précédentes" class="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white text-primary transition-colors hover:border-primary">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M10 6l-6 6 6 6"/></svg>
                      </button>
                      <button type="button" (click)="moveFeatured(1)" aria-label="Annonces à la une suivantes" class="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white text-primary transition-colors hover:border-primary">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                      </button>
                    </div>
                  }
                </div>
                <ul class="mt-4 grid gap-5 lg:grid-cols-2" aria-live="polite">
                  @for (item of featuredVisible(); track item.listing.id) {
                    <li>
                      <article class="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-border transition-shadow hover:shadow-xl" [attr.aria-labelledby]="'featured-' + item.listing.id">
                        <app-listing-cover class="aspect-[5/2] w-full" [listingId]="item.listing.id" [sector]="item.listing.sector" [photoUrl]="item.listing.coverPhotoUrl" />
                        <div class="flex flex-1 flex-col p-5">
                        <div class="mb-4 flex items-start gap-4 pr-10">
                          <div class="min-w-0">
                            <span class="inline-block rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-white">En vedette</span>
                            <h3 [id]="'featured-' + item.listing.id" class="mt-2 text-lg font-bold leading-snug text-primary group-hover:text-accent sm:text-xl">
                              <a [routerLink]="['/ma/annonce', item.listing.id]" class="after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:underline">{{ item.listing.title || item.listing.sector }}</a>
                              @if (item.listing.verified) { <app-verified-badge [size]="18" class="ml-1" label="Justificatifs contrôlés par Foundeel" /> }
                            </h3>
                            <p class="mt-1 text-sm text-muted-foreground">{{ item.listing.sector }} · {{ item.listing.region }}</p>
                          </div>
                        </div>
                        <app-favorite-button class="absolute right-3 top-3 z-10" [listingId]="item.listing.id" [label]="item.listing.title || item.listing.sector" />
                        <div class="mt-auto flex items-end gap-5 border-t border-border pt-3">
                          <div class="tabular">
                            <p class="text-sm text-muted-foreground">{{ revenueLabel(item.listing) }}</p>
                            <p class="text-lg font-bold text-primary">{{ euros(item.metrics.revenue) }}</p>
                          </div>
                          <div class="tabular border-l border-border pl-5">
                            <p class="text-sm text-muted-foreground">Prix demandé</p>
                            <p class="text-lg font-bold text-accent">{{ priceRange(item.listing) }}</p>
                          </div>
                          <svg class="mb-1 ml-auto flex-shrink-0 text-accent transition-transform group-hover:translate-x-1" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                        </div>
                        @if (sectorFact(item.listing); as fact) {
                          <p class="tabular mt-2 text-sm text-muted-foreground">{{ fact.shortLabel }} : <span class="font-semibold text-primary">{{ fact.value }}</span></p>
                        }
                        </div>
                      </article>
                    </li>
                  }
                </ul>
              </section>
            }

            @if (others().length > 0) {
              <section class="mt-10" aria-labelledby="ma-others-title">
                <div class="flex items-end justify-between gap-4">
                  <h2 id="ma-others-title" class="text-2xl text-primary sm:text-3xl">{{ featured().length > 0 ? 'Les autres entreprises' : 'Les entreprises' }}</h2>
                  <p class="tabular text-muted-foreground" aria-live="polite">{{ others().length }} annonce{{ others().length > 1 ? 's' : '' }}</p>
                </div>
                <ul class="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  @for (item of others(); track item.listing.id; let i = $index) {
                    <li appReveal [revealDelay]="(i % 3) * 80">
                      <app-listing-card [listing]="item.listing" />
                    </li>
                  }
                </ul>
              </section>
            }

            @if (examples().length > 0) {
              <app-examples-section kind="entreprises" [listings]="examples()" [launch]="listings().length === 0" />
            }
          }
        </div>
      </section>

      @if (!isMember()) {
        <app-reprise-steps />
      }

      <!-- Bandeau cédant : visiteurs seulement (un membre a « Déposer une annonce » ou « Mes annonces » en haut de page). -->
      @if (!isMember()) {
      <section class="relative overflow-hidden bg-primary px-4 py-20 text-primary-foreground sm:px-6 lg:px-8 lg:py-24" aria-labelledby="ma-sell-title">
        <img src="/assets/images/provisoire/statistiques-ecran.jpg" alt="" aria-hidden="true" width="1400" height="933" loading="lazy" class="absolute inset-0 h-full w-full object-cover">
        <div class="absolute inset-0" style="background: rgba(13, 27, 45, 0.86)" aria-hidden="true"></div>
        <div class="relative mx-auto flex max-w-[78rem] flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          @if (hasListing()) {
            <!-- Membre qui a déjà une annonce (brouillon compris) : la suivre plutôt qu'en déposer une autre. -->
            <div>
              <h2 id="ma-sell-title" class="text-3xl sm:text-4xl">Suivez votre annonce</h2>
              <p class="mt-3 max-w-[60ch] text-base leading-relaxed text-primary-foreground/75">
                Son état, les dossiers ouverts par les repreneurs et vos statistiques sont dans Mes annonces
              </p>
            </div>
            <div class="flex flex-shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
              <a routerLink="/ma/statistiques" class="px-2 py-3 text-center font-medium text-white underline decoration-white/40 decoration-2 underline-offset-4 hover:decoration-white">Voir mes statistiques</a>
              <a routerLink="/ma/mes-annonces" class="rounded-[10px] bg-white px-4 py-2 text-center font-semibold text-primary transition-colors hover:bg-white/90 text-sm">Voir mes annonces</a>
            </div>
          } @else {
          <div>
            <h2 id="ma-sell-title" class="text-3xl sm:text-4xl">Vous souhaitez vendre votre entreprise ?</h2>
            <p class="mt-3 max-w-[60ch] text-base leading-relaxed text-primary-foreground/75">
              Publication gratuite pendant le lancement. Votre annonce reste anonyme et les détails sont réservés aux repreneurs vérifiés
            </p>
          </div>
          @if (canDepositListing()) {
            <div class="flex flex-shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
              <a routerLink="/estimation" class="px-2 py-3 text-center font-medium text-white underline decoration-white/40 decoration-2 underline-offset-4 hover:decoration-white">Estimer sa valeur d'abord</a>
              <a routerLink="/ma/deposer" class="rounded-[10px] bg-white px-4 py-2 text-center font-semibold text-primary transition-colors hover:bg-white/90 text-sm">Déposer mon annonce</a>
            </div>
          } @else {
            <p class="text-base text-primary-foreground/75">Le dépôt d'annonce est réservé aux comptes vendeur et professionnels</p>
          }
          }
        </div>
      </section>
      }
    </div>
    @if (!isMember()) {
      <app-footer />
    }
  `
})
export class MaHomeComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly maService = inject(MaService);
  private readonly navState = inject(NavStateService);

  readonly selectedSector = signal('');
  readonly selectedType = signal('');
  readonly selectedRevenue = signal('');
  readonly selectedPrice = signal('');
  readonly region = signal('');
  readonly minMargin = signal('');
  readonly verifiedOnly = signal(false);
  readonly sort = signal<SortKey>('pertinence');
  // Recherche libre (secteur, région, résumé), préremplie depuis l'accueil (?q=).
  readonly query = signal('');
  // Mobile : filtres repliés pour que les annonces soient visibles dès le premier écran.
  readonly filtersOpen = signal(false);
  readonly listings = signal<MaListingData[]>([]);
  readonly loaded = signal(false);
  // Vraies annonces, puis les exemples du lancement tant qu'il y a peu d'annonces : mêmes filtres, affichage à part.
  private readonly pool = computed<MaListingData[]>(() =>
    this.loaded() && showExamples(this.listings().length) ? [...this.listings(), ...EXAMPLE_LISTINGS] : this.listings()
  );
  readonly accessRequiredNotice = computed(() =>
    this.route.snapshot.queryParamMap.get('access') === 'required'
  );

  readonly introPrice = OFFER_PRICES.INTRO.label;
  readonly introSummary = INTRO_SUMMARY.replace(/\.$/, '');
  readonly revenueRanges = [
    { value: '', label: 'Tous les montants' },
    { value: '0-100000', label: 'Moins de 100 k€' },
    { value: '100000-500000', label: '100 à 500 k€' },
    { value: '500000-1000000', label: '500 k€ à 1 M€' },
    { value: '1000000-', label: 'Plus de 1 M€' },
  ];
  readonly priceRanges = [
    { value: '', label: 'Tous les prix' },
    { value: '0-250000', label: 'Moins de 250 k€' },
    { value: '250000-500000', label: '250 à 500 k€' },
    { value: '500000-1000000', label: '500 k€ à 1 M€' },
    { value: '1000000-', label: 'Plus de 1 M€' },
  ];
  readonly marginOptions = [
    { value: '', label: 'Toutes les marges' },
    { value: '10', label: '10 % et plus' },
    { value: '20', label: '20 % et plus' },
    { value: '30', label: '30 % et plus' },
  ];
  readonly sortOptions: Array<{ value: SortKey; label: string }> = [
    { value: 'pertinence', label: 'Recommandées' },
    { value: 'recent', label: 'Plus récentes' },
    { value: 'prix-asc', label: 'Prix croissant' },
    { value: 'prix-desc', label: 'Prix décroissant' },
    { value: 'ca-desc', label: "Chiffre d'affaires" },
    { value: 'benefice-desc', label: 'Bénéfice net' },
    { value: 'multiple-asc', label: 'Multiple le plus bas' },
  ];
  readonly euros = formatEuros;
  readonly multiple = formatMultiple;
  // Secteurs des annonces, plus celui choisi depuis l'accueil (?secteur=) même sans annonce, pour qu'il reste visible.
  readonly sectors = computed(() => [...new Set([...this.pool().map(listing => listing.sector), this.selectedSector()].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')));
  readonly types = computed(() => [...new Set(this.pool().map(listing => listing.type))].sort((a, b) => a.localeCompare(b, 'fr')));
  readonly activeFilterCount = computed(() =>
    [this.selectedSector(), this.selectedType(), this.selectedRevenue(), this.selectedPrice(), this.minMargin(), this.verifiedOnly(), this.region().trim(), this.query().trim()].filter(Boolean).length
  );

  // Dossier complet : 50 € par entreprise pour tout membre. Dépôt : tout membre (ou visiteur, invité à s'inscrire).
  // Visiteurs et acheteurs sans accès Plus : les annonces de moins de 48 h leur sont masquées par Supabase.
  readonly showEarlyAccessHint = computed(() => {
    const user = this.auth.currentUser();
    return FEATURES.buyerPlus && (!user || !hasBuyerPlus(user));
  });
  // Membre connecté : la page s'affiche dans l'espace membre (bandeau), sans le grand en-tête des visiteurs.
  readonly isMember = this.auth.isAuthenticated;
  // Annonce du membre (brouillon compris) : « Mes annonces » remplace « Déposer une annonce ».
  readonly hasListing = computed(() => this.isMember() && this.navState.flags().listing);
  readonly canDepositListing = computed(() => !this.auth.isAuthenticated() || canPublishMa(this.auth.currentUser()));
  readonly showAccessCta = computed(() =>
    !this.auth.isAuthenticated()
  );
  readonly accessCtaLabel = computed(() =>
    'Créer un compte repreneur'
  );
  readonly filteredListings = computed(() => {
    const region = this.normalize(this.region());
    const words = this.normalize(this.query()).split(/\s+/).filter(Boolean);
    const minMargin = Number(this.minMargin() || 0);

    const items = this.pool()
      .map(listing => {
        const metrics = listingMetrics(listing);
        const growth = lastGrowth(revenueSeries(listing.revenueHistory, listing.revenueYear, metrics.revenue));
        return { listing, metrics, growth, published: publishedLabel(metrics.publishedAt) };
      })
      .filter(({ listing, metrics }) =>
        (!this.selectedSector() || listing.sector === this.selectedSector())
        && (!this.selectedType() || listing.type === this.selectedType())
        && this.inRange(metrics.revenue, this.selectedRevenue())
        && this.inRange(metrics.priceMax ?? metrics.priceMin, this.selectedPrice())
        && (!minMargin || (metrics.margin ?? -Infinity) >= minMargin)
        && (!this.verifiedOnly() || !!listing.verified)
        && (!region || this.normalize(listing.region).includes(region))
        && words.every(word => this.normalize(`${listing.sector} ${listing.region} ${listing.type} ${listing.title ?? ''} ${listing.summary}`).includes(word))
      );

    // Les valeurs inconnues vont en fin de liste quel que soit le sens du tri.
    const by = (value: (item: (typeof items)[number]) => number | null, direction: 1 | -1) =>
      (a: (typeof items)[number], b: (typeof items)[number]) => {
        const left = value(a);
        const right = value(b);
        if (left === null || right === null) {
          return left === right ? 0 : left === null ? 1 : -1;
        }
        return (left - right) * direction;
      };

    switch (this.sort()) {
      case 'recent':
        return [...items].sort(by(item => item.metrics.publishedAt?.getTime() ?? null, -1));
      case 'prix-asc':
        return [...items].sort(by(item => item.metrics.price, 1));
      case 'prix-desc':
        return [...items].sort(by(item => item.metrics.price, -1));
      case 'ca-desc':
        return [...items].sort(by(item => item.metrics.revenue, -1));
      case 'benefice-desc':
        return [...items].sort(by(item => item.metrics.netProfit, -1));
      case 'multiple-asc':
        return [...items].sort(by(item => item.metrics.multiple, 1));
      default:
        // Ordre du serveur : annonces en vedette, puis les plus récentes.
        return items;
    }
  });

  readonly regions = computed(() => [...new Set(this.pool().map(listing => listing.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')));
  // Filtres rangés sous « Plus de filtres » (le compteur du bouton).
  readonly moreFilterCount = computed(() =>
    [this.selectedType(), this.selectedRevenue(), this.minMargin(), this.verifiedOnly()].filter(Boolean).length
  );

  // À la une : annonces en vedette parmi les résultats ; 2 par page sur ordinateur, 1 sur mobile.
  private readonly wideQuery = window.matchMedia('(min-width: 1024px)');
  private readonly wide = signal(this.wideQuery.matches);
  private readonly onWideChange = (event: MediaQueryListEvent) => this.wide.set(event.matches);
  readonly featuredPage = signal(0);
  readonly featured = computed(() => this.filteredListings().filter(item => item.listing.featured));
  readonly others = computed(() => this.filteredListings().filter(item => !item.listing.featured && !item.listing.example));
  readonly examples = computed(() => this.filteredListings().map(item => item.listing).filter(listing => listing.example));
  private readonly perPage = computed(() => (this.wide() ? 2 : 1));
  readonly featuredPages = computed(() => Math.ceil(this.featured().length / this.perPage()));
  readonly featuredVisible = computed(() => {
    const page = Math.min(this.featuredPage(), Math.max(this.featuredPages() - 1, 0));
    return this.featured().slice(page * this.perPage(), (page + 1) * this.perPage());
  });

  constructor() {
    this.wideQuery.addEventListener('change', this.onWideChange);
    inject(DestroyRef).onDestroy(() => this.wideQuery.removeEventListener('change', this.onWideChange));
  }

  // Page suivante ou précédente, en boucle.
  moveFeatured(step: 1 | -1): void {
    const pages = this.featuredPages();
    if (pages > 1) {
      this.featuredPage.set((Math.min(this.featuredPage(), pages - 1) + step + pages) % pages);
    }
  }

  // « 350–420 k€ » quand les deux bornes ont la même unité, sinon « 800 k€–1,2 M€ ».
  // Année du chiffre d'affaires affichée sur les cartes.
  revenueLabel(listing: MaListingData): string {
    return listing.revenueYear ? `CA ${listing.revenueYear}` : 'CA annuel';
  }

  // Indicateur le plus parlant pour le type d'activité (bail, couverts, MRR…), s'il est renseigné.
  sectorFact(listing: MaListingData): MetricFact | null {
    const kind = listing.activityKind ?? guessActivityKind(listing.sector);
    return metricFacts(kind, listing.sectorMetrics ?? {})[0] ?? null;
  }

  priceRange(listing: MaListingData): string {
    const min = (listing.priceMin ?? '').trim();
    const max = (listing.priceMax ?? '').trim();
    if (!max || min === max) {
      return min || max;
    }
    const unit = /\s*(k€|M€|€)$/;
    const minUnit = min.match(unit)?.[1];
    const maxUnit = max.match(unit)?.[1];
    return minUnit && minUnit === maxUnit ? `${min.replace(unit, '')}–${max}` : `${min}–${max}`;
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.query.set(params.get('q') ?? '');
    this.selectedSector.set(SECTORS.includes(params.get('secteur') ?? '') ? params.get('secteur') ?? '' : '');
    this.selectedRevenue.set(this.revenueRanges.some(range => range.value === params.get('ca')) ? params.get('ca') ?? '' : '');

    void this.loadListings();
  }

  async continueToMaAccess(): Promise<void> {
    if (!this.auth.isAuthenticated()) {
      await this.router.navigate(['/inscription'], { queryParams: { profil: 'buyer', returnUrl: '/ma' } });
      return;
    }

    await this.router.navigate(['/tarifs'], { fragment: 'repreneurs' });
  }

  resetFilters(): void {
    this.selectedSector.set('');
    this.selectedType.set('');
    this.selectedRevenue.set('');
    this.selectedPrice.set('');
    this.region.set('');
    this.minMargin.set('');
    this.verifiedOnly.set(false);
    this.query.set('');
  }

  private inRange(value: number | null, range: string): boolean {
    if (!range) {
      return true;
    }

    if (value === null) {
      return false;
    }

    const [min, max] = range.split('-');
    return value >= Number(min || 0) && (!max || value < Number(max));
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private async loadListings(): Promise<void> {
    const listings = await this.maService.getListingCards();
    this.listings.set(listings);
    this.loaded.set(true);
  }
}
