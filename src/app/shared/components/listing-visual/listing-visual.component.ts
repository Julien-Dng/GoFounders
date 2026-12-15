import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SectorIconComponent } from '../sector-icon/sector-icon.component';

// Visuel d'une carte d'annonce : l'icône du secteur sur un fond bleu pâle, annoncé comme illustratif
// (pas de photo des entreprises, qui permettrait de les reconnaître). La hauteur vient du parent.
@Component({
  selector: 'app-listing-visual',
  standalone: true,
  imports: [SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden', 'aria-hidden': 'true' },
  template: `
    <div class="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_25%_20%,rgba(29,78,216,0.16),transparent_55%),radial-gradient(circle_at_85%_90%,rgba(29,78,216,0.10),transparent_50%),linear-gradient(135deg,#EAF0FF,#F7F9FF)]">
      <span class="rounded-3xl bg-white/90 p-2 shadow-sm ring-1 ring-border">
        <app-sector-icon [sector]="sector()" />
      </span>
    </div>
    <span class="absolute bottom-2 right-3 text-xs italic text-primary/60">Visuel illustratif</span>
  `,
})
export class ListingVisualComponent {
  readonly sector = input<string>('');
}
