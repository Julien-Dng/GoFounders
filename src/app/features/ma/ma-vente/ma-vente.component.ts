import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { MaListing } from '../../../core/models/ma-listing.model';
import { ListingCoverComponent } from '../../../shared/components/listing-cover/listing-cover.component';
import { MaService } from '../../../core/services/ma.service';
import { MySuccessStory, PriceDisplay, SuccessStoriesService } from '../../../core/services/success-stories.service';

const RANGES: Array<[number, string]> = [
  [50000, 'Moins de 50 k€'],
  [100000, '50 à 100 k€'],
  [250000, '100 à 250 k€'],
  [500000, '250 à 500 k€'],
  [1000000, '500 k€ à 1 M€'],
];

// « J'ai vendu » : le vendeur déclare la vente et propose un témoignage (publié après validation d'un admin).
@Component({
  selector: 'app-ma-vente',
  standalone: true,
  imports: [RouterLink, ListingCoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-3xl">
        <a routerLink="/ma/mes-annonces" class="text-sm font-semibold text-accent hover:underline"><span aria-hidden="true">←</span> Mes annonces</a>
        <h1 class="mt-3 text-3xl font-semibold text-primary sm:text-4xl">J'ai vendu mon entreprise</h1>

        @if (isLoading()) {
          <p class="mt-6 text-muted-foreground" role="status">Chargement…</p>
        } @else if (!listing()) {
          <div class="mt-6 rounded-[1.125rem] border border-dashed border-input bg-white p-10 text-center text-muted-foreground">Annonce introuvable</div>
        } @else if (!canDeclare()) {
          <div class="mt-6 rounded-[1.125rem] border border-dashed border-input bg-white p-10 text-center">
            <p class="font-semibold text-primary">La vente se déclare pour une annonce publiée ou retirée</p>
            <p class="mt-1 text-sm text-muted-foreground">Cette annonce n'a pas encore été publiée</p>
            <a routerLink="/ma/mes-annonces" class="mt-5 inline-block rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">Mes annonces</a>
          </div>
        } @else {
          <div class="mt-5 flex items-center gap-3 rounded-[1.125rem] bg-white p-4 ring-1 ring-border">
            <app-listing-cover [compact]="true" class="aspect-[4/3] w-16 flex-shrink-0 rounded-xl" [listingId]="listing()!.id" [sector]="listing()!.sector" [photoUrl]="listing()!.coverPhotoUrl" />
            <div class="min-w-0">
              <p class="truncate font-semibold text-primary">{{ listingName() }}</p>
              @if (hasOwnTitle()) {
                <p class="text-sm text-muted-foreground">{{ placeLabel(' · ') }}</p>
              }
            </div>
            @if (listing()!.status === 'sold') {
              <span class="ml-auto flex-shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Vendue</span>
            }
          </div>

          @if (listing()!.status === 'sold') {
            <div class="mt-4 rounded-[14px] border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 sm:p-5" role="status">
              <p class="font-semibold">Vente déclarée, félicitations</p>
              <p class="mt-1">L'annonce n'apparaît plus dans les résultats. Les repreneurs qui ont débloqué le dossier le gardent, avec vos échanges</p>
            </div>
          } @else {
            <section class="mt-4 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6" aria-labelledby="sale-title">
              <h2 id="sale-title" class="text-lg font-semibold text-primary">Déclarer la vente</h2>
              <p class="mt-2 text-sm text-muted-foreground">L'annonce n'apparaîtra plus dans les résultats. Les repreneurs qui ont débloqué le dossier le gardent, avec vos échanges</p>
              @if (saleError()) {
                <p class="mt-3 text-sm text-destructive" role="alert">{{ saleError() }}</p>
              }
              <button type="button" (click)="declareSale()" [disabled]="busy()" class="mt-4 w-full rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto text-sm">Déclarer la vente</button>
            </section>
          }

          @if (existing()) {
            <div class="mt-4 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6">
              <p class="font-semibold text-primary">{{ statusLabel(existing()!) }}</p>
              @if (existing()!.admin_note && existing()!.status === 'rejected') {
                <p class="mt-2 text-sm text-destructive">Motif : {{ existing()!.admin_note }}</p>
              }
              <button type="button" (click)="remove(existing()!)" [disabled]="busy()" class="mt-4 rounded-[10px] border border-input bg-white px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-destructive hover:text-destructive disabled:opacity-50">Retirer mon témoignage</button>
            </div>
          } @else if (done()) {
            <div class="mt-4 rounded-[14px] border border-emerald-200 bg-emerald-50 p-5 text-emerald-900 sm:p-6" role="status">{{ message() }}</div>
          } @else {
            <section class="mt-4 rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-6" aria-labelledby="story-title">
              <div class="flex flex-wrap items-center gap-2">
                <h2 id="story-title" class="text-lg font-semibold text-primary">Partager mon témoignage</h2>
                <span class="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Facultatif</span>
              </div>
              <p class="mt-2 text-sm text-muted-foreground">Il aide les prochains cédants et repreneurs à faire confiance à la plateforme. Publié après relecture par l'équipe, sans le nom de l'entreprise@if (listing()!.status !== 'sold') {. L'envoyer déclare aussi la vente}</p>
              <label class="mt-5 block text-sm font-semibold text-primary" for="sale-price">Prix de vente final (€) <span class="text-destructive" aria-hidden="true">*</span></label>
              <input id="sale-price" type="number" min="1" step="1000" inputmode="numeric" [value]="salePrice() ?? ''" (input)="onPrice($event)" class="mt-1.5 h-12 w-full rounded-[10px] border border-input bg-white px-4 text-base outline-none focus:border-accent" placeholder="Ex. 180000" aria-required="true">

              <fieldset class="mt-5">
                <legend class="text-sm font-semibold text-primary">Affichage du prix</legend>
                <div class="mt-2 grid gap-2 sm:grid-cols-3">
                  @for (option of displayOptions; track option.value) {
                    <label class="flex cursor-pointer items-start gap-3 rounded-[14px] border bg-white p-3.5 text-sm transition-colors"
                           [class]="priceDisplay() === option.value ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/40'">
                      <input type="radio" name="price-display" class="mt-0.5 accent-[#2450E8]" [checked]="priceDisplay() === option.value" (change)="priceDisplay.set(option.value)">
                      <span><span class="block font-semibold text-primary">{{ option.label }}</span><span class="mt-0.5 block text-muted-foreground">{{ option.help }}</span></span>
                    </label>
                  }
                </div>
              </fieldset>

              <label class="mt-5 block text-sm font-semibold text-primary" for="story-quote">Comment s'est passée la vente ? <span class="text-destructive" aria-hidden="true">*</span></label>
              <textarea id="story-quote" rows="4" maxlength="600" [value]="quote()" (input)="quote.set($any($event.target).value)" class="mt-1.5 w-full resize-y rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent sm:text-sm" placeholder="Combien de repreneurs, en combien de temps, ce qui vous a aidé…" aria-required="true"></textarea>
              <p class="mt-1 text-sm text-muted-foreground">{{ quote().trim().length }} / 600 caractères (20 minimum). Ne citez ni le nom de l'entreprise ni celui du repreneur</p>

              <label class="mt-5 block text-sm font-semibold text-primary" for="story-author">Signature <span class="text-destructive" aria-hidden="true">*</span></label>
              <input id="story-author" type="text" maxlength="60" [value]="authorLabel()" (input)="authorLabel.set($any($event.target).value)" class="mt-1.5 h-12 w-full rounded-[10px] border border-input bg-white px-4 text-base outline-none focus:border-accent" placeholder="Ex. Julie, fondatrice d'une boutique en ligne" aria-required="true">

              <div class="mt-6">
                <div class="text-sm font-semibold text-muted-foreground">Aperçu</div>
                <figure class="mt-2 rounded-[14px] border border-border bg-white p-5">
                  <div class="flex items-start justify-between gap-3">
                    <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" class="text-accent/25" aria-hidden="true"><path d="M9.6 6C6.5 7.3 4.5 10 4.5 13.4V18h5.6v-5.6H7.4c.1-2 1.2-3.5 3.2-4.4L9.6 6zm9 0c-3.1 1.3-5.1 4-5.1 7.4V18h5.6v-5.6h-2.7c.1-2 1.2-3.5 3.2-4.4L18.6 6z"/></svg>
                    <span class="tabular rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-700">{{ previewPrice() }}</span>
                  </div>
                  <blockquote class="mt-2 text-base leading-relaxed text-foreground/85">« {{ quote().trim() || 'Votre témoignage' }} »</blockquote>
                  <figcaption class="mt-4 flex items-center gap-3 border-t border-border pt-4">
                    <span class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-white" aria-hidden="true">{{ (authorLabel().trim() || 'V').charAt(0) }}</span>
                    <span class="min-w-0">
                      <span class="block font-semibold leading-snug text-primary">{{ authorLabel().trim() || 'Votre signature' }}</span>
                      <span class="mt-0.5 block text-sm text-muted-foreground">{{ placeLabel(', ') }}</span>
                    </span>
                  </figcaption>
                </figure>
              </div>

              <label class="mt-5 flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" class="mt-0.5 h-4 w-4 flex-shrink-0 accent-[#2450E8]" [checked]="consent()" (change)="consent.set(!consent())">
                <span>J'accepte que GoFounders publie ce témoignage, avec le prix selon mon choix, le secteur et la région de l'annonce. Je peux le retirer à tout moment</span>
              </label>

              @if (message() && !done()) {
                <p class="mt-4 text-sm text-destructive" role="alert">{{ message() }}</p>
              }

              <button type="button" (click)="submit()" [disabled]="!canSubmit() || busy()" [class]="listing()!.status === 'sold'
                ? 'mt-5 w-full rounded-[10px] bg-accent px-5 py-3.5 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50'
                : 'mt-5 w-full rounded-[10px] border border-input bg-white px-5 py-3.5 font-semibold text-primary transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50'">
                Envoyer mon témoignage
              </button>
              <p class="mt-2 text-xs text-muted-foreground"><span class="text-destructive" aria-hidden="true">*</span> Obligatoire pour envoyer un témoignage</p>
            </section>
          }
        }
      </div>
    </div>
  `,
})
export class MaVenteComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly maService = inject(MaService);
  private readonly stories = inject(SuccessStoriesService);

  private readonly listingId = toSignal(this.route.params.pipe(map((params: Record<string, string>) => params['id'] ?? '')), { initialValue: '' });

  readonly displayOptions: Array<{ value: PriceDisplay; label: string; help: string }> = [
    { value: 'range', label: 'Une fourchette', help: 'Ex. « 100 à 250 k€ », le prix exact reste privé' },
    { value: 'exact', label: 'Le prix exact', help: 'Le plus convaincant pour les futurs cédants' },
    { value: 'hidden', label: 'Ne pas afficher le prix', help: 'Le témoignage indique « Confidentiel »' },
  ];

  readonly listing = signal<MaListing | null>(null);
  // Nom vu par le cédant (titre de son annonce) ; l'aperçu public du témoignage reste anonyme (secteur · région).
  readonly canDeclare = computed(() => ['active', 'withdrawn', 'sold'].includes(this.listing()?.status ?? ''));

  // « Secteur · région », sans séparateur orphelin si la région manque.
  placeLabel(separator: string): string {
    const listing = this.listing();
    return listing ? [listing.sector, listing.region].filter(part => !!part?.trim()).join(separator) : '';
  }

  readonly listingName = computed(() => {
    const listing = this.listing();
    return listing ? listing.title?.trim() || `${listing.sector} · ${listing.region}` : '';
  });
  // Titre propre au cédant (sinon « secteur, région », inutile de le répéter dessous).
  readonly hasOwnTitle = computed(() => {
    const listing = this.listing();
    const title = listing?.title?.trim() ?? '';
    return !!listing && !!title && ![`${listing.sector}, ${listing.region}`, `${listing.sector} · ${listing.region}`].includes(title);
  });
  readonly existing = signal<MySuccessStory | null>(null);
  readonly isLoading = signal(true);
  readonly salePrice = signal<number | null>(null);
  readonly priceDisplay = signal<PriceDisplay>('range');
  readonly quote = signal('');
  readonly authorLabel = signal('');
  readonly consent = signal(false);
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly message = signal('');
  readonly saleError = signal('');

  readonly canSubmit = computed(() =>
    (this.salePrice() ?? 0) > 0 && this.quote().trim().length >= 20 && this.authorLabel().trim().length >= 2 && this.consent()
  );
  readonly previewPrice = computed(() => {
    const price = this.salePrice();

    if (!price || this.priceDisplay() === 'hidden') {
      return 'Confidentiel';
    }

    if (this.priceDisplay() === 'exact') {
      return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(price);
    }

    return RANGES.find(([limit]) => price < limit)?.[1] ?? 'Plus de 1 M€';
  });

  ngOnInit(): void {
    void this.load();
  }

  onPrice(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.salePrice.set(Number.isFinite(value) && value > 0 ? value : null);
  }

  statusLabel(story: MySuccessStory): string {
    switch (story.status) {
      case 'approved':
        return 'Votre témoignage est publié dans les ventes réussies.';
      case 'rejected':
        return "Votre témoignage n'a pas été publié.";
      default:
        return "Vente déclarée. Votre témoignage est en cours de relecture par l'équipe.";
    }
  }

  async submit(): Promise<void> {
    const price = this.salePrice();

    if (!this.canSubmit() || !price) {
      return;
    }

    this.busy.set(true);

    try {
      const result = await this.stories.submit({
        listingId: this.listingId(),
        salePrice: price,
        priceDisplay: this.priceDisplay(),
        quote: this.quote(),
        authorLabel: this.authorLabel(),
        consent: this.consent(),
      });
      this.message.set(result.message);
      this.done.set(result.success);
      // Le témoignage déclare aussi la vente (submit_success_story passe l'annonce en « vendue »).
      const listing = this.listing();
      if (result.success && listing) {
        this.listing.set({ ...listing, status: 'sold' });
      }
    } finally {
      this.busy.set(false);
    }
  }

  async declareSale(): Promise<void> {
    const listing = this.listing();
    if (!listing) {
      return;
    }
    this.busy.set(true);
    this.saleError.set('');
    try {
      const result = await this.maService.markListingSold(listing.id);
      if (result.success) {
        this.listing.set({ ...listing, status: 'sold' });
      } else {
        this.saleError.set(result.message);
      }
    } finally {
      this.busy.set(false);
    }
  }

  async remove(story: MySuccessStory): Promise<void> {
    this.busy.set(true);

    try {
      const result = await this.stories.deleteMine(story.id);

      if (result.success) {
        this.existing.set(null);
        this.done.set(true);
      }

      this.message.set(result.message);
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    const [listings, mine] = await Promise.all([this.maService.getMyListings(), this.stories.getMine()]);
    this.listing.set(listings.find(listing => listing.id === this.listingId()) ?? null);
    this.existing.set(mine.find(story => story.listing_id === this.listingId()) ?? null);
    this.isLoading.set(false);
  }
}
