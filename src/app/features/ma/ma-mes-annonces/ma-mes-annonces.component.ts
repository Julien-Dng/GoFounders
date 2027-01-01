import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ListingCoverComponent } from '../../../shared/components/listing-cover/listing-cover.component';
import { RouterLink } from '@angular/router';
import { ListingProduct, OFFER_PRICES } from '../../../core/config/offers';
import { MaListing } from '../../../core/models/ma-listing.model';
import { canPublishMa, isActiveUntil } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { MaService, VerificationRequest } from '../../../core/services/ma.service';
import { PaymentService } from '../../../core/services/payment.service';
import { ListingAccessService, ReceivedAccessRequest, ReceivedInquiry } from '../../../core/services/listing-access.service';
import { availabilityDueAt, remainingLabel } from '../../../core/ma/confidentiality';
import { SellerListingState, sellerListingState } from '../../../core/ma/listing-state';
import { FEATURES } from '../../../core/config/features';
import { MesEntreprisesTabsComponent } from '../../../shared/components/mes-entreprises-tabs/mes-entreprises-tabs.component';
import { VerifiedBadgeComponent } from '../../../shared/components/verified-badge/verified-badge.component';

// Annonces du vendeur (ou du cabinet avec un compte pro) : relecture, demandes d'accès, modification ;
// mise en avant et dossier vérifié quand ces offres sont actives (core/config/features.ts).
@Component({
  selector: 'app-ma-mes-annonces',
  standalone: true,
  imports: [RouterLink, VerifiedBadgeComponent, MesEntreprisesTabsComponent, ListingCoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-6xl">
        <app-mes-entreprises-tabs current="annonces" />
        <div class="mb-8 mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-muted-foreground">Suivez la relecture de vos annonces et les repreneurs qui ont ouvert votre dossier</p>
          <div class="flex flex-wrap gap-2">
            <a routerLink="/ma/statistiques" class="rounded-[10px] border border-input bg-white px-4 py-2 text-center text-sm font-semibold text-primary transition-colors hover:bg-secondary">Mes statistiques</a>
          </div>
        </div>

        @if (message()) {
          <div class="mb-6 rounded-[14px] border px-5 py-4 text-sm" [class]="messageIsError() ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'" role="status">{{ message() }}</div>
        }

        @if (!canPublish()) {
          <div class="rounded-[1.125rem] border border-amber-200 bg-amber-50 p-6 text-amber-950">
            <h2 class="mb-1 text-lg font-semibold">{{ proAccountOffered ? 'Compte pro requis' : 'Bientôt pour les cabinets' }}</h2>
            <p class="text-sm">{{ proAccountOffered ? 'Pour publier des annonces pour vos clients, activez un compte pro.' : 'La publication d’annonces pour le compte de vos clients sera bientôt proposée aux cabinets.' }}</p>
            <a [routerLink]="proAccountOffered ? '/tarifs' : '/contact'" [fragment]="proAccountOffered ? 'pros' : undefined" class="mt-3 inline-block text-sm font-semibold text-amber-700 hover:underline">{{ proAccountOffered ? 'Voir les offres professionnelles' : 'Nous contacter' }}</a>
          </div>
        } @else if (isLoading()) {
          <p class="text-muted-foreground">Chargement…</p>
        } @else if (listings().length === 0) {
          <div class="rounded-[1.125rem] bg-white border border-dashed border-input p-10 text-center">
            <p class="text-muted-foreground">Vous n'avez pas encore d'annonce</p>
            <a routerLink="/ma/deposer" class="mt-4 inline-block rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-[#173bc3]">Déposer une annonce</a>
          </div>
        } @else {
          <ul class="space-y-6">
            @for (listing of listings(); track listing.id) {
              <li [id]="'annonce-' + listing.id" class="scroll-mt-24 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6">
                <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div class="flex min-w-0 gap-4">
                  <app-listing-cover [compact]="true" class="!hidden aspect-[4/3] w-24 flex-shrink-0 rounded-xl sm:!block" [listingId]="listing.id" [sector]="listing.sector" [photoUrl]="listing.coverPhotoUrl" />
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <h2 class="text-lg font-semibold text-primary">{{ listing.title }}</h2>
                      <span class="rounded-full px-2.5 py-0.5 text-sm font-semibold" [class]="state(listing).css">{{ state(listing).label }}</span>
                      @if (features.sellerPaidOffers && isFeatured(listing)) {
                        <span class="rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-800">En vedette jusqu'au {{ formatDate(listing.featuredUntil!) }}</span>
                      }
                      @if (listing.verified) {
                        <span class="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-sm font-semibold text-sky-700"><app-verified-badge [size]="16" />Dossier vérifié</span>
                      }
                      @if (listing.confidentialityMode === 'reinforced') {
                        <span class="rounded-full bg-[#EAF0FF] px-2.5 py-0.5 text-sm font-semibold text-accent">Dossier renforcé</span>
                      }
                    </div>
                    @if (state(listing).note) {
                      <p class="mt-2 rounded-lg px-3 py-2 text-sm" [class]="state(listing).key === 'refused' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'">Motif : {{ state(listing).note }}</p>
                    }
                    <!-- Prochaine étape selon le statut (core/ma/listing-state.ts). -->
                    <p class="mt-2 text-sm text-muted-foreground">{{ state(listing).explanation }}</p>
                    @if (state(listing).action; as action) {
                      @if (action.label === 'Confirmer et réactiver' || action.label === 'Confirmer la disponibilité') {
                        <button type="button" (click)="confirmAvailability(listing)" [disabled]="busy()" class="mt-3 inline-block rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:opacity-60">{{ action.label }}</button>
                      } @else if (action.fragment !== 'annonce-' + listing.id) {
                        <a [routerLink]="action.link" [queryParams]="action.queryParams" [fragment]="action.fragment" class="mt-3 inline-block rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">{{ action.label }}</a>
                      }
                    }
                    @if (state(listing).key === 'published' && listing.availabilityConfirmedAt) {
                      <p class="mt-2 text-sm text-muted-foreground">
                        Disponibilité confirmée le {{ formatDate(listing.availabilityConfirmedAt) }}, à reconfirmer avant le {{ formatDate(availabilityDue(listing)) }}
                        @if (state(listing).action?.label !== 'Confirmer la disponibilité') {
                          · <button type="button" (click)="confirmAvailability(listing)" [disabled]="busy()" class="font-semibold text-accent hover:underline">Confirmer maintenant</button>
                        }
                      </p>
                    }
                  </div>
                  </div>
                  <div class="flex flex-shrink-0 flex-wrap gap-x-4 gap-y-2">
                    @if (listing.status !== 'draft') {
                      <a [routerLink]="['/ma/annonce', listing.id]" class="text-sm font-semibold text-accent hover:underline">Voir</a>
                    }
                    @if (listing.status === 'active' || listing.status === 'withdrawn') {
                      <a routerLink="/ma/deposer" [queryParams]="{ modifier: listing.id }" class="text-sm font-semibold text-accent hover:underline">Modifier</a>
                    }
                    @if (listing.status === 'active' || listing.status === 'withdrawn' || listing.status === 'sold') {
                      <a [routerLink]="['/ma/vendue', listing.id]" class="text-sm font-semibold text-accent hover:underline">{{ listing.status === 'sold' ? 'Mon témoignage' : "J'ai vendu" }}</a>
                    }
                    @if (listing.status === 'active') {
                      <button type="button" (click)="withdraw(listing)" [disabled]="busy()" class="text-sm font-semibold text-muted-foreground hover:text-destructive">Retirer l'annonce</button>
                    }
                    @if (listing.status === 'withdrawn' && !listing.availabilitySuspendedAt) {
                      <button type="button" (click)="republish(listing)" [disabled]="busy()" class="text-sm font-semibold text-accent hover:underline">Remettre en ligne</button>
                    }
                    @if (listing.status === 'draft') {
                      <button type="button" (click)="deleteDraft(listing)" [disabled]="busy()" class="text-sm font-semibold text-muted-foreground hover:text-destructive">Supprimer le brouillon</button>
                    }
                  </div>
                </div>

                @if (inquiriesFor(listing.id).length > 0) {
                  <section class="mt-5 border-t border-border pt-5" [attr.aria-label]="'Demandes d’accès à examiner pour ' + listing.title">
                    <h3 class="font-semibold text-primary">Demandes d'accès à examiner
                      <span class="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-sm font-semibold text-amber-800">{{ inquiriesFor(listing.id).length }}</span>
                    </h3>
                    <p class="mt-1 text-sm text-muted-foreground">Dossier renforcé : le repreneur ne peut payer qu'après votre accord. Accepter ne lui donne ni vos coordonnées ni le dossier tant qu'il n'a pas payé</p>
                    <ul class="mt-3 space-y-3">
                      @for (inquiry of inquiriesFor(listing.id); track inquiry.id) {
                        <li class="rounded-[14px] border border-border p-4">
                          <div class="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                            <div class="min-w-0">
                              <p class="font-semibold text-primary">{{ inquiry.buyer_name }}</p>
                              <p class="text-sm text-muted-foreground">{{ inquiryDetails(inquiry) }}</p>
                            </div>
                            <p class="flex-shrink-0 text-sm font-semibold" [class]="inquiry.reminded_at ? 'text-amber-800' : 'text-muted-foreground'">
                              {{ inquiry.reminded_at ? 'Relance · ' : '' }}Répondre sous {{ remaining(inquiry.deadline_at) }}
                            </p>
                          </div>
                          <p class="mt-3 text-sm font-semibold text-primary">Son projet</p>
                          <p class="mt-1 whitespace-pre-line text-sm text-foreground/85">{{ inquiry.project }}</p>
                          @if (inquiry.buyer_bio) {
                            <p class="mt-3 text-sm font-semibold text-primary">Sa présentation</p>
                            <p class="mt-1 whitespace-pre-line text-sm text-foreground/85">{{ inquiry.buyer_bio }}</p>
                          }
                          <div class="mt-4 flex flex-wrap gap-2">
                            <button type="button" (click)="decideInquiry(inquiry.id, true)" [disabled]="busy()" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:opacity-60">Accepter</button>
                            <button type="button" (click)="decideInquiry(inquiry.id, false)" [disabled]="busy()" class="rounded-[10px] border border-input bg-white px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-secondary disabled:opacity-60">Refuser</button>
                          </div>
                        </li>
                      }
                    </ul>
                  </section>
                }

                <!-- Repreneurs : seulement pour une annonce déjà publiée (ou débloquée), jamais pour un brouillon, une relecture ou un refus. -->
                @if (requestsFor(listing.id).length > 0 || state(listing).key === 'published' || state(listing).key === 'withdrawn' || state(listing).key === 'sold') {
                <section class="mt-5 border-t border-border pt-5" [attr.aria-label]="'Repreneurs qui ont débloqué le dossier ' + listing.title">
                  <h3 class="font-semibold text-primary">Repreneurs qui ont débloqué le dossier
                    @if (requestsFor(listing.id).length > 0) {
                      <span class="ml-1 rounded-full bg-[#EAF0FF] px-2 py-0.5 text-sm font-semibold text-accent">{{ requestsFor(listing.id).length }}</span>
                    }
                  </h3>
                  @if (requestsFor(listing.id).length === 0) {
                    <p class="mt-1 text-sm text-muted-foreground">Personne pour le moment. Vous êtes prévenu à chaque ouverture, après l'engagement de confidentialité du repreneur. Répondez à son premier message sous 7 jours</p>
                  } @else {
                    <ul class="mt-3 space-y-3">
                      @for (request of requestsFor(listing.id); track request.id) {
                        <li class="rounded-[14px] border border-border p-4">
                          <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div class="min-w-0">
                              <p class="font-semibold text-primary">
                                {{ request.buyer_name || 'Repreneur' }}
                                @if (request.buyer_verified) {
                                  <span class="ml-1 text-sm font-semibold text-emerald-700">Profil vérifié</span>
                                }
                              </p>
                              <p class="text-sm text-muted-foreground">
                                {{ buyerDetails(request) }}
                              </p>
                            </div>
                            <span class="flex-shrink-0 text-sm font-semibold text-emerald-700">Dossier ouvert</span>
                          </div>
                          @if (request.message) {
                            <p class="mt-2 whitespace-pre-line text-sm text-foreground/85">« {{ request.message }} »</p>
                          }
                          <p class="mt-2 text-sm text-muted-foreground">Engagement de confidentialité accepté le {{ formatDate(request.nda_accepted_at) }}</p>
                        </li>
                      }
                    </ul>
                  }
                </section>
                }

                @if (features.sellerPaidOffers && state(listing).key === 'published') {
                <div class="mt-5 grid gap-4 border-t border-border pt-5 md:grid-cols-2 md:items-start">
                  <div class="rounded-[14px] border border-border p-4 sm:p-5">
                    <h3 class="font-semibold text-primary">Mise en avant</h3>
                    <p class="mt-1 text-sm text-muted-foreground">Votre annonce en tête de liste avec le badge « En vedette ». Prix TTC</p>
                    <div class="mt-3 flex flex-wrap gap-2">
                      <button type="button" (click)="buy('FEATURE_7D', listing)" [disabled]="busy()" class="rounded-[10px] border border-input bg-white px-3.5 py-2 text-sm font-semibold text-primary transition-colors hover:bg-secondary disabled:opacity-50">7 jours · {{ prices.FEATURE_7D.amount }} €</button>
                      <button type="button" (click)="buy('FEATURE_30D', listing)" [disabled]="busy()" class="rounded-[10px] border border-input bg-white px-3.5 py-2 text-sm font-semibold text-primary transition-colors hover:bg-secondary disabled:opacity-50">30 jours · {{ prices.FEATURE_30D.amount }} €</button>
                    </div>
                  </div>

                  <div class="rounded-[14px] border border-border p-4 sm:p-5">
                    <h3 class="font-semibold text-primary">Vérifier le dossier</h3>
                    @if (listing.verified) {
                      <p class="mt-1 text-sm text-emerald-700">Votre annonce affiche le badge « Dossier vérifié »</p>
                    } @else if (pendingRequest(listing.id)) {
                      <p class="mt-1 text-sm text-foreground/80">Demande envoyée le {{ formatDate(pendingRequest(listing.id)!.created_at) }}, en cours d'examen par l'équipe</p>
                    } @else {
                      @if (lastRejected(listing.id); as rejected) {
                        <p class="mt-1 text-sm text-destructive">Précédente demande non validée{{ rejected.admin_note ? ' : ' + rejected.admin_note : '' }}</p>
                      }
                      @if (canRetryFree(listing.id)) {
                        <p class="mt-1 text-sm font-semibold text-emerald-700">Nouvelle demande gratuite : corrigez vos justificatifs et renvoyez-les</p>
                      }
                      <p class="mt-1 text-sm text-muted-foreground">
                        Indiquez où trouver vos justificatifs : captures de votre tableau de bord Stripe ou Shopify sur 12 mois, derniers bilans
                        (par exemple un lien de partage Drive). Un membre de l'équipe les contrôle sous 3 jours ouvrés. Paiement unique de {{ prices.VERIFICATION.amount }} € TTC
                      </p>
                      <label class="sr-only" [attr.for]="'evidence-' + listing.id">Justificatifs</label>
                      <textarea [id]="'evidence-' + listing.id" rows="3" maxlength="3000" [value]="evidence()[listing.id] ?? ''" (input)="setEvidence(listing.id, $any($event.target).value)" class="mt-3 w-full resize-y rounded-[10px] border border-input bg-white px-3 py-2 text-sm outline-none focus:border-accent" placeholder="Lien vers vos justificatifs et précisions utiles"></textarea>
                      <button type="button" (click)="requestVerification(listing)" [disabled]="busy() || (evidence()[listing.id] ?? '').trim().length < 20" class="mt-2 rounded-[10px] bg-accent px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50">{{ canRetryFree(listing.id) ? 'Renvoyer gratuitement' : 'Demander la vérification' }}</button>
                    }
                  </div>
                </div>
                }
              </li>
            }
          </ul>
        }
      </div>
    </div>
  `,
})
export class MaMesAnnoncesComponent implements OnInit {
  // Compte pro des cabinets proposé ou non (features.ts) : sinon, message « bientôt ».
  readonly proAccountOffered = FEATURES.proAccount;
  private readonly auth = inject(AuthService);
  private readonly maService = inject(MaService);
  private readonly payment = inject(PaymentService);
  private readonly access = inject(ListingAccessService);

  readonly prices = OFFER_PRICES;
  readonly features = FEATURES;
  readonly accessRequests = signal<ReceivedAccessRequest[]>([]);
  readonly inquiries = signal<ReceivedInquiry[]>([]);
  readonly listings = signal<MaListing[]>([]);
  readonly requests = signal<VerificationRequest[]>([]);
  readonly evidence = signal<Record<string, string | undefined>>({});
  readonly isLoading = signal(true);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly messageIsError = signal(false);
  readonly canPublish = computed(() => canPublishMa(this.auth.currentUser()));

  ngOnInit(): void {
    void this.load();
  }

  // Statut, explication et prochaine étape (brouillon, à corriger, en relecture, en ligne, refusée, retirée, vendue).
  state(listing: MaListing): SellerListingState {
    return sellerListingState(listing, this.requestsFor(listing.id).length, this.inquiriesFor(listing.id).length);
  }

  inquiriesFor(listingId: string): ReceivedInquiry[] {
    return this.inquiries().filter(inquiry => inquiry.listing_id === listingId);
  }

  inquiryDetails(inquiry: ReceivedInquiry): string {
    return [inquiry.buyer_location, `Budget ${inquiry.budget}`].filter(Boolean).join(' · ');
  }

  remaining(deadline: string): string {
    return remainingLabel(deadline);
  }

  availabilityDue(listing: MaListing): string {
    return availabilityDueAt(listing.availabilityConfirmedAt)?.toISOString() ?? '';
  }

  async confirmAvailability(listing: MaListing): Promise<void> {
    await this.run(() => this.maService.confirmAvailability(listing.id));
  }

  async decideInquiry(inquiryId: string, approve: boolean): Promise<void> {
    if (!approve && !confirm('Refuser cette demande ? Le repreneur en est informé et ne pourra pas renouveler sa demande pour cette version de l’annonce.')) {
      return;
    }
    await this.run(() => this.access.decideInquiry(inquiryId, approve));
  }

  async withdraw(listing: MaListing): Promise<void> {
    const kept = this.requestsFor(listing.id).length > 0 ? ' Les repreneurs qui ont débloqué le dossier le gardent.' : '';
    if (!confirm(`Retirer l’annonce « ${listing.title} » ? Elle ne sera plus visible des repreneurs et vous pourrez la remettre en ligne.${kept}`)) {
      return;
    }
    await this.run(() => this.maService.setListingWithdrawn(listing.id, true));
  }

  async republish(listing: MaListing): Promise<void> {
    await this.run(() => this.maService.setListingWithdrawn(listing.id, false));
  }

  async deleteDraft(listing: MaListing): Promise<void> {
    if (!confirm(`Supprimer le brouillon « ${listing.title} » ? Cette action est définitive.`)) {
      return;
    }
    await this.run(() => this.maService.deleteListing(listing.id));
  }

  // Seuls les repreneurs qui ont payé l'ouverture du dossier (engagement accepté) sont montrés au cédant.
  requestsFor(listingId: string): ReceivedAccessRequest[] {
    return this.accessRequests().filter(request => request.listing_id === listingId && request.unlocked);
  }

  pendingCount(listingId: string): number {
    return this.requestsFor(listingId).filter(request => request.status === 'pending').length;
  }

  buyerDetails(request: ReceivedAccessRequest): string {
    return [request.buyer_title, request.buyer_location, request.buyer_budget ? `Budget ${request.buyer_budget}` : null, request.buyer_sector ? `Cherche : ${request.buyer_sector}` : null]
      .filter(Boolean)
      .join(' · ') || 'Profil repreneur';
  }

  async decide(requestId: string, approve: boolean): Promise<void> {
    await this.run(() => this.access.decide(requestId, approve));
  }

  isFeatured(listing: MaListing): boolean {
    return isActiveUntil(listing.featuredUntil);
  }

  pendingRequest(listingId: string): VerificationRequest | undefined {
    return this.requests().find(request => request.listing_id === listingId && request.status === 'pending');
  }

  // Dernière demande de l'annonce, si elle a été refusée (les demandes arrivent des plus récentes aux plus anciennes).
  lastRejected(listingId: string): VerificationRequest | undefined {
    const latest = this.requests().find(request => request.listing_id === listingId);
    return latest?.status === 'rejected' ? latest : undefined;
  }

  // Après le refus d'une demande payée : un nouvel essai gratuit (2026-12-15c-verification-nouvel-essai.sql).
  canRetryFree(listingId: string): boolean {
    const rejected = this.lastRejected(listingId);
    return !!rejected && rejected.free_retry === false;
  }

  setEvidence(listingId: string, value: string): void {
    this.evidence.update(current => ({ ...current, [listingId]: value }));
  }

  async buy(product: ListingProduct, listing: MaListing): Promise<void> {
    await this.run(() => this.payment.purchaseForListing(product, listing.id));
  }

  async requestVerification(listing: MaListing): Promise<void> {
    const evidence = this.evidence()[listing.id]?.trim() ?? '';
    if (this.canRetryFree(listing.id)) {
      await this.run(() => this.maService.resubmitVerification(listing.id, evidence));
      return;
    }
    await this.run(() => this.payment.purchaseForListing('VERIFICATION', listing.id, evidence));
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  private async run(action: () => Promise<{ success: boolean; message: string }>): Promise<void> {
    this.busy.set(true);

    try {
      const result = await action();
      this.messageIsError.set(!result.success);
      this.message.set(result.message);

      if (result.success) {
        await this.load();
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    const [listings, requests, accessRequests, inquiries] = await Promise.all([
      this.maService.getMyListings(),
      FEATURES.sellerPaidOffers ? this.maService.getMyVerificationRequests() : Promise.resolve([]),
      this.access.listReceived(),
      this.access.listReceivedInquiries(),
    ]);
    this.listings.set(listings);
    this.requests.set(requests);
    this.accessRequests.set(accessRequests);
    this.inquiries.set(inquiries);
    this.isLoading.set(false);
  }
}
