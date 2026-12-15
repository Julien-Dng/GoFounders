import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SectorIconComponent } from '../sector-icon/sector-icon.component';

// Couverture d'une annonce : sa première photo publique, sinon un visuel de secteur annoncé comme illustratif
// (jamais une photo d'illustration, qui serait prise pour l'entreprise). La taille vient du parent.
@Component({
  selector: 'app-listing-cover',
  standalone: true,
  imports: [SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden bg-secondary' },
  template: `
    @if (photo()) {
      <img [src]="photo()" [alt]="alt()" loading="lazy" class="h-full w-full object-cover">
    } @else {
      <div class="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,rgba(29,78,216,0.14),transparent_60%),linear-gradient(135deg,#EEF2FF,#F8FAFF)]">
        <span class="rounded-3xl bg-white/90 p-2 shadow-sm ring-1 ring-border">
          <app-sector-icon [sector]="sector()" />
        </span>
      </div>
      <span class="absolute bottom-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-border">Visuel illustratif</span>
    }
  `,
})
export class ListingCoverComponent {
  readonly photo = input<string | undefined>(undefined);
  readonly sector = input<string>('');
  readonly alt = input('Photo de l’activité');
}
