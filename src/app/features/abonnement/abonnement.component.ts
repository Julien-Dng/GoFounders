import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FEATURES } from '../../core/config/features';
import { AuthService } from '../../core/services/auth.service';
import { Plan, hasUsage, isActiveUntil, usesTeamMarketplace } from '../../core/models/user.model';
import { PaymentService } from '../../core/services/payment.service';
import { AccountProduct, FREE_CONTACTS_PER_MONTH, OFFER_PRICES, PRICES_TAX_NOTE, PRO_TRIAL_LABEL } from '../../core/config/offers';
import { ListingAccessService } from '../../core/services/listing-access.service';
import { SupabaseService } from '../../core/services/supabase.service';

interface PaymentRow {
  id: string;
  product: string;
  amount_cents: number | null;
  created_at: string;
  listing_id: string | null;
  listing_title: string | null;
}

@Component({
  selector: 'app-abonnement',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-14 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-6xl">
        <div class="mb-6 sm:mb-8">
          <h1 class="mb-2 text-2xl font-semibold text-primary sm:text-4xl">Offre et facturation</h1>
          <p class="text-muted-foreground">Choisissez l’offre adaptée à vos besoins et gérez vos achats et factures. {{ taxNote }}</p>
        </div>

        @if (statusMessage()) {
          <div class="mb-6 max-w-4xl rounded-[14px] border border-accent/20 bg-[#EAF0FF] px-5 py-4 text-sm font-semibold text-accent" role="status">
            {{ statusMessage() }}
          </div>
        }

        <div class="max-w-4xl space-y-6">
          @if (isPro()) {
            <!-- Compte pro : seules ses offres comptent (fiche d'annuaire, compte pro si le module est ouvert). -->
            <section aria-labelledby="abo-pros">
              <h2 id="abo-pros" class="text-xl text-primary">Vos offres professionnelles</h2>
              <div class="mt-3 grid gap-3 md:grid-cols-2 md:gap-6">
                @for (offer of proOffers; track offer.product) {
                  <section class="flex flex-col rounded-[1.125rem] bg-white p-5 sm:p-6" [class]="isOwned(offer.product) ? 'ring-2 ring-accent' : 'ring-1 ring-border'" [attr.aria-labelledby]="'abo-' + offer.product">
                    <div class="flex items-start justify-between gap-3">
                      <div>
                        <h3 [id]="'abo-' + offer.product" class="text-lg font-semibold text-primary">{{ offer.title }}</h3>
                        <p class="tabular font-semibold text-primary">{{ offer.price }}</p>
                      </div>
                      @if (isOwned(offer.product)) {
                        <span class="flex-shrink-0 rounded-full bg-[#EAF0FF] px-3 py-1 text-sm font-semibold text-accent">Active</span>
                      }
                    </div>
                    <ul class="mt-3 space-y-2 text-base text-foreground/85">
                      @for (line of offer.features; track line) {
                        <li class="flex gap-2"><svg class="mt-1 flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>{{ line }}</li>
                      }
                    </ul>
                    <div class="mt-auto pt-5">
                      @if (isOwned(offer.product)) {
                        <p class="text-sm text-muted-foreground">Active jusqu’au {{ ownedUntil(offer.product) }}</p>
                      } @else {
                        <button type="button" (click)="buyPro(offer.product)" [disabled]="busyProduct() !== null" class="w-full rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-60 text-sm">
                          {{ busyProduct() === offer.product ? 'Ouverture du paiement…' : 'Essayer gratuitement 1 mois' }}
                        </button>
                      }
                    </div>
                  </section>
                }
              </div>
              <a routerLink="/profil/modifier" class="mt-3 inline-block text-sm font-semibold text-accent hover:underline">Compléter ma fiche d’annuaire <span aria-hidden="true">→</span></a>
            </section>
          } @else if (features.associates && !showTeamPlans()) {
            <section class="flex flex-col gap-3 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:flex-row sm:items-center sm:justify-between sm:p-6" aria-labelledby="abo-free-only">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h2 id="abo-free-only" class="text-xl font-bold text-primary">Offre gratuite</h2>
                  <span class="rounded-full bg-[#EAF0FF] px-3 py-1 text-sm font-semibold text-accent">Votre offre actuelle</span>
                </div>
                <p class="mt-1 text-sm text-muted-foreground">Reprendre ou céder une entreprise ne demande aucun abonnement : vous payez seulement ce que vous choisissez</p>
              </div>
              <a routerLink="/tarifs" fragment="associes" class="flex-shrink-0 text-sm font-semibold text-accent hover:underline">Offres pour trouver un associé <span aria-hidden="true">→</span></a>
            </section>
          } @else if (features.associates) {
            <div class="space-y-3">
              <div class="grid gap-3 md:grid-cols-2 md:gap-6">
                <section class="rounded-[1.125rem] bg-white p-5 sm:p-6" [class]="currentPlan() === 'FREE' ? 'ring-2 ring-accent' : 'ring-1 ring-border'" aria-labelledby="abo-free">
                  <div class="flex items-start justify-between gap-3">
                    <div>
                      <h2 id="abo-free" class="text-xl font-bold text-primary">FREE</h2>
                      <p class="font-semibold text-primary">Gratuit</p>
                    </div>
                    @if (currentPlan() === 'FREE') {
                      <span class="flex-shrink-0 rounded-full bg-[#EAF0FF] px-3 py-1 text-sm font-semibold text-accent">Votre offre actuelle</span>
                    }
                  </div>
                  <ul class="mt-3 space-y-2 text-base text-foreground/85">
                    <li class="flex gap-2"><svg class="mt-1 flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>{{ freeContacts }} nouveaux contacts par mois<span class="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pour les porteurs de projet</span></span></li>
                    <li class="flex gap-2"><svg class="mt-1 flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Réponses illimitées</li>
                  </ul>
                </section>

                <section class="rounded-[1.125rem] bg-white p-5 sm:p-6" [class]="currentPlan() === 'FREE' ? 'ring-1 ring-border' : 'ring-2 ring-accent'" aria-labelledby="abo-pro">
                  <div class="flex items-start justify-between gap-3">
                    <div>
                      <h2 id="abo-pro" class="text-xl font-bold text-primary">PRO</h2>
                      <p class="tabular font-semibold text-primary">{{ proPrice }}</p>
                    </div>
                    @if (currentPlan() === 'FREE') {
                      <button type="button" (click)="activatePlan('PRO')" class="flex-shrink-0 rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">
                        {{ isSimulation ? 'Activer PRO (simulé)' : 'Passer en PRO' }}
                      </button>
                    } @else {
                      <span class="flex-shrink-0 rounded-full bg-[#EAF0FF] px-3 py-1 text-sm font-semibold text-accent">{{ currentPlan() === 'PRO' ? 'Votre offre actuelle' : 'Incluse' }}</span>
                    }
                  </div>
                  <ul class="mt-3 space-y-2 text-base text-foreground/85">
                    <li class="flex gap-2"><svg class="mt-1 flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Contacts illimités</li>
                    <li class="flex gap-2"><svg class="mt-1 flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Recherche avancée et raisons de chaque score</li>
                    <li class="flex gap-2"><svg class="mt-1 flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Projet mis en avant dans les résultats</li>
                  </ul>
                  <p class="mt-3 text-sm text-muted-foreground">Sans engagement</p>
                </section>
              </div>
              @if (joinsProjects()) {
              <p class="flex gap-2 rounded-[14px] bg-white px-4 py-3 text-sm text-primary ring-1 ring-border"><svg class="mt-0.5 flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>Pour rejoindre un projet : échanges gratuits</p>
              }
            </div>
          }

          @if (!isPro()) {
          <section aria-labelledby="abo-unite">
            <h2 id="abo-unite" class="text-xl text-primary">Reprise et cession</h2>
            <div class="mt-3 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6">
              <div class="flex items-start justify-between gap-3">
                <p class="font-semibold text-primary">Dossier entreprise</p>
                <p class="tabular flex-shrink-0 font-bold text-accent">{{ introPrice }} / dossier</p>
              </div>
              <p class="mt-1 text-sm text-muted-foreground">Dossier complet et contact du cédant d'une entreprise, sans abonnement</p>
              @if (hasMaAccess()) {
                <p class="mt-1 text-sm text-muted-foreground">Ancien accès repreneur actif jusqu’au {{ maAccessEnd() }}</p>
              }
              @if (showTeamPlans()) {
                <p class="mt-2 flex gap-2 text-sm text-muted-foreground"><svg class="mt-0.5 flex-shrink-0 text-muted-foreground" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>PRO n'inclut pas les dossiers</p>
              }
              @if (showSellerOffers()) {
                <div class="mt-4 border-t border-border pt-4">
                  <div class="flex items-start justify-between gap-3">
                    <p class="font-semibold text-primary">Offres pour vos annonces</p>
                    <span class="flex-shrink-0 text-sm text-muted-foreground">Publication gratuite</span>
                  </div>
                  <ul class="mt-2 space-y-1 text-sm text-foreground/85">
                    <li class="flex justify-between gap-3"><span>Mise en avant</span><span class="tabular font-semibold text-primary">{{ feature7Price }} ou {{ feature30Price }}</span></li>
                    <li class="flex justify-between gap-3"><span>Dossier vérifié</span><span class="tabular font-semibold text-primary">{{ verificationPrice }}</span></li>
                  </ul>
                  <p class="mt-2 text-sm text-muted-foreground">À commander depuis Mes annonces, annonce par annonce</p>
                </div>
              }
            </div>
            <a routerLink="/ma/dossiers" class="mt-1 flex items-center gap-3 border-b border-border px-1 py-3 font-semibold text-accent hover:underline">
              <svg class="flex-shrink-0" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>
              <span class="flex-1">Mes dossiers débloqués</span>
              <span aria-hidden="true">›</span>
            </a>
            @if (showSellerOffers()) {
              <a routerLink="/ma/mes-annonces" class="flex items-center gap-3 border-b border-border px-1 py-3 font-semibold text-accent hover:underline">
                <svg class="flex-shrink-0" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1m4 0h1M9 13h1m4 0h1M9 17h1m4 0h1"/></svg>
                <span class="flex-1">Mes annonces</span>
                <span aria-hidden="true">›</span>
              </a>
            }
          </section>
          }

          @if (creditBalance() > 0) {
            <section aria-labelledby="abo-credits" class="rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6">
              <h2 id="abo-credits" class="text-xl text-primary">{{ creditBalance() > 1 ? creditBalance() + ' crédits de 50 € disponibles' : 'Un crédit de 50 € disponible' }}</h2>
              <p class="mt-2 text-base text-muted-foreground">Accordé parce qu'un cédant n'a pas répondu sous 7 jours. Il remplace le paiement du dossier d'une autre entreprise : cochez « Utiliser mon crédit » au moment de débloquer. Aucun remboursement bancaire</p>
              <a routerLink="/ma" class="mt-3 inline-block font-semibold text-accent underline-offset-4 hover:underline">Explorer les entreprises</a>
            </section>
          }

          <section aria-labelledby="abo-paiements">
            <h2 id="abo-paiements" class="text-xl text-primary">Factures et reçus</h2>
            <div class="mt-3 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6">
              @if (payments().length === 0) {
                <div class="py-3 text-center">
                  <svg class="mx-auto text-muted-foreground" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>
                  <p class="mt-2 font-semibold text-primary">Aucune facture pour le moment</p>
                  <p class="mt-1 text-sm text-muted-foreground">Vos factures et reçus apparaîtront ici</p>
                </div>
              } @else {
                <ul class="divide-y divide-border rounded-[14px] ring-1 ring-border">
                  @for (item of payments(); track item.id) {
                    <li class="flex items-center justify-between gap-4 px-4 py-3">
                      <span class="min-w-0">
                        <span class="block truncate font-medium text-primary">{{ paymentLabel(item) }}</span>
                        <span class="block text-sm text-muted-foreground">{{ formatDate(item.created_at) }}</span>
                      </span>
                      <span class="tabular flex-shrink-0 font-semibold text-primary">{{ amount(item.amount_cents) }}</span>
                    </li>
                  }
                </ul>
              }
              @if (!isSimulation) {
                <button type="button" (click)="openPortal()" class="mt-4 w-full rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm">Gérer la facturation</button>
                <p class="mt-2 text-center text-sm text-muted-foreground">Moyens de paiement, factures et résiliation, dans l'espace sécurisé de Stripe</p>
              }
            </div>
          </section>

          @if (!isPro() && showTeamPlans()) {
          <p class="text-sm text-muted-foreground">
            Besoin d'un accompagnement humain ?
            @if (isSimulation) {
              <button type="button" (click)="activatePlan('PREMIUM')" class="font-semibold text-accent hover:underline">Activer PREMIUM (paiement simulé)</button>
            } @else {
              <a routerLink="/tarifs" fragment="premium" class="font-semibold text-accent hover:underline">PREMIUM, sur devis <span aria-hidden="true">→</span></a>
            }
          </p>
          }
        </div>

        @if (isSimulation) {
        <div class="mt-6 max-w-4xl rounded-[14px] bg-white ring-1 ring-border p-5 text-sm text-muted-foreground">
          <strong class="text-primary">Mode démonstration :</strong>
          aucun paiement n'est réel. Les achats et les offres sont simulés dans votre navigateur
        </div>
        }

        <div class="mt-6">
          <a routerLink="/tarifs" [fragment]="isPro() ? 'pros' : undefined" class="font-semibold text-accent hover:underline">Voir tous les tarifs <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </div>
  `,
})
export class AbonnementComponent {
  readonly proPrice = OFFER_PRICES.PRO.label;
  readonly taxNote = PRICES_TAX_NOTE;
  readonly introPrice = OFFER_PRICES.INTRO.label;
  readonly freeContacts = FREE_CONTACTS_PER_MONTH;
  readonly features = FEATURES;
  private readonly auth = inject(AuthService);
  private readonly payment = inject(PaymentService);
  private readonly supabase = inject(SupabaseService);
  private readonly access = inject(ListingAccessService);

  constructor() {
    void this.loadPayments();
  }

  // Historique de ses paiements (list_my_payments, 2026-11-17-visibilite-contact.sql) ; vide en mode démo.
  readonly payments = signal<PaymentRow[]>([]);

  // Crédits de 50 € accordés après 7 jours sans réponse d'un cédant (2026-12-20-dossiers-renforces-delais-credit.sql).
  readonly creditBalance = signal(0);

  private async loadPayments(): Promise<void> {
    if (!this.supabase.isConfigured) {
      return;
    }
    void this.access.getCreditBalance().then(balance => this.creditBalance.set(balance));
    const { data, error } = await this.supabase.client.rpc('list_my_payments');
    this.payments.set(error ? [] : ((data ?? []) as PaymentRow[]));
  }

  paymentLabel(item: PaymentRow): string {
    const labels: Record<string, string> = {
      INTRO: 'Dossier et contact du cédant',
      PRO: 'Offre PRO',
      PREMIUM: 'Accompagnement PREMIUM',
      MA_ACCESS: 'Accès repreneur (ancienne offre)',
      MA_PLUS: 'Accès repreneur Plus',
      FEATURE_7D: 'Mise en avant de l’annonce (7 jours)',
      FEATURE_30D: 'Mise en avant de l’annonce (30 jours)',
      VERIFICATION: 'Dossier vérifié',
      PRO_DIRECTORY: 'Fiche annuaire des pros',
      PRO_ACCOUNT: 'Compte professionnel',
    };
    const label = item.product === 'INTRO' && item.amount_cents === 0 ? 'Dossier et contact du cédant, avec un crédit' : labels[item.product] ?? item.product;
    return item.listing_title ? `${label} · ${item.listing_title}` : label;
  }

  amount(cents: number | null): string {
    return cents === null ? '—' : (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('fr-FR');
  }

  readonly isSimulation = this.payment.isSimulation;
  readonly maAccessEnd = computed(() => {
    const expiresAt = this.auth.currentUser()?.maAccessExpiresAt;
    return expiresAt ? new Date(expiresAt).toLocaleDateString('fr-FR') : 'sans limite';
  });
  // Même règle pour tous les membres : l'offre PRO ne débloque pas les dossiers de cession.
  readonly currentPlan = computed(() => this.auth.currentUser()?.plan ?? 'FREE');
  readonly hasMaAccess = computed(() => this.auth.hasMaAccess());
  readonly statusMessage = signal('');
  readonly busyProduct = signal<AccountProduct | null>(null);
  readonly isPro = computed(() => this.auth.currentUser()?.profileType === 'pro');
  // Offres « trouver un associé » : pour qui a un projet ou veut en rejoindre un, ou a déjà un plan payant.
  readonly showTeamPlans = computed(() => this.currentPlan() !== 'FREE' || usesTeamMarketplace(this.auth.currentUser()));
  readonly joinsProjects = computed(() => hasUsage(this.auth.currentUser(), 'associe'));
  readonly showSellerOffers = computed(() => FEATURES.sellerPaidOffers && hasUsage(this.auth.currentUser(), 'cession'));
  readonly feature7Price = OFFER_PRICES.FEATURE_7D.label;
  readonly feature30Price = OFFER_PRICES.FEATURE_30D.label;
  readonly verificationPrice = OFFER_PRICES.VERIFICATION.label;

  // Mêmes offres que la page tarifs (« Vous êtes un professionnel ? »), compte pro selon FEATURES.proAccount.
  readonly proOffers: { product: 'PRO_DIRECTORY' | 'PRO_ACCOUNT'; title: string; price: string; features: string[] }[] = [
    { product: 'PRO_DIRECTORY', title: 'Annuaire des professionnels', price: OFFER_PRICES.PRO_DIRECTORY.label, features: ['Fiche avec votre métier, votre zone et votre site', 'Contactable par tous les membres', `${PRO_TRIAL_LABEL}, puis ${OFFER_PRICES.PRO_DIRECTORY.label}`, 'Sans engagement : résiliable à tout moment, même pendant l’essai'] },
    ...(FEATURES.proAccount ? [{ product: 'PRO_ACCOUNT' as const, title: 'Compte pro', price: OFFER_PRICES.PRO_ACCOUNT.label, features: ["Fiche dans l'annuaire, mise en avant", 'Publication de plusieurs annonces pour vos clients', 'Contact direct des repreneurs', `${PRO_TRIAL_LABEL}, puis ${OFFER_PRICES.PRO_ACCOUNT.label}, sans engagement`] }] : []),
  ];

  isOwned(product: 'PRO_DIRECTORY' | 'PRO_ACCOUNT'): boolean {
    const user = this.auth.currentUser();
    return isActiveUntil(product === 'PRO_DIRECTORY' ? user?.proDirectoryUntil : user?.proAccountUntil);
  }

  ownedUntil(product: 'PRO_DIRECTORY' | 'PRO_ACCOUNT'): string {
    const user = this.auth.currentUser();
    const until = product === 'PRO_DIRECTORY' ? user?.proDirectoryUntil : user?.proAccountUntil;
    return until ? new Date(until).toLocaleDateString('fr-FR') : '';
  }

  async buyPro(product: 'PRO_DIRECTORY' | 'PRO_ACCOUNT'): Promise<void> {
    this.busyProduct.set(product);
    try {
      const result = await this.payment.purchase(product);
      this.statusMessage.set(result.message);
    } finally {
      this.busyProduct.set(null);
    }
  }

  async activatePlan(plan: Exclude<Plan, 'FREE'>): Promise<void> {
    const result = await this.payment.purchase(plan);
    this.statusMessage.set(result.message);
  }

  async openPortal(): Promise<void> {
    const result = await this.payment.openBillingPortal();

    if (!result.success) {
      this.statusMessage.set(result.message);
    }
  }

}
