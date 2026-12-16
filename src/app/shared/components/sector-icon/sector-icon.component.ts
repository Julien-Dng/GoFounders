import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type SectorIcon = 'card' | 'pulse' | 'bag' | 'code' | 'factory' | 'school' | 'megaphone' | 'cup' | 'home' | 'leaf' | 'idea';

// Mots-clés du secteur (texte libre) → icône ; à défaut, une ampoule.
const SECTOR_KEYWORDS: Array<[RegExp, SectorIcon]> = [
  [/fintech|financ|banqu|assuranc|paiement/i, 'card'],
  [/sant|médic|medic|bien-être|pharma/i, 'pulse'],
  [/commerce|boutique|retail|distribution|mode/i, 'bag'],
  [/tech|saas|logiciel|numérique|digital|ia\b|data|web/i, 'code'],
  [/industr|btp|construction|artisan|énergie|energie/i, 'factory'],
  [/éducation|education|formation|école|ecole/i, 'school'],
  [/marketing|communication|média|media|événement/i, 'megaphone'],
  [/restaura|food|aliment|café|hôtel|tourisme/i, 'cup'],
  [/immobili|logement/i, 'home'],
  [/agri|environnement|écolo|durable|green/i, 'leaf'],
];

// Pastille carrée avec l'icône du secteur (cartes de projets), ou le logo du projet s'il en a un (facultatif).
@Component({
  selector: 'app-sector-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-accent/10 text-primary', 'aria-hidden': 'true' },
  template: `
    @if (logo()) {
      <img [src]="logo()" alt="" class="h-full w-full bg-white object-cover" loading="lazy">
    } @else {
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      @switch (icon()) {
        @case ('card') { <rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h3M12 15h2"/> }
        @case ('pulse') { <path d="M3 12h4l2.5-6 4 12 2.5-6h5"/> }
        @case ('bag') { <path d="M5 8h14l-1 12.5H6z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/> }
        @case ('code') { <rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M10 9l-2 1.5 2 1.5M14 9l2 1.5-2 1.5"/> }
        @case ('factory') { <path d="M3 21V10l6 4V10l6 4V5h6v16z"/><path d="M7 17h2M12 17h2M17 17h1"/> }
        @case ('school') { <path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/> }
        @case ('megaphone') { <path d="M3 10v4h4l9 5V5L7 10z"/><path d="M19.5 9a4 4 0 0 1 0 6M7 14l1.5 6h3L10 15"/> }
        @case ('cup') { <path d="M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 2.5v2.5M12 2.5v2.5"/> }
        @case ('home') { <path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10M10 20v-5h4v5"/> }
        @case ('leaf') { <path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19c3-4 6-6.5 10-8.5"/> }
        @default { <path d="M9 18h6M10 21.5h4"/><path d="M12 2.5a6.5 6.5 0 0 0-4 11.6V16h8v-1.9a6.5 6.5 0 0 0-4-11.6z"/> }
      }
    </svg>
    }
  `,
})
export class SectorIconComponent {
  readonly sector = input<string | null | undefined>('');
  readonly logo = input<string | null | undefined>(null);
  readonly icon = computed<SectorIcon>(() => {
    const sector = this.sector() ?? '';
    return SECTOR_KEYWORDS.find(([pattern]) => pattern.test(sector))?.[1] ?? 'idea';
  });
}
