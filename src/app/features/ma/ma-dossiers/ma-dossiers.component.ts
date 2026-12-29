import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OFFER_PRICES } from '../../../core/config/offers';
import { DossierCredit, ListingAccessService, UnlockedListing } from '../../../core/services/listing-access.service';
import { SectorIconComponent } from '../../../shared/components/sector-icon/sector-icon.component';
import { MesEntreprisesTabsComponent } from '../../../shared/components/mes-entreprises-tabs/mes-entreprises-tabs.component';

// « Mes entreprises > Dossiers débloqués » : achats à l'unité (50 € par entreprise), distincts de l'offre FREE / PRO.
@Component({
  selector: 'app-ma-dossiers',
  standalone: true,
  imports: [RouterLink, MesEntreprisesTabsComponent, SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-6xl">
        <app-mes-entreprises-tabs current="dossiers" [hideAction]="loaded() && items().length === 0" />
        <p class="mt-5 text-muted-foreground">
          Les entreprises dont vous avez ouvert le dossier complet et le contact du cédant ({{ introPrice }} par entreprise)
        </p>

        @if (!loaded()) {
          <p class="py-16 text-center text-muted-foreground" role="status">Chargement…</p>
        } @else if (items().length === 0) {
          <div class="mt-6 rounded-[1.125rem] bg-white p-10 text-center border border-dashed border-input">
            <h2 class="text-2xl text-primary">Aucun dossier débloqué</h2>
            <p class="mx-auto mt-3 max-w-[48ch] text-base leading-relaxed text-muted-foreground">
              Depuis la fiche d'une entreprise, acceptez l'engagement de confidentialité puis débloquez son dossier : il s'affichera ici
            </p>
            <a routerLink="/ma" class="mt-6 inline-block rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Explorer les entreprises</a>
          </div>
        } @else {
          <ul class="mt-6 space-y-3">
            @for (item of items(); track item.listing_id) {
              <li>
                <a [routerLink]="['/ma/annonce', item.listing_id]" class="group flex items-center gap-4 rounded-[1.125rem] bg-white p-4 ring-1 ring-border transition-colors hover:ring-primary/40 sm:p-5" [attr.aria-label]="'Ouvrir le dossier : ' + item.title">
                  <app-sector-icon [sector]="item.sector" class="!h-11 !w-11 flex-shrink-0 !rounded-xl" />
                  <span class="min-w-0 flex-1">
                    <span class="flex flex-wrap items-center gap-2">
                      <span class="truncate text-base font-semibold text-primary group-hover:text-accent sm:text-lg">{{ item.title }}</span>
                      @if (item.status === 'sold') {
                        <span class="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Vendue</span>
                      } @else if (item.status !== 'active') {
                        <span class="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Plus en ligne</span>
                      }
                    </span>
                    <span class="mt-0.5 block text-sm text-muted-foreground">{{ item.sector }} · {{ item.region }}</span>
                    <span class="mt-1 flex items-center gap-1.5 text-sm text-emerald-700">
                      <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clip-rule="evenodd"/></svg>
                      Débloqué le {{ formatDate(item.unlocked_at) }}
                    </span>
                    @if (creditLabel(item.listing_id); as credit) {
                      <span class="mt-1 block text-sm" [class]="credit.css">{{ credit.text }}</span>
                    }
                  </span>
                  <span class="hidden flex-shrink-0 rounded-[10px] border border-input bg-white px-4 py-2.5 text-sm font-semibold text-primary transition-colors group-hover:bg-secondary sm:inline-block">Ouvrir le dossier</span>
                  <svg class="h-5 w-5 flex-shrink-0 text-muted-foreground sm:hidden" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M7.3 4.3a1 1 0 0 1 1.4 0l5 5a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4-1.4L11.6 10 7.3 5.7a1 1 0 0 1 0-1.4Z" clip-rule="evenodd"/></svg>
                </a>
              </li>
            }
          </ul>
          @if (hasArchived()) {
            <p class="mt-4 text-sm text-muted-foreground">Une annonce vendue ou retirée garde son dossier et sa conversation</p>
          }
          <p class="mt-4 text-sm text-muted-foreground">Le cédant ne répond pas à votre premier message sous 7 jours ? Après vérification par notre équipe, un crédit de 50 € peut vous être accordé pour le dossier d'une autre entreprise</p>
        }
      </div>
    </div>
  `,
})
export class MaDossiersComponent implements OnInit {
  private readonly access = inject(ListingAccessService);
  readonly introPrice = OFFER_PRICES.INTRO.label;
  readonly items = signal<UnlockedListing[]>([]);
  readonly loaded = signal(false);
  readonly hasArchived = computed(() => this.items().some(item => item.status !== 'active'));

  private readonly credits = signal<DossierCredit[]>([]);

  async ngOnInit(): Promise<void> {
    const [items, credits] = await Promise.all([this.access.listMyUnlocked(), this.access.listDossierCredits()]);
    this.items.set(items);
    this.credits.set(credits);
    this.loaded.set(true);
  }

  // Crédit après 7 jours sans réponse du cédant : vérification, accordé (utilisé ou non), refusé.
  creditLabel(listingId: string): { text: string; css: string } | null {
    const credit = this.credits().find(entry => entry.listing_id === listingId);
    if (credit?.paid_with_credit) {
      return { text: 'Débloqué avec un crédit', css: 'text-muted-foreground' };
    }
    switch (credit?.credit_status) {
      case 'review':
        return { text: 'Sans réponse du cédant : crédit de 50 € en cours de vérification', css: 'text-amber-800' };
      case 'granted':
        return { text: credit.credit_redeemed ? 'Crédit de 50 € accordé et utilisé' : 'Crédit de 50 € accordé, à utiliser', css: 'text-emerald-700' };
      case 'denied':
        return { text: 'Crédit non accordé', css: 'text-muted-foreground' };
      default:
        return null;
    }
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
}
