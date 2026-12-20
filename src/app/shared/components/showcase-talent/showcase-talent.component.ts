import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// Carte d'associé de la vitrine publique /associes : photo, intitulé, « Prénom N. », deux compétences et disponibilité ; le lien vers le profil se place en bas à droite (contenu projeté).
// Reprise telle quelle dans l'aperçu de « Mon profil d'associé ».
@Component({
  selector: 'app-showcase-talent',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-full flex-col' },
  template: `
    @if (photo()) {
      <img [src]="photo()" alt="" class="h-16 w-16 flex-shrink-0 rounded-xl object-cover ring-1 ring-border sm:h-20 sm:w-20" loading="lazy" referrerpolicy="no-referrer" />
    } @else {
      <span class="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent sm:h-20 sm:w-20" aria-hidden="true">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
      </span>
    }
    <h3 class="mt-3 text-lg font-bold leading-snug sm:mt-4 sm:text-xl text-primary transition-colors group-hover:text-accent">{{ title() || 'Associé' }}</h3>
    @if (name()) {
      <p class="mt-0.5 text-sm font-medium text-foreground/80">{{ name() }}</p>
    }
    @if (skillLine()) {
      <p class="mt-1 line-clamp-1 text-muted-foreground"><span class="sr-only">Compétences : </span>{{ skillLine() }}</p>
    }
    <div class="mt-auto flex items-center justify-between gap-3 pt-3 sm:pt-4">
      @if (availability()) {
        <p class="flex min-w-0 items-center gap-2 text-foreground/85">
          <span class="h-2.5 w-2.5 flex-shrink-0 rounded-full bg-emerald-500" aria-hidden="true"></span>
          <span class="truncate">{{ availability() }}</span>
        </p>
      } @else {
        <span></span>
      }
      <ng-content />
    </div>
  `,
})
export class ShowcaseTalentComponent {
  readonly title = input<string | null>(null);
  readonly availability = input<string | null>(null);
  readonly skills = input<string[]>([]);
  readonly photo = input<string | null | undefined>(null);
  readonly name = input<string | null | undefined>(null);
  readonly skillLine = computed(() => this.skills().slice(0, 2).join(' · '));
}
