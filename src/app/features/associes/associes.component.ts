import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ShowcaseEntry, ShowcaseService } from '../../core/services/showcase.service';
import { SectorIconComponent } from '../../shared/components/sector-icon/sector-icon.component';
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
  mvp: 'Premier produit (MVP)',
  growth: 'En croissance',
  established: 'Établi',
};

// Vitrine publique « Trouver un associé ». Profils anonymisés, affichés seulement avec l'accord des membres
// (supabase/2026-10-27-vitrine-associes.sql). Le profil complet et le contact demandent un compte.
@Component({
  selector: 'app-associes',
  standalone: true,
  imports: [RouterLink, FooterComponent, SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary">
      <section class="relative overflow-hidden bg-primary px-4 pb-14 pt-28 text-white sm:px-6 lg:px-8 lg:pb-16 lg:pt-36">
        <div class="relative mx-auto grid max-w-[78rem] items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <h1 class="max-w-[18ch] text-[2.4rem] leading-[1.08] sm:text-[3.25rem]">Trouvez l'associé qui complète votre projet</h1>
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
          <h2 id="showcase-title" class="sr-only">Profils</h2>
          <div class="flex flex-wrap items-center gap-4">
            <div class="flex gap-2" role="tablist" aria-label="Type de profil">
              @for (option of tabs; track option.value) {
                <button type="button" role="tab" [attr.aria-selected]="tab() === option.value" (click)="selectTab(option.value)" class="rounded-full px-5 py-2.5 font-semibold transition-colors" [class]="tab() === option.value ? 'bg-primary text-white' : 'bg-white text-primary ring-1 ring-border hover:text-accent'">
                  {{ option.label }}
                </button>
              }
            </div>
          </div>

          <!-- Barre de recherche et filtres : uniquement sur les informations déjà affichées (aucun lieu, aucun nom). -->
          <div class="relative mt-5 flex gap-3" role="search" #filterZone>
            <div class="relative min-w-0 flex-1">
              <label for="associes-search" class="sr-only">{{ tab() === 'talent' ? 'Rechercher un métier, une compétence' : 'Rechercher un secteur, une compétence recherchée' }}</label>
              <svg class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-primary/70" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
              <input id="associes-search" type="search" [value]="query()" (input)="query.set($any($event.target).value)"
                     [placeholder]="tab() === 'talent' ? 'Un métier, une compétence…' : 'Un secteur, une compétence recherchée…'"
                     class="h-14 w-full rounded-xl border border-border bg-white pl-12 pr-4 text-base shadow-sm outline-none transition-colors focus:border-accent">
            </div>
            <button type="button" (click)="filtersOpen.set(!filtersOpen())" [attr.aria-expanded]="filtersOpen()" aria-controls="associes-filters"
                    class="flex h-14 flex-shrink-0 items-center gap-2 rounded-xl border bg-white px-4 font-semibold text-primary shadow-sm transition-colors hover:border-accent sm:px-5"
                    [class]="filtersOpen() || activeFilterCount() > 0 ? 'border-accent' : 'border-border'">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>
              <span class="max-sm:sr-only">Filtres</span>
              @if (activeFilterCount() > 0) {
                <span class="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs text-white">{{ activeFilterCount() }}<span class="sr-only"> actifs</span></span>
              }
              <svg class="max-sm:hidden transition-transform" [class.rotate-180]="filtersOpen()" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>

            @if (filtersOpen()) {
              <div id="associes-filters" class="absolute right-0 top-full z-20 mt-2 w-full rounded-2xl bg-white p-5 shadow-xl ring-1 ring-border sm:w-[26rem]">
                @for (group of filterGroups(); track group.key) {
                  <fieldset class="mb-5 last:mb-0">
                    <legend class="mb-2 text-sm font-semibold text-primary">{{ group.label }}</legend>
                    <div class="flex flex-wrap gap-2">
                      @for (option of group.options; track option.value) {
                        <button type="button" (click)="toggleFilter(group.key, option.value)" [attr.aria-pressed]="isSelected(group.key, option.value)"
                                class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors"
                                [class]="isSelected(group.key, option.value) ? 'bg-primary text-white' : 'bg-secondary text-foreground hover:bg-accent/10'">
                          {{ option.label }}
                        </button>
                      }
                    </div>
                  </fieldset>
                }
                @if (tab() === 'project') {
                  <label class="mt-1 flex cursor-pointer items-center gap-3 text-sm font-medium text-foreground">
                    <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="equityOnly()" (change)="equityOnly.set($any($event.target).checked)">
                    Ouvert à un associé au capital
                  </label>
                }
                <div class="mt-5 flex items-center justify-between border-t border-border pt-4">
                  <button type="button" (click)="clearFilters()" class="text-sm font-semibold text-muted-foreground hover:text-primary" [disabled]="activeFilterCount() === 0">Réinitialiser</button>
                  <button type="button" (click)="filtersOpen.set(false)" class="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent/90">
                    Voir {{ results().length }} résultat{{ results().length > 1 ? 's' : '' }}
                  </button>
                </div>
              </div>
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
            @if (isFiltering()) {
              <p class="mt-5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground" role="status">
                {{ results().length }} résultat{{ results().length > 1 ? 's' : '' }}{{ query().trim() ? ' pour « ' + query().trim() + ' »' : '' }}
                <button type="button" (click)="resetSearch()" class="font-semibold text-accent hover:underline">Tout effacer</button>
              </p>
            }
            <ul class="grid gap-6 md:auto-rows-fr md:grid-cols-2 xl:grid-cols-3" [class]="isFiltering() ? 'mt-3' : 'mt-8'">
              @for (entry of results(); track entry.profile_id + entry.kind) {
                <!-- Toute la carte est cliquable : le lien « Voir le profil ↗ » s'étend sur la carte (clavier compris). -->
                <li class="group relative flex flex-col rounded-2xl bg-white p-5 shadow-md ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-accent"
                    [class]="profileLink(entry).path ? 'hover:shadow-lg hover:ring-accent/50' : ''">
                  @if (entry.kind === 'project') {
                  <!-- Carte de projet : secteur, avancement, qui il recherche (sans nom ni description, vitrine anonyme). -->
                  <app-sector-icon [sector]="entry.sector" />
                  <p class="mt-5 text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">{{ entry.sector || 'Projet' }}@if (entry.stage) { · {{ stageLabel(entry.stage) }}}</p>
                  <!-- Vitrine anonyme : le besoin du projet sert de titre. -->
                  <p class="mt-2 text-sm text-muted-foreground">Cherche</p>
                  <h3 class="text-2xl font-bold leading-tight text-primary transition-colors group-hover:text-accent">{{ projectWanted(entry)[0] }}</h3>
                  @if (entry.open_to_equity || entry.nda_required) {
                    <p class="mt-2 text-sm text-muted-foreground">
                      {{ entry.open_to_equity ? 'Ouvert à un associé au capital' : '' }}{{ entry.open_to_equity && entry.nda_required ? ' · ' : '' }}{{ entry.nda_required ? 'Détails sous engagement de confidentialité' : '' }}
                    </p>
                  }
                  <div class="mt-auto pt-5">
                    <div class="flex items-end justify-between gap-4 border-t border-border pt-4">
                      <div class="min-w-0">
                        @if (projectWanted(entry).length > 1) {
                          <p class="text-sm text-muted-foreground">Aussi</p>
                          <p class="mt-0.5 font-bold leading-snug text-primary">{{ projectWanted(entry).slice(1).join(' · ') }}</p>
                        } @else {
                          <p class="font-semibold text-accent">{{ profileLink(entry).label }}</p>
                        }
                      </div>
                      @if (profileLink(entry).path) {
                        <a [routerLink]="profileLink(entry).path" [queryParams]="profileLink(entry).params" [attr.aria-label]="profileLink(entry).label"
                           class="mb-1 flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-2xl after:content-[''] group-hover:translate-x-1">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                        </a>
                      }
                    </div>
                  </div>
                  } @else {
                  <div class="flex items-start gap-4">
                    <span class="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-secondary text-primary/60" aria-hidden="true">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
                    </span>
                    <div class="min-w-0">
                      <h3 class="text-lg font-bold leading-snug text-primary transition-colors group-hover:text-accent">{{ entry.title || 'Associé' }}</h3>
                      @if (entry.availability) {
                        <p class="mt-1 inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-800">{{ entry.availability }}</p>
                      }
                    </div>
                  </div>

                  @if (entry.skills.length > 0) {
                    <ul class="mt-3 flex flex-wrap gap-2" aria-label="Compétences">
                      @for (skill of entry.skills.slice(0, 6); track skill) {
                        <li class="rounded-lg bg-secondary px-3 py-1 text-sm font-medium text-foreground">{{ skill }}</li>
                      }
                    </ul>
                  }

                  <div class="mt-auto flex justify-end pt-4">
                    @if (profileLink(entry).path) {
                      <a [routerLink]="profileLink(entry).path" [queryParams]="profileLink(entry).params"
                         class="text-sm font-semibold text-accent outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']">
                        {{ profileLink(entry).label }}&nbsp;<span aria-hidden="true">↗</span>
                      </a>
                    } @else {
                      <p class="text-sm text-muted-foreground">{{ profileLink(entry).label }}</p>
                    }
                  </div>
                  }
                </li>
              }
            </ul>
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
    { value: 'talent', label: 'Associés disponibles' },
    { value: 'project', label: 'Projets qui recrutent' },
  ];

  readonly talents = computed(() => this.entries().filter(entry => entry.kind === 'talent'));
  readonly projects = computed(() => this.entries().filter(entry => entry.kind === 'project'));
  readonly visible = computed(() => (this.tab() === 'talent' ? this.talents() : this.projects()));
  // Recherche dans la vitrine, sans accents ni majuscules, sur les seuls champs publics affichés.
  readonly query = signal('');
  readonly filters = signal<Record<FilterKey, string[]>>(NO_FILTERS);
  readonly equityOnly = signal(false);
  readonly filtersOpen = signal(false);
  private readonly filterZone = viewChild<ElementRef<HTMLElement>>('filterZone');

  // Filtres construits à partir des profils affichés : seules les valeurs réellement présentes sont proposées.
  readonly filterGroups = computed<FilterGroup[]>(() => {
    const entries = this.visible();
    if (this.tab() === 'talent') {
      return [
        { key: 'availability', label: 'Disponibilité', options: this.distinct(entries.map(entry => entry.availability)) },
        { key: 'skills', label: 'Compétences', options: this.topSkills(entries) },
      ].filter(group => group.options.length > 0) as FilterGroup[];
    }
    return [
      { key: 'sector', label: 'Secteur', options: this.distinct(entries.map(entry => entry.sector)) },
      { key: 'stage', label: 'Stade', options: this.distinct(entries.map(entry => entry.stage)).map(option => ({ value: option.value, label: this.stageLabel(option.value) })) },
      { key: 'skills', label: 'Compétences recherchées', options: this.topSkills(entries) },
    ].filter(group => group.options.length > 0) as FilterGroup[];
  });
  readonly activeFilterCount = computed(() =>
    Object.values(this.filters()).reduce((total, values) => total + values.length, 0) + (this.equityOnly() ? 1 : 0));
  readonly isFiltering = computed(() => !!this.query().trim() || this.activeFilterCount() > 0);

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
        entry.title, entry.availability, entry.sector, entry.stage ? this.stageLabel(entry.stage) : '',
        ...entry.skills, ...(entry.looking_for ?? []),
      ].filter(Boolean).join(' '));
      return words.every(word => text.includes(word));
    });
  });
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


  async ngOnInit(): Promise<void> {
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

  toggleFilter(key: FilterKey, value: string): void {
    this.filters.update(filters => ({
      ...filters,
      [key]: filters[key].includes(value) ? filters[key].filter(item => item !== value) : [...filters[key], value],
    }));
  }

  clearFilters(): void {
    this.filters.set(NO_FILTERS);
    this.equityOnly.set(false);
  }

  resetSearch(): void {
    this.query.set('');
    this.clearFilters();
  }

  // Le panneau des filtres se ferme au clic ailleurs et avec Échap.
  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: MouseEvent): void {
    const zone = this.filterZone()?.nativeElement;
    if (this.filtersOpen() && zone && !zone.contains(event.target as Node)) {
      this.filtersOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void {
    this.filtersOpen.set(false);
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

  // Carte de projet : profils recherchés, sinon compétences recherchées ; le premier sert de titre, 3 au plus.
  projectWanted(entry: ShowcaseEntry): string[] {
    const wanted = entry.looking_for?.length ? entry.looking_for : entry.skills;
    return wanted.length ? wanted.slice(0, 3) : ['Un associé'];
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
