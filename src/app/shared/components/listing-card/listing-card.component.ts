import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaListingData } from '../../../core/data/mock-platform.data';
import { formatEuros, listingMetrics } from '../../../core/ma/listing-metrics';
import { MetricFact, guessActivityKind, metricFacts } from '../../../core/ma/activity-kinds';
import { FavoriteButtonComponent } from '../favorite-button/favorite-button.component';
import { SectorIconComponent } from '../sector-icon/sector-icon.component';
import { VerifiedBadgeComponent } from '../verified-badge/verified-badge.component';

// Carte d'une entreprise à vendre, identique partout (/ma, accueil), connecté ou non : pictogramme du secteur, titre,
// secteur · région, chiffre d'affaires, prix demandé et indicateur du type d'activité ; toute la carte mène à l'annonce.
@Component({
  selector: 'app-listing-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FavoriteButtonComponent, SectorIconComponent, VerifiedBadgeComponent],
  host: { class: 'block h-full' },
  template: `
    <article class="group relative flex h-full flex-col rounded-2xl bg-white p-5 shadow-lg ring-1 ring-border transition-shadow hover:shadow-xl" [attr.aria-labelledby]="'listing-' + listing().id">
      <div class="mb-4 flex items-start gap-3 pr-10">
        <app-sector-icon class="!h-11 !w-11 !rounded-xl" [sector]="listing().sector" />
        <div class="min-w-0">
          @if (listing().featured && showFeatured()) {
            <span class="mb-1 inline-flex rounded-full border border-amber-500/40 bg-white px-2 py-0.5 text-sm font-medium text-amber-700">En vedette</span>
          }
          <h3 [id]="'listing-' + listing().id" class="text-lg font-bold leading-snug text-primary group-hover:text-accent">
            <a [routerLink]="['/ma/annonce', listing().id]" class="after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:underline">{{ listing().title || listing().sector }}</a>
            @if (listing().verified) { <app-verified-badge [size]="18" class="ml-1" label="Justificatifs contrôlés par GoFounders" /> }
          </h3>
          <p class="mt-1 text-sm text-muted-foreground">{{ listing().sector }} · {{ listing().region }}</p>
        </div>
      </div>
      <app-favorite-button class="absolute right-3 top-3 z-10" [listingId]="listing().id" [label]="listing().title || listing().sector" />
      <div class="mt-auto flex items-end justify-between gap-3 border-t border-border pt-3">
        <div class="tabular space-y-0.5 text-sm text-muted-foreground">
          <p>{{ revenueLabel() }} : <span class="font-bold text-primary">{{ revenue() }}</span></p>
          <p>Prix demandé : <span class="font-bold text-amber-600">{{ priceRange() }}</span></p>
          @if (sectorFact(); as fact) {
            <p>{{ fact.shortLabel }} : <span class="font-semibold text-primary">{{ fact.value }}</span></p>
          }
        </div>
        <svg class="mb-0.5 flex-shrink-0 text-accent transition-transform group-hover:translate-x-1" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
      </div>
    </article>
  `,
})
export class ListingCardComponent {
  readonly listing = input.required<MaListingData>();
  // Badge « En vedette » (inutile dans le carrousel « À la une », qui les regroupe déjà).
  readonly showFeatured = input(false);

  readonly revenueLabel = computed(() => (this.listing().revenueYear ? `CA ${this.listing().revenueYear}` : 'CA annuel'));
  readonly revenue = computed(() => formatEuros(listingMetrics(this.listing()).revenue));
  // Indicateur le plus parlant pour le type d'activité (bail, couverts, MRR…), s'il est renseigné.
  readonly sectorFact = computed<MetricFact | null>(() => {
    const listing = this.listing();
    return metricFacts(listing.activityKind ?? guessActivityKind(listing.sector), listing.sectorMetrics ?? {})[0] ?? null;
  });
  // « 350–420 k€ » quand les deux bornes ont la même unité, sinon « 800 k€–1,2 M€ ».
  readonly priceRange = computed(() => {
    const min = (this.listing().priceMin ?? '').trim();
    const max = (this.listing().priceMax ?? '').trim();
    if (!max || min === max) {
      return min || max;
    }
    const unit = /\s*(k€|M€|€)$/;
    const minUnit = min.match(unit)?.[1];
    const maxUnit = max.match(unit)?.[1];
    return minUnit && minUnit === maxUnit ? `${min.replace(unit, '')}–${max}` : `${min}–${max}`;
  });
}
