import { ChangeDetectionStrategy, Component, ElementRef, HostListener, input, signal, viewChild } from '@angular/core';

// Photos du dossier d'une annonce : vignettes, puis agrandissement avec photo précédente / suivante.
@Component({
  selector: 'app-listing-gallery',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" [attr.aria-label]="label()">
      @for (photo of photos(); track photo; let index = $index) {
        <li>
          <button type="button" (click)="open(index)" class="group block w-full overflow-hidden rounded-xl bg-secondary ring-1 ring-border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <img [src]="photo" [alt]="'Photo ' + (index + 1) + ' sur ' + photos().length" loading="lazy" class="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]">
          </button>
        </li>
      }
    </ul>

    <!-- Fenêtre native : au-dessus de tout (menu, en-tête), Échap la ferme. -->
    <dialog #dialog [attr.aria-label]="label()" (close)="onClosed()" (click)="onBackdrop($event)"
            class="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-primary/90">
      @if (current() !== null) {
        <div class="flex h-full w-full items-center justify-center p-4 sm:px-20">
          <figure class="flex max-h-full max-w-5xl flex-col items-center">
            <img [src]="photos()[current()!]" [alt]="'Photo ' + (current()! + 1) + ' sur ' + photos().length" class="max-h-[82vh] w-auto max-w-full rounded-xl object-contain shadow-2xl">
            <figcaption class="tabular mt-3 text-sm font-semibold text-white/85">{{ current()! + 1 }}&nbsp;/&nbsp;{{ photos().length }}</figcaption>
          </figure>
        </div>
        <button type="button" (click)="close()" aria-label="Fermer" class="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
        @if (photos().length > 1) {
          <button type="button" (click)="move(-1)" aria-label="Photo précédente" class="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 sm:left-6">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button type="button" (click)="move(1)" aria-label="Photo suivante" class="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 sm:right-6">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        }
      }
    </dialog>
  `,
})
export class ListingGalleryComponent {
  readonly photos = input.required<string[]>();
  readonly label = input('Photos de l’entreprise');
  readonly current = signal<number | null>(null);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(index: number): void {
    this.current.set(index);
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  // Fermeture (bouton, Échap) : le navigateur rend le focus à la vignette.
  onClosed(): void {
    this.current.set(null);
  }

  // Clic en dehors de la photo et des boutons : fermeture.
  onBackdrop(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target === this.dialog().nativeElement || target.tagName === 'DIV') {
      this.close();
    }
  }

  move(step: number): void {
    const count = this.photos().length;
    this.current.update(index => (index === null ? null : (index + step + count) % count));
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (this.current() === null) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      this.move(-1);
    } else if (event.key === 'ArrowRight') {
      this.move(1);
    }
  }
}
