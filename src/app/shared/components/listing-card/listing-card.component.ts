import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaListingData } from '../../../core/data/mock-platform.data';
import { formatEuros, listingMetrics } from '../../../core/ma/listing-metrics';
import { MetricFact, guessActivityKind, metricFacts } from '../../../core/ma/activity-kinds';
import { FavoriteButtonComponent } from '../favorite-button/favorite-button.component';
import { ListingCoverComponent } from '../listing-cover/listing-cover.component';
import { VerifiedBadgeComponent } from '../verified-badge/verified-badge.component';

// Carte d'une entreprise à vendre, identique partout (/ma, accueil), connecté ou non : photo du cédant ou photo d'illustration du secteur,
// région, titre, secteur, chiffre d'affaires, prix demandé et indicateur du type d'activité ; toute la carte mène à l'annonce.
// Annonce fictive (`example`) : badge « Exemple », pas de favori, et la carte mène à la fiche d'exemple.
@Component({
  selector: 'app-listing-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FavoriteButtonComponent, ListingCoverComponent, VerifiedBadgeComponent],
  host: { class: 'block h-full' },
  template: `
    <!-- V8 : photo en tête (celle du cédant, sinon « Photo illustrative » du secteur), puis région, titre et chiffres. -->
    <article class="group relative flex h-full flex-col overflow-hidden rounded-[1.125rem] bg-white ring-1 ring-border transition-shadow hover:shadow-lg" [attr.aria-labelledby]="'listing-' + listing().id">
      <div class="relative">
        <app-listing-cover class="aspect-[2/1] w-full" [listingId]="listing().id" [sector]="listing().sector" [photoUrl]="listing().coverPhotoUrl" />
        @if (listing().example) {
          <span class="absolute left-3 top-3 rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900 shadow-sm">Exemple</span>
        } @else if (listing().featured && showFeatured()) {
          <span class="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs font-semibold text-white">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>
            En vedette
          </span>
        }
      </div>
      @if (!listing().example) {
        <app-favorite-button class="absolute right-3 top-3 z-10" [listingId]="listing().id" [label]="listing().title || listing().sector" />
      }
      <div class="flex flex-1 flex-col px-5 pb-5 pt-4">
        <p class="flex items-center gap-1.5 text-sm text-muted-foreground">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>
          <span class="truncate">{{ listing().region }}</span>
        </p>
        <h3 [id]="'listing-' + listing().id" class="mt-1.5 text-lg font-bold leading-snug text-primary group-hover:text-accent">
          <a [routerLink]="[listing().example ? '/exemples/entreprise' : '/ma/annonce', listing().id]" class="after:absolute after:inset-0 after:rounded-[1.125rem] focus:outline-none focus-visible:underline">{{ listing().title || listing().sector }}</a>
          @if (listing().verified) { <app-verified-badge [size]="18" class="ml-1" label="Justificatifs contrôlés par Foundeel" /> }
        </h3>
        <p class="mb-3 mt-0.5 text-sm text-muted-foreground">{{ listing().sector }}</p>
        <div class="tabular mt-auto border-t border-border pt-3">
          <div class="mt-1 flex items-end justify-between gap-3">
            <div>
              <p class="text-xs text-muted-foreground">{{ revenueLabel() }}</p>
              <p class="font-bold text-primary">{{ revenue() }}</p>
            </div>
            <div class="text-right">
              <p class="text-xs text-muted-foreground">Prix demandé</p>
              <p class="font-bold text-accent">{{ priceRange() }}</p>
            </div>
          </div>
          @if (sectorFact(); as fact) {
            <p class="mt-2 text-sm text-muted-foreground">{{ fact.shortLabel }} : <span class="font-semibold text-primary">{{ fact.value }}</span></p>
          }
        </div>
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
