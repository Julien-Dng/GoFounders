import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ShowcaseEntry } from '../../../core/services/showcase.service';
import { exampleEntryPath } from '../../../core/data/examples.data';
import { PROJECT_STAGES } from '../../../core/config/project-details';
import { SectorIconComponent } from '../sector-icon/sector-icon.component';
import { ShowcaseTalentComponent } from '../showcase-talent/showcase-talent.component';

// Carte d'un exemple de projet ou de profil d'associé : mêmes contenus qu'une vraie carte, badge « Exemple », ni favori
// ni compatibilité ; elle mène à la fiche d'exemple, jamais à un membre.
@Component({
  selector: 'app-example-member-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SectorIconComponent, ShowcaseTalentComponent],
  host: { class: 'group relative flex h-full flex-col rounded-[1.125rem] bg-white p-5 ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-accent hover:shadow-lg' },
  template: `
    <span class="absolute right-4 top-4 rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">Exemple</span>
    @if (entry().kind === 'project') {
      @if (entry().photo_url; as logo) {
        <img [src]="logo" alt="" class="h-14 w-14 rounded-xl object-cover ring-1 ring-border" />
      } @else {
        <app-sector-icon class="!h-14 !w-14 !rounded-xl" [sector]="entry().sector" />
      }
      <div class="mb-3 mt-3">
        <h3 class="text-lg font-bold leading-snug text-primary transition-colors group-hover:text-accent">{{ entry().title }}</h3>
        <p class="mt-1 text-sm text-muted-foreground">{{ meta() }}</p>
      </div>
      <p class="font-medium text-foreground/85">{{ entry().tagline }}</p>
      @if (about()) { <p class="mb-4 mt-2 line-clamp-4 text-sm leading-relaxed text-muted-foreground">{{ about() }}</p> }
      <div class="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
        <p class="min-w-0 truncate font-semibold text-accent"><span class="sr-only">Recherche : </span>{{ need() }}</p>
        <a [routerLink]="path()" [attr.aria-label]="'Voir l’exemple de projet : ' + entry().title"
           class="flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-[1.125rem] after:content-[''] group-hover:translate-x-1">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
        </a>
      </div>
    } @else {
      <app-showcase-talent [title]="entry().title" [name]="entry().short_name" [availability]="entry().availability" [skills]="entry().skills">
        <a [routerLink]="path()" [attr.aria-label]="'Voir l’exemple de profil : ' + entry().title"
           class="flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-[1.125rem] after:content-[''] group-hover:translate-x-1">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
        </a>
      </app-showcase-talent>
    }
  `,
})
export class ExampleMemberCardComponent {
  readonly entry = input.required<ShowcaseEntry & { about?: string }>();
  protected readonly about = computed(() => this.entry().about ?? '');
  protected readonly path = computed(() => exampleEntryPath(this.entry()));
  protected readonly meta = computed(() => {
    const stage = PROJECT_STAGES.find(option => option.value === this.entry().stage)?.label ?? '';
    return [this.entry().sector, stage].filter(Boolean).join(' · ');
  });
  protected readonly need = computed(() => {
    const roles = this.entry().looking_for ?? [];
    return roles.length > 1 ? `${roles[0]} +${roles.length - 1}` : roles[0] ?? '';
  });
}
