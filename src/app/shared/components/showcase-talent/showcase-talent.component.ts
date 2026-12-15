import { ChangeDetectionStrategy, Component, input } from '@angular/core';

// Haut d'une carte d'associé de la vitrine publique /associes : photo (seulement avec l'accord du membre),
// intitulé, disponibilité et compétences. Repris tel quel dans l'aperçu de « Mon profil d'associé ».
@Component({
  selector: 'app-showcase-talent',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-start gap-4">
      @if (photo()) {
        <img [src]="photo()" alt="" class="h-14 w-14 flex-shrink-0 rounded-full object-cover ring-1 ring-border" loading="lazy" referrerpolicy="no-referrer" />
      } @else {
        <span class="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-primary/60" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
        </span>
      }
      <div class="min-w-0">
        <h3 class="text-lg font-bold leading-snug text-primary transition-colors group-hover:text-accent">{{ title() || 'Associé' }}</h3>
        @if (availability()) {
          <p class="mt-1 inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-800">{{ availability() }}</p>
        }
      </div>
    </div>

    @if (skills().length > 0) {
      <ul class="mt-3 flex flex-wrap gap-2" aria-label="Compétences">
        @for (skill of skills().slice(0, 6); track skill) {
          <li class="rounded-lg bg-secondary px-3 py-1 text-sm font-medium text-foreground">{{ skill }}</li>
        }
      </ul>
    }
  `,
})
export class ShowcaseTalentComponent {
  readonly title = input<string | null>(null);
  readonly availability = input<string | null>(null);
  readonly skills = input<string[]>([]);
  readonly photo = input<string | null | undefined>(null);
}
