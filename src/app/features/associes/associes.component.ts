import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { StickyBarDirective } from '../../shared/directives/sticky-bar.directive';
import { AuthService } from '../../core/services/auth.service';
import { ShowcaseEntry, ShowcaseService } from '../../core/services/showcase.service';
import { SectorIconComponent } from '../../shared/components/sector-icon/sector-icon.component';
import { ShowcaseTalentComponent } from '../../shared/components/showcase-talent/showcase-talent.component';
import { FavoriteButtonComponent } from '../../shared/components/favorite-button/favorite-button.component';
import { FooterComponent } from '../../shared/components/footer/footer.component';
import { FREE_CONTACTS_PER_MONTH } from '../../core/config/offers';

type ShowcaseTab = 'talent' | 'project';
type FilterKey = 'availability' | 'skills' | 'sector' | 'stage';

interface FilterGroup {
  key: FilterKey;
  label: string;
  options: Array<{ value: string; label: string }>;
}

const NO_FILTERS: Record<FilterKey, string[]> = { availability: [], skills: [], sector: [], stage: [] };

const STAGE_LABELS: Record<string, string> = {
  idea: 'Idée',
  mvp: 'Prototype',
  growth: 'Produit lancé',
  established: 'Activité en croissance',
};

// Vitrine publique « Trouver un associé ». Profils anonymisés, affichés seulement avec l'accord des membres
// (supabase/2026-10-27-vitrine-associes.sql). Le profil complet et le contact demandent un compte.
@Component({
  selector: 'app-associes',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, StickyBarDirective, FavoriteButtonComponent, FooterComponent, SectorIconComponent, ShowcaseTalentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary">
      <section class="relative overflow-hidden bg-primary px-4 pb-14 pt-28 text-white sm:px-6 lg:px-8 lg:pb-16 lg:pt-36">
        <div class="relative mx-auto grid max-w-[78rem] items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <h1 class="max-w-[18ch] text-[length:calc(2.4rem*var(--text-scale,1))] leading-[1.08] sm:text-[length:calc(3.25rem*var(--text-scale,1))]">Trouvez l'associé qui complète votre projet</h1>
            <p class="mt-5 max-w-[56ch] text-lg leading-relaxed text-white/70">
              Trouvez un associé ou rejoignez un projet. Inscrivez-vous pour découvrir les profils et entrer en contact
            </p>
            <div class="mt-8 flex flex-col gap-3 sm:flex-row">
              @if (canBrowseFull()) {
                <a routerLink="/recherche" class="rounded-lg bg-accent px-6 py-3.5 text-center font-semibold text-white transition-colors hover:bg-accent/90">Ouvrir la recherche complète</a>
              } @else {
                <a routerLink="/inscription" [queryParams]="{ profil: 'entrepreneur' }" class="rounded-lg bg-accent px-6 py-3.5 text-center font-semibold text-white transition-colors hover:bg-accent/90">Je cherche un associé</a>
                <a routerLink="/inscription" [queryParams]="{ profil: 'talent' }" class="rounded-lg border border-white/30 px-6 py-3.5 text-center font-semibold text-white transition-colors hover:border-white/70">Je veux devenir associé</a>
              }
            </div>
          </div>

          <!-- Illustration : un exemple de mise en relation (pas un vrai membre). -->
          <figure class="hidden lg:block" aria-label="Exemple de mise en relation entre un projet et un associé">
            <div class="relative pb-2" aria-hidden="true">
              <div class="w-[78%] rounded-2xl bg-white p-6 text-primary shadow-xl">
                <p class="text-sm font-bold uppercase tracking-wide text-accent">Un projet</p>
                <div class="mt-3 flex items-center gap-4">
                  <span class="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl bg-accent/10">
                    <img src="/assets/images/gofounders-logo-256.png" alt="" class="h-8 w-8">
                  </span>
                  <span class="min-w-0">
                    <span class="block text-xl font-bold leading-tight">Application santé</span>
                    <span class="mt-1 block text-muted-foreground">Recherche un associé technique</span>
                  </span>
                </div>
              </div>
              <!-- Trait qui relie les deux cartes. -->
              <div class="relative ml-[20%] h-16 w-[18%]">
                <div class="absolute inset-0 rounded-bl-3xl border-b-[3px] border-l-[3px] border-accent"></div>
                <span class="absolute -bottom-[7px] left-[45%] h-3.5 w-3.5 rounded-full border-2 border-accent bg-primary"></span>
              </div>
              <div class="relative -mt-12 ml-[34%] rounded-2xl bg-white p-6 text-primary shadow-xl">
                <p class="text-sm font-bold uppercase tracking-wide text-accent">Un associé</p>
                <div class="mt-3 flex items-center gap-4">
                  <span class="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl bg-accent/10 text-lg font-bold">ML</span>
                  <span class="min-w-0">
                    <span class="block text-xl font-bold leading-tight">Développeur full-stack</span>
                    <span class="mt-1 flex items-center gap-2 text-muted-foreground"><span class="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>Disponible à temps partiel</span>
                  </span>
                </div>
              </div>
            </div>
            <figcaption class="mt-5 text-center text-sm text-white/60">Exemple de mise en relation</figcaption>
          </figure>
        </div>
      </section>


      <section class="px-4 py-14 sm:px-6 lg:px-8 lg:py-16" aria-labelledby="showcase-title">
        <div class="mx-auto max-w-[78rem]">
          <h2 id="showcase-title" class="text-3xl text-primary sm:text-4xl">{{ tab() === 'talent' ? 'Rencontrez votre prochain associé' : 'Projets qui recrutent' }}</h2>

          <div class="mt-5 inline-grid grid-cols-2 gap-1 rounded-full bg-white p-1 ring-1 ring-input" role="tablist" aria-label="Type de profil">
            @for (option of tabs; track option.value) {
              <button type="button" role="tab" [attr.aria-selected]="tab() === option.value" (click)="selectTab(option.value)"
                      class="rounded-full px-5 py-2 font-semibold transition-colors"
                      [class]="tab() === option.value ? 'bg-primary text-white' : 'text-muted-foreground hover:text-primary'">{{ option.label }}</button>
            }
          </div>

          <div appStickyBar class="mt-2">
            <!-- Recherche et filtres en pastilles, sur les seules informations affichées (aucun lieu, aucun nom). -->
            <div class="relative" role="search">
              <label for="associes-search" class="sr-only">{{ tab() === 'talent' ? 'Rechercher un métier, une compétence' : 'Rechercher un secteur, une compétence recherchée' }}</label>
              <svg class="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              <input id="associes-search" type="search" [value]="query()" (input)="query.set($any($event.target).value)"
                     [placeholder]="tab() === 'talent' ? 'Un métier, une compétence…' : 'Un secteur, une compétence…'"
                     class="w-full rounded-full border border-input bg-white py-3.5 pl-14 pr-12 text-base text-primary shadow-sm outline-none transition-colors hover:border-primary focus:border-primary focus:ring-2 focus:ring-accent/20 [&::-webkit-search-cancel-button]:hidden">
              @if (query()) {
                <button type="button" (click)="query.set('')" aria-label="Effacer la recherche" class="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-primary hover:bg-secondary">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
                </button>
              }
            </div>
            <div class="mt-3 scrollbar-none -mx-1 flex flex-nowrap items-center gap-2.5 overflow-x-auto px-1 py-0.5 sm:flex-wrap sm:overflow-visible [&>*]:flex-shrink-0">
              @for (group of filterGroups(); track group.key) {
                <div class="relative" [class]="filters()[group.key].length ? 'text-primary' : 'text-foreground/75'">
                  <label [for]="'associes-filter-' + group.key" class="sr-only">{{ group.label }}</label>
                  <select [id]="'associes-filter-' + group.key" (change)="setFilter(group.key, $any($event.target).value)"
                          class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                          [class]="filters()[group.key].length ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                    <option value="" [selected]="!filters()[group.key].length">{{ group.label }}</option>
                    @for (option of group.options; track option.value) {
                      <option [value]="option.value" [selected]="isSelected(group.key, option.value)">{{ option.label }}</option>
                    }
                  </select>
                  <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                </div>
              }
              @if (tab() === 'project') {
                <button type="button" (click)="equityOnly.set(!equityOnly())" [attr.aria-pressed]="equityOnly()"
                        class="whitespace-nowrap rounded-full border bg-white px-4 py-2.5 text-[16px] leading-tight transition-colors sm:text-base sm:leading-normal"
                        [class]="equityOnly() ? 'border-primary font-semibold text-primary' : 'border-input text-foreground/75 hover:border-primary'">Ouvert au capital</button>
              }
              @if (activeFilterCount() > 0 || query().trim()) {
                <button type="button" (click)="resetSearch()" class="inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-2.5 font-semibold text-accent transition-colors hover:bg-white">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                  Réinitialiser
                </button>
              }
              @if (loaded() && visible().length > 0) {
                <p class="tabular ml-auto hidden whitespace-nowrap text-muted-foreground sm:block" aria-live="polite">{{ resultCountLabel() }}</p>
              }
            </div>
            @if (loaded() && visible().length > 0) {
              <!-- Sur mobile, le compte passe sous la rangée de filtres, qui défile seule. -->
              <p class="tabular mt-2 text-sm text-muted-foreground sm:hidden">{{ resultCountLabel() }}</p>
            }
          </div>

          @if (!loaded()) {
            <p class="mt-10 text-center text-muted-foreground" role="status">Chargement…</p>
          } @else if (visible().length === 0) {
            <div class="mt-8 rounded-2xl bg-white p-10 text-center shadow-lg ring-1 ring-border">
              <h3 class="text-2xl text-primary">{{ tab() === 'talent' ? 'Les premiers associés arrivent' : 'Les premiers projets arrivent' }}</h3>
              <p class="mx-auto mt-3 max-w-[52ch] text-base leading-relaxed text-muted-foreground">
                La communauté démarre. Inscrivez-vous pour être parmi les premiers visibles : vous serez prévenu dès qu'un profil compatible rejoint GoFounders
              </p>
              <a routerLink="/inscription" [queryParams]="{ profil: tab() === 'talent' ? 'talent' : 'entrepreneur' }" class="mt-6 inline-block rounded-lg bg-accent px-6 py-3.5 font-semibold text-white transition-colors hover:bg-accent/90">
                {{ tab() === 'talent' ? 'Rejoindre la liste des associés' : 'Présenter mon projet' }}
              </a>
            </div>
          } @else if (results().length === 0) {
            <div class="mt-8 rounded-2xl bg-white p-8 text-center ring-1 ring-border" role="status">
              <p class="text-lg font-semibold text-primary">{{ query().trim() ? 'Aucun résultat pour « ' + query().trim() + ' »' : 'Aucun résultat avec ces filtres' }}</p>
              <p class="mt-1 text-muted-foreground">Essayez un autre mot ou retirez un filtre</p>
              <button type="button" (click)="resetSearch()" class="mt-4 font-semibold text-accent hover:underline">Tout effacer</button>
            </div>
          } @else {
            @if (featuredProjects().length > 0) {
              <!-- À la une : projets en vedette (porteur PRO), comme dans /recherche : 2 à la fois sur ordinateur, 1 sur mobile. -->
              <section class="mt-6" aria-labelledby="showcase-featured-title" aria-roledescription="carrousel">
                <div class="flex items-center justify-between gap-4">
                  <h3 id="showcase-featured-title" class="text-2xl font-semibold text-primary sm:text-3xl">À la une</h3>
                  @if (featuredPages() > 1) {
                    <div class="flex items-center gap-2">
                      <p class="tabular mr-1 text-sm text-muted-foreground lg:hidden">{{ featuredPage() + 1 }} / {{ featuredPages() }}</p>
                      <button type="button" (click)="moveFeatured(-1)" aria-label="Projets à la une précédents" class="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white text-primary transition-colors hover:border-primary">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M10 6l-6 6 6 6"/></svg>
                      </button>
                      <button type="button" (click)="moveFeatured(1)" aria-label="Projets à la une suivants" class="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white text-primary transition-colors hover:border-primary">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                      </button>
                    </div>
                  }
                </div>
                <ul class="mt-4 grid gap-5 lg:grid-cols-2" aria-live="polite">
                  @for (entry of featuredVisible(); track entry.profile_id) {
                    <li class="group relative flex h-full flex-col rounded-2xl bg-white p-5 shadow-lg ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-accent"
                    [class]="profileLink(entry).path ? 'hover:shadow-xl' : ''">
                      <ng-container *ngTemplateOutlet="projectCard; context: { $implicit: entry, large: true }" />
                    </li>
                  }
                </ul>
              </section>
            }
            @if (featuredProjects().length > 0 && otherResults().length > 0) {
              <h3 class="mt-10 text-2xl font-semibold text-primary sm:text-3xl">Les autres projets</h3>
            }
            <ul class="mt-6 grid gap-5 md:auto-rows-fr md:grid-cols-2 xl:grid-cols-3">
              @for (entry of otherResults(); track entry.profile_id + entry.kind) {
                <!-- Toute la carte est cliquable : le lien « Voir le profil ↗ » s'étend sur la carte (clavier compris). -->
                <li class="group relative flex h-full flex-col rounded-2xl bg-white p-5 shadow-lg ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-accent"
                    [class]="profileLink(entry).path ? 'hover:shadow-xl' : ''">
                  @if (entry.kind === 'project') {
                    <ng-container *ngTemplateOutlet="projectCard; context: { $implicit: entry, large: false }" />
                  } @else {
                  <app-showcase-talent [title]="entry.title" [availability]="entry.availability" [skills]="entry.skills" [photo]="entry.photo_url" [name]="entry.short_name">
                    <a [routerLink]="profileLink(entry).path" [queryParams]="profileLink(entry).params" [attr.aria-label]="profileLink(entry).label + (entry.title ? ' : ' + entry.title : '')"
                       class="flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-2xl after:content-[''] group-hover:translate-x-1">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                    </a>
                  </app-showcase-talent>
                  <app-favorite-button class="absolute right-3 top-3 z-10" [listingId]="entry.profile_id" kind="associate" [label]="entry.title || 'cet associé'" />
                  }
                </li>
              }
            </ul>

            <!-- Carte de projet, la même que dans /recherche : logo ou pictogramme du secteur, nom, « secteur · stade », accroche,
                 en pied le rôle recherché « +n ». Jamais la présentation détaillée, le lieu ni le nom du porteur. -->
            <ng-template #projectCard let-entry let-large="large">
              <div class="mb-3 flex items-start gap-3">
                <app-sector-icon class="!h-11 !w-11 !rounded-xl" [sector]="entry.sector" [logo]="entry.photo_url" />
                <div class="min-w-0">
                  <h3 class="line-clamp-1 font-bold leading-snug text-primary transition-colors group-hover:text-accent" [class]="large ? 'text-lg sm:text-xl' : 'text-lg'">{{ projectTitle(entry) }}</h3>
                  <p class="mt-1 text-sm text-muted-foreground">{{ projectMetaLine(entry) }}</p>
                </div>
              </div>
              @if (large) {
                <span class="mb-2 self-start rounded-full border border-amber-500/40 bg-white px-2.5 py-0.5 text-sm font-medium text-amber-700">En vedette</span>
              }
              @if (entry.tagline) {
                <p class="mb-4 line-clamp-2 text-foreground/80">{{ entry.tagline }}</p>
              }
              <div class="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
                <p class="min-w-0 truncate font-semibold text-accent"><span class="sr-only">Recherche : </span>{{ projectSearch(entry) }}</p>
                @if (profileLink(entry).path) {
                  <a [routerLink]="profileLink(entry).path" [queryParams]="profileLink(entry).params" [attr.aria-label]="profileLink(entry).label + ' : ' + projectTitle(entry)"
                     class="flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-2xl after:content-[''] group-hover:translate-x-1">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                  </a>
                }
              </div>
            </ng-template>
          }
        </div>
      </section>

      <!-- Comment ça marche, adapté à l'onglet, puis l'appel à s'inscrire. -->
      <section class="px-4 pb-14 sm:px-6 lg:px-8 lg:pb-16" aria-labelledby="associes-steps-title">
        <div class="mx-auto max-w-[78rem] space-y-6">
          <div class="rounded-2xl bg-white px-6 py-8 shadow-sm ring-1 ring-border sm:px-10">
            <h2 id="associes-steps-title" class="text-center text-2xl text-primary sm:text-3xl">Un profil. Un projet. Une rencontre</h2>
            <ol class="mt-8 grid gap-6 md:grid-cols-3 md:gap-0">
              @for (step of steps(); track step.title; let i = $index) {
                <li class="flex gap-4 md:px-8 md:first:pl-0 md:last:pr-0 md:[&:not(:first-child)]:border-l md:[&:not(:first-child)]:border-border">
                  <span class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white" aria-hidden="true">{{ i + 1 }}</span>
                  <div>
                    <h3 class="text-lg font-bold text-primary">{{ step.title }}</h3>
                    <p class="mt-1 text-base leading-relaxed text-muted-foreground">{{ step.detail }}</p>
                  </div>
                </li>
              }
            </ol>
          </div>

          @if (banner(); as banner) {
            <div class="rounded-2xl bg-primary px-6 py-10 text-center text-white sm:px-10">
              <h2 class="text-2xl sm:text-3xl">{{ banner.title }}</h2>
              @if (banner.text) {
                <p class="mx-auto mt-3 max-w-[52ch] text-base leading-relaxed text-white/75">{{ banner.text }}</p>
              }
              <a [routerLink]="banner.path" [queryParams]="banner.params" class="mt-6 inline-block rounded-lg bg-accent px-6 py-3.5 font-semibold text-white transition-colors hover:bg-accent/90">{{ banner.label }}</a>
            </div>
          }
        </div>
      </section>

      <app-footer />
    </div>
  `,
})
export class AssociesComponent implements OnInit {
  readonly freeContacts = FREE_CONTACTS_PER_MONTH;
  private readonly auth = inject(AuthService);
  private readonly showcase = inject(ShowcaseService);

  readonly entries = signal<ShowcaseEntry[]>([]);
  readonly loaded = signal(false);
  readonly tab = signal<ShowcaseTab>('talent');
  readonly tabs: Array<{ value: ShowcaseTab; label: string }> = [
    { value: 'talent', label: 'Associés' },
    { value: 'project', label: 'Projets' },
  ];

  readonly talents = computed(() => this.entries().filter(entry => entry.kind === 'talent'));
  readonly projects = computed(() => this.entries().filter(entry => entry.kind === 'project'));
  readonly visible = computed(() => (this.tab() === 'talent' ? this.talents() : this.projects()));
  // Recherche dans la vitrine, sans accents ni majuscules, sur les seuls champs publics affichés.
  readonly query = signal('');
  readonly filters = signal<Record<FilterKey, string[]>>(NO_FILTERS);
  readonly equityOnly = signal(false);

  // Filtres construits à partir des profils affichés : seules les valeurs réellement présentes sont proposées.
  readonly filterGroups = computed<FilterGroup[]>(() => {
    const entries = this.visible();
    if (this.tab() === 'talent') {
      return [
        { key: 'skills', label: 'Compétence', options: this.topSkills(entries) },
        { key: 'availability', label: 'Disponibilité', options: this.distinct(entries.map(entry => entry.availability)) },
      ].filter(group => group.options.length > 0) as FilterGroup[];
    }
    return [
      { key: 'sector', label: 'Secteur', options: this.distinct(entries.map(entry => entry.sector)) },
      { key: 'stage', label: 'Stade', options: this.distinct(entries.map(entry => entry.stage)).map(option => ({ value: option.value, label: this.stageLabel(option.value) })) },
      { key: 'skills', label: 'Compétence recherchée', options: this.topSkills(entries) },
    ].filter(group => group.options.length > 0) as FilterGroup[];
  });
  readonly activeFilterCount = computed(() =>
    Object.values(this.filters()).reduce((total, values) => total + values.length, 0) + (this.equityOnly() ? 1 : 0));

  readonly resultCountLabel = computed(() => {
    const count = this.results().length;
    return `${count} ${this.tab() === 'talent' ? 'profil' : 'projet'}${count > 1 ? 's' : ''}`;
  });

  readonly results = computed(() => {
    const words = this.normalize(this.query()).split(/\s+/).filter(Boolean);
    const filters = this.filters();
    const equityOnly = this.equityOnly();

    return this.visible().filter(entry => {
      if (filters.availability.length && !filters.availability.includes(entry.availability ?? '')) { return false; }
      if (filters.sector.length && !filters.sector.includes(entry.sector ?? '')) { return false; }
      if (filters.stage.length && !filters.stage.includes(entry.stage ?? '')) { return false; }
      if (filters.skills.length && !filters.skills.some(skill => entry.skills.includes(skill))) { return false; }
      if (equityOnly && !entry.open_to_equity) { return false; }
      if (words.length === 0) { return true; }

      const text = this.normalize([
        entry.title, entry.short_name, entry.tagline, entry.availability, entry.sector, entry.stage ? this.stageLabel(entry.stage) : '',
        ...entry.skills, ...(entry.looking_for ?? []),
      ].filter(Boolean).join(' '));
      return words.every(word => text.includes(word));
    });
  });

  // Projets : « À la une » (porteur PRO, featured), 2 à la fois sur ordinateur, 1 sur mobile ; les autres en grille.
  readonly featuredProjects = computed(() => (this.tab() === 'project' ? this.results().filter(entry => entry.featured) : []));
  readonly otherResults = computed(() => this.results().filter(entry => !(this.tab() === 'project' && entry.featured)));
  private readonly wideQuery = window.matchMedia('(min-width: 1024px)');
  private readonly wide = signal(this.wideQuery.matches);
  private readonly onWideChange = (event: MediaQueryListEvent) => this.wide.set(event.matches);
  private readonly watchWide = (() => {
    this.wideQuery.addEventListener('change', this.onWideChange);
    inject(DestroyRef).onDestroy(() => this.wideQuery.removeEventListener('change', this.onWideChange));
  })();
  readonly featuredPage = signal(0);
  private readonly perPage = computed(() => (this.wide() ? 2 : 1));
  readonly featuredPages = computed(() => Math.ceil(this.featuredProjects().length / this.perPage()));
  readonly featuredVisible = computed(() => {
    const page = Math.min(this.featuredPage(), Math.max(this.featuredPages() - 1, 0));
    return this.featuredProjects().slice(page * this.perPage(), (page + 1) * this.perPage());
  });

  moveFeatured(step: 1 | -1): void {
    const pages = this.featuredPages();
    if (pages > 1) {
      this.featuredPage.set((Math.min(this.featuredPage(), pages - 1) + step + pages) % pages);
    }
  }
  readonly steps = computed(() => this.tab() === 'talent'
    ? [
        { title: 'Présentez votre projet', detail: 'Décrivez votre idée, votre avancement et les compétences qui vous manquent' },
        { title: 'Trouvez votre complément', detail: 'Parcourez les associés disponibles et leurs compétences' },
        { title: 'Échangez directement', detail: 'Prenez contact et avancez ensemble sur votre projet' },
      ]
    : [
        { title: 'Présentez-vous', detail: 'Décrivez votre parcours, vos compétences et ce que vous cherchez' },
        { title: 'Trouvez votre projet', detail: 'Découvrez les projets qui recrutent et ce qu’ils recherchent' },
        { title: 'Échangez directement', detail: 'Prenez contact avec le porteur et avancez ensemble' },
      ]);
  readonly canBrowseFull = computed(() => this.canOpen());
  // Bannière finale : inscription pour les visiteurs, recherche complète pour les membres.
  readonly banner = computed<{ title: string; text: string | null; path: string; params: Record<string, string> | null; label: string }>(() => {
    const talentTab = this.tab() === 'talent';
    const title = talentTab ? 'Votre prochain associé est peut-être ici' : 'Votre prochain projet est peut-être ici';
    return this.isAuthenticated()
      ? { title, text: null, path: '/recherche', params: null, label: talentTab ? 'Voir tous les associés' : 'Voir tous les projets' }
      : { title, text: null, path: '/inscription', params: { profil: talentTab ? 'entrepreneur' : 'talent' }, label: 'Commencer gratuitement' };
  });
  readonly isAuthenticated = this.auth.isAuthenticated;


  private readonly route = inject(ActivatedRoute);

  async ngOnInit(): Promise<void> {
    // Recherche lancée depuis l'accueil : ?onglet=projets&q=…
    const params = this.route.snapshot.queryParamMap;
    if (params.get('onglet') === 'projets') {
      this.tab.set('project');
    }
    this.query.set(params.get('q') ?? '');
    this.entries.set(await this.showcase.list());
    this.loaded.set(true);
  }

  selectTab(tab: ShowcaseTab): void {
    if (tab !== this.tab()) {
      this.tab.set(tab);
      this.clearFilters();
    }
  }

  isSelected(key: FilterKey, value: string): boolean {
    return this.filters()[key].includes(value);
  }

  // Une valeur par filtre (pastille), vide pour tout afficher.
  setFilter(key: FilterKey, value: string): void {
    this.filters.update(filters => ({ ...filters, [key]: value ? [value] : [] }));
  }

  clearFilters(): void {
    this.filters.set(NO_FILTERS);
    this.equityOnly.set(false);
  }

  resetSearch(): void {
    this.query.set('');
    this.clearFilters();
  }

  private distinct(values: Array<string | null>): Array<{ value: string; label: string }> {
    return [...new Set(values.filter((value): value is string => !!value?.trim()))]
      .sort((a, b) => a.localeCompare(b, 'fr'))
      .map(value => ({ value, label: value }));
  }

  // Les compétences les plus fréquentes (10 au plus), pour garder un panneau lisible.
  private topSkills(entries: ShowcaseEntry[]): Array<{ value: string; label: string }> {
    const counts = new Map<string, number>();
    entries.flatMap(entry => entry.skills).forEach(skill => counts.set(skill, (counts.get(skill) ?? 0) + 1));
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .slice(0, 10)
      .map(([value]) => ({ value, label: value }));
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  // Consulter est ouvert à tout membre connecté (2026-11-17-visibilite-contact.sql) ; écrire demande un projet présenté
  // ou un profil d'associé complété, indiqué sur le profil.
  private canOpen(): boolean {
    return this.auth.isAuthenticated();
  }

  // Nom du projet ; à défaut « Projet santé », « Projet SaaS ».
  projectTitle(entry: ShowcaseEntry): string {
    if (entry.title?.trim()) {
      return entry.title.trim();
    }
    const sector = (entry.sector ?? '').trim();
    if (!sector) {
      return 'Projet';
    }
    const keepCase = sector.length > 1 && sector[1] === sector[1].toUpperCase() && sector[1] !== sector[1].toLowerCase();
    return `Projet ${keepCase ? sector : sector.charAt(0).toLowerCase() + sector.slice(1)}`;
  }

  // Pied de carte, comme sur /recherche : le premier rôle recherché, « +n » pour les autres.
  projectSearch(entry: ShowcaseEntry): string {
    const wanted = entry.looking_for?.length ? entry.looking_for : entry.skills;
    return wanted.length ? `${wanted[0]}${wanted.length > 1 ? ` +${wanted.length - 1}` : ''}` : 'Un associé';
  }

  projectMetaLine(entry: ShowcaseEntry): string {
    return [entry.sector, entry.stage ? this.stageLabel(entry.stage) : ''].filter(Boolean).join(' · ');
  }

  stageLabel(stage: string | null): string {
    return stage ? STAGE_LABELS[stage] ?? stage : 'Stade non précisé';
  }

  // Membre : profil complet. Visiteur : inscription dans le rôle complémentaire, retour sur le profil.
  profileLink(entry: ShowcaseEntry): { path: string; params: Record<string, string> | null; label: string } {
    const wantedRole = entry.kind === 'talent' ? 'entrepreneur' : 'talent';
    const label = entry.kind === 'talent' ? 'Voir le profil' : 'Voir le projet';

    if (this.canOpen()) {
      return { path: `/profil/${entry.profile_id}`, params: null, label };
    }

    return { path: '/inscription', params: { profil: wantedRole, returnUrl: `/profil/${entry.profile_id}` }, label: `${label}` };
  }
}
