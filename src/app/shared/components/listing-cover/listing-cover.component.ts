import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { listingCover, sectorIllustration } from '../../../core/ma/listing-cover';

// Photo en tête d'une carte ou d'une fiche d'annonce : celle du cédant, sinon une photo d'illustration du secteur
// marquée « Photo illustrative ». Si la photo du cédant ne se charge plus, l'illustration la remplace.
// La taille vient du parent (classes posées sur <app-listing-cover>).
@Component({
  selector: 'app-listing-cover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden bg-secondary' },
  template: `
    <img [src]="cover().src" [alt]="cover().illustrative ? '' : 'Photo de l’entreprise, fournie par le cédant'"
         [attr.loading]="eager() ? null : 'lazy'" decoding="async" width="1000" height="500"
         [attr.title]="cover().illustrative && compact() ? 'Photo illustrative' : null"
         (error)="failed.set(true)"
         class="h-full w-full object-cover">
    @if (cover().illustrative && !compact()) {
      <span class="absolute bottom-2 right-2 rounded bg-primary/55 px-1.5 py-0.5 text-[0.7rem] font-medium text-white backdrop-blur-sm">Photo illustrative</span>
    }
  `,
})
export class ListingCoverComponent {
  readonly listingId = input.required<string>();
  readonly sector = input<string>('');
  readonly photoUrl = input<string | null | undefined>(null);
  // Image au-dessus de la ligne de flottaison (fiche) : pas de chargement différé.
  readonly eager = input(false);
  // Vignette trop petite pour la mention : « Photo illustrative » passe en info-bulle.
  readonly compact = input(false);

  protected readonly failed = signal(false);
  protected readonly cover = computed(() =>
    this.failed()
      ? { src: sectorIllustration(this.sector(), this.listingId()), illustrative: true }
      : listingCover({ id: this.listingId(), sector: this.sector(), coverPhotoUrl: this.photoUrl() }),
  );
}
