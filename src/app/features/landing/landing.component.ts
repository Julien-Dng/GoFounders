import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MaListingData } from '../../core/data/mock-platform.data';
import { ShowcaseEntry, ShowcaseService } from '../../core/services/showcase.service';
import { FEATURES } from '../../core/config/features';
import { OFFER_PRICES } from '../../core/config/offers';
import { MaService } from '../../core/services/ma.service';
import { AuthService } from '../../core/services/auth.service';
import { NavStateService } from '../../core/services/nav-state.service';
import { usesTeamMarketplace } from '../../core/models/user.model';
import { FooterComponent } from '../../shared/components/footer/footer.component';
import { ListingCardComponent } from '../../shared/components/listing-card/listing-card.component';
import { ShowcaseTalentComponent } from '../../shared/components/showcase-talent/showcase-talent.component';
import { ExampleMemberCardComponent } from '../../shared/components/example-member-card/example-member-card.component';
import { EXAMPLE_ASSOCIATES, EXAMPLE_LISTINGS, EXAMPLE_PROJECTS, showExamples } from '../../core/data/examples.data';
import { SectorIconComponent } from '../../shared/components/sector-icon/sector-icon.component';

// Accueil, maquette V3 : haut de page foncé avec recherche, « À la une » à onglets, puis associés, cession et prix.
// Vraies fiches d'abord, complétées au lancement par des exemples signalés « Exemple » (data/examples.data.ts) : pictogramme du secteur pour les entreprises, photo pour les associés, logo pour les projets.
type HomeTab = 'entreprises' | 'associes' | 'projets';

const STAGE_LABELS: Record<string, string> = {
  idea: 'Idée',
  mvp: 'Prototype',
  growth: 'Produit lancé',
  established: 'Activité en croissance',
};

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [RouterLink, FooterComponent, ListingCardComponent, ShowcaseTalentComponent, SectorIconComponent, ExampleMemberCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-white">
      <!-- Haut de page : titre, recherche (entreprises, associés ou projets), deux raccourcis ; photo à droite. -->
      <section class="bg-primary px-4 pb-12 pt-24 text-white sm:px-6 sm:pb-14 sm:pt-28 lg:px-8 lg:pb-16 lg:pt-32" aria-labelledby="hero-title">
        <div class="mx-auto grid max-w-[78rem] grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div class="min-w-0">
            <h1 id="hero-title" class="text-[length:calc(2.5rem*var(--text-scale,1)*var(--title-scale,1))] leading-[1.06] text-white sm:text-[length:calc(3.5rem*var(--text-scale,1)*var(--title-scale,1))] lg:text-[length:calc(4.1rem*var(--text-scale,1)*var(--title-scale,1))]">
              Entreprenez avec <span class="title-accent block">les bonnes personnes</span>
            </h1>
            <p class="mt-5 max-w-[34rem] text-lg leading-relaxed text-white/75">{{ heroText }}</p>

            <div class="mt-7 flex w-full max-w-[34rem] items-center gap-1 rounded-xl bg-white p-1.5 text-primary shadow-lg" role="search">
              @if (showAssociates) {
                <label for="hero-kind" class="sr-only">Que cherchez-vous ?</label>
                <select id="hero-kind" (change)="heroKind.set($any($event.target).value)"
                        class="w-[9.75rem] flex-shrink-0 sm:w-[10rem] cursor-pointer rounded-lg border-0 border-r border-border bg-transparent py-2.5 pl-3 text-sm font-semibold text-primary outline-none">
                  <option value="entreprises" [selected]="heroKind() === 'entreprises'">Entreprises</option>
                  <option value="associes" [selected]="heroKind() === 'associes'">Associés</option>
                  <option value="projets" [selected]="heroKind() === 'projets'">Projets</option>
                </select>
              }
              <label for="hero-query" class="sr-only">Mots-clés</label>
              <input id="hero-query" type="search" [value]="heroQuery()" (input)="heroQuery.set($any($event.target).value)" (keydown.enter)="search()"
                     [placeholder]="heroPlaceholder()"
                     class="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base text-primary outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden">
              <button type="button" (click)="search()" aria-label="Rechercher"
                      class="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-accent text-white transition-colors hover:bg-[#173bc3]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              </button>
            </div>

            <div class="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold text-white/85">
              <!-- Compte pro : sa fiche et l'annuaire, plutôt que vendre ou présenter un projet. -->
              @if (isPro()) {
                <a routerLink="/profil/modifier" class="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>
                  Ma fiche
                </a>
                @if (showPros) {
                <a routerLink="/pros" class="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  L’annuaire des pros
                </a>
                }
              } @else {
                <a [routerLink]="sellHref()" class="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5 5 4h14l2 5.5"/><path d="M4 9.5V20h16V9.5"/><path d="M3 9.5h18"/><path d="M10 20v-5h4v5"/></svg>
                  {{ hasListing() ? 'Mes annonces' : 'Vendre mon entreprise' }}
                </a>
                @if (showAssociates) {
                  <a [routerLink]="projectHref()" [queryParams]="projectParams()" class="inline-flex items-center gap-2 transition-colors hover:text-white">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    {{ hasProject() ? 'Mon projet' : 'Présenter mon projet' }}
                  </a>
                } @else {
                  <a routerLink="/estimation" class="inline-flex items-center gap-2 transition-colors hover:text-white">Estimer sa valeur</a>
                }
              }
            </div>
          </div>

          <div class="relative">
            <img src="/assets/images/v3/partners.webp" alt="Deux associés travaillent ensemble devant un ordinateur" width="1333" height="1000"
                 class="aspect-[4/3] w-full rounded-[1.75rem] rounded-br-[5rem] object-cover lg:aspect-[5/4]" fetchpriority="high">
            <!-- Décor (V8) : filet bleu décalé autour du coin arrondi et boucle vert d'eau qui en déborde. -->
            <span class="pointer-events-none absolute -bottom-3 -right-3 h-2/3 w-2/3 rounded-br-[5.75rem] border-b border-r border-[#3B5BDB]/60 sm:-bottom-4 sm:-right-4" aria-hidden="true"></span>
            <svg class="pointer-events-none absolute -bottom-6 right-[-0.5rem] h-28 w-44 text-[#8EDCC4] sm:-bottom-8 sm:right-[-2rem] sm:h-36 sm:w-56" viewBox="0 0 220 140" fill="none" aria-hidden="true">
              <path d="M4 112c40 24 110 18 150-30 22-27 32-62 26-74-8-16-34 2-40 34-6 33 14 52 42 52 14 0 28-3 34-5" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
        </div>
      </section>

      <!-- À la une : entreprises (pictogramme du secteur), associés (photo) et projets (logo), trois cartes. -->
      <section class="px-4 py-12 sm:px-6 sm:py-16 lg:px-8" aria-labelledby="featured-title">
        <div class="mx-auto max-w-[78rem]">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-4 max-sm:w-full sm:gap-6">
              <h2 id="featured-title" class="text-3xl text-primary sm:text-4xl">À la une</h2>
              @if (showAssociates) {
                <div class="inline-flex rounded-xl bg-secondary p-1 max-sm:flex max-sm:w-full" role="tablist" aria-label="Type de contenu">
                  @for (option of tabs; track option.value) {
                    <button type="button" role="tab" [attr.aria-selected]="tab() === option.value" (click)="tab.set(option.value)"
                            class="rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors max-sm:flex-1 max-sm:py-2 sm:px-4"
                            [class]="tab() === option.value ? 'bg-white text-accent shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-primary'">{{ option.label }}</button>
                  }
                </div>
              }
            </div>
            <a [routerLink]="tabLink().path" [queryParams]="tabLink().params" class="text-sm font-semibold text-accent hover:underline">{{ tabLink().label }}</a>
          </div>

          @switch (tab()) {
            @case ('entreprises') {
              @if (latestListings().length + exampleListings().length > 0) {
                <ul class="scrollbar-none -mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3" aria-label="À la une">
                  @for (listing of latestListings(); track listing.id) {
                    <li class="w-[85%] flex-shrink-0 snap-start sm:w-auto flex"><app-listing-card class="w-full" [listing]="listing" [showFeatured]="true" /></li>
                  }
                  @for (listing of exampleListings(); track listing.id) {
                    <li class="w-[85%] flex-shrink-0 snap-start sm:w-auto flex"><app-listing-card class="w-full" [listing]="listing" /></li>
                  }
                </ul>
              } @else {
                <p class="mt-8 rounded-2xl bg-secondary px-6 py-10 text-center text-muted-foreground">Les premières entreprises arrivent</p>
              }
            }
            @case ('associes') {
              @if (talents().length + exampleTalents().length > 0) {
                <ul class="scrollbar-none -mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3" aria-label="À la une">
                  @for (entry of talents(); track entry.profile_id) {
                    <li class="w-[85%] flex-shrink-0 snap-start sm:w-auto group relative rounded-[1.125rem] bg-white p-5 ring-1 ring-border transition-shadow hover:shadow-lg">
                      <app-showcase-talent [title]="entry.title" [name]="entry.short_name" [availability]="entry.availability" [skills]="entry.skills" [photo]="entry.photo_url">
                        <a [routerLink]="entryLink(entry).path" [queryParams]="entryLink(entry).params" [attr.aria-label]="'Voir le profil' + (entry.title ? ' : ' + entry.title : '')"
                           class="flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-[1.125rem] after:content-[''] group-hover:translate-x-1">
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                        </a>
                      </app-showcase-talent>
                    </li>
                  }
                  @for (entry of exampleTalents(); track entry.profile_id) {
                    <li class="w-[85%] flex-shrink-0 snap-start sm:w-auto"><app-example-member-card [entry]="entry" /></li>
                  }
                </ul>
              } @else {
                <p class="mt-8 rounded-2xl bg-secondary px-6 py-10 text-center text-muted-foreground">Les premiers associés arrivent</p>
              }
            }
            @case ('projets') {
              @if (projects().length + exampleProjects().length > 0) {
                <ul class="scrollbar-none -mx-4 mt-8 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3" aria-label="À la une">
                  @for (entry of projects(); track entry.profile_id) {
                    <li class="w-[85%] flex-shrink-0 snap-start sm:w-auto group relative flex flex-col rounded-[1.125rem] bg-white p-5 ring-1 ring-border transition-shadow hover:shadow-lg">
                      <div class="mb-3 flex items-start gap-3">
                        <app-sector-icon class="!h-11 !w-11 !rounded-xl" [sector]="entry.sector ?? ''" [logo]="entry.photo_url" />
                        <div class="min-w-0">
                          <h3 class="line-clamp-1 text-lg font-bold leading-snug text-primary transition-colors group-hover:text-accent">{{ entry.title || 'Projet' }}</h3>
                          <p class="mt-1 text-sm text-muted-foreground">{{ projectMeta(entry) }}</p>
                        </div>
                      </div>
                      @if (entry.featured) {
                        <span class="mb-2 self-start rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-white">En vedette</span>
                      }
                      @if (entry.tagline) {
                        <p class="mb-4 line-clamp-2 text-foreground/80">{{ entry.tagline }}</p>
                      }
                      <div class="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
                        <p class="min-w-0 truncate font-semibold text-accent"><span class="sr-only">Recherche : </span>{{ projectNeed(entry) }}</p>
                        <a [routerLink]="entryLink(entry).path" [queryParams]="entryLink(entry).params" [attr.aria-label]="'Voir le projet : ' + (entry.title || 'projet')"
                           class="flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-[1.125rem] after:content-[''] group-hover:translate-x-1">
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                        </a>
                      </div>
                    </li>
                  }
                  @for (entry of exampleProjects(); track entry.profile_id) {
                    <li class="w-[85%] flex-shrink-0 snap-start sm:w-auto"><app-example-member-card [entry]="entry" /></li>
                  }
                </ul>
              } @else {
                <p class="mt-8 rounded-2xl bg-secondary px-6 py-10 text-center text-muted-foreground">Les premiers projets arrivent</p>
              }
            }
          }
          @if (exampleNote()) {
            <p class="mt-5 text-muted-foreground">{{ exampleNote() }}</p>
          }
        </div>
      </section>

      @if (showAssociates) {
        <!-- Associés : photo d'équipe à gauche, accroche à droite. -->
        <section class="bg-secondary px-4 py-12 sm:px-6 sm:py-16 lg:px-8" aria-labelledby="team-title">
          <div class="mx-auto grid max-w-[78rem] grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <img src="/assets/images/v3/team.webp" alt="Une équipe échange autour d'une table" width="1400" height="933" loading="lazy"
                 class="aspect-[3/2] w-full rounded-[1.75rem] rounded-bl-[5rem] object-cover">
            <div>
              <h2 id="team-title" class="text-3xl text-primary sm:text-4xl">Trouvez la personne qui complète votre équipe</h2>
              <p class="mt-4 max-w-[32rem] text-lg leading-relaxed text-muted-foreground">Un associé peut apporter ses compétences, un financement, ou les deux. Présentez les rôles à pourvoir dans votre projet ou rejoignez une équipe qui se lance</p>
              <div class="mt-7 flex flex-col items-stretch gap-3 text-center sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:text-left">
                <a [routerLink]="associatesHref()" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">Trouver un associé</a>
                <a [routerLink]="associatesHref()" [queryParams]="{ onglet: 'projets' }" class="text-sm font-semibold text-accent hover:underline">Voir les projets</a>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- Trois repères (V8), seulement ce qui existe sur la plateforme. -->
      <section class="px-4 py-12 sm:px-6 sm:py-14 lg:px-8" aria-label="Ce qu'il faut savoir">
        <ul class="mx-auto grid max-w-[78rem] gap-8 sm:grid-cols-3">
          @for (point of trustPoints; track point.title) {
            <li class="flex gap-3">
              <span class="mt-0.5 flex-shrink-0 text-accent" aria-hidden="true">
                @switch (point.icon) {
                  @case ('file') { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/></svg> }
                  @case ('shield') { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg> }
                  @default { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg> }
                }
              </span>
              <div>
                <p class="font-semibold text-primary">{{ point.title }}</p>
                <p class="mt-1 max-w-[30ch] text-sm leading-relaxed text-muted-foreground">{{ point.text }}</p>
              </div>
            </li>
          }
        </ul>
      </section>

      <!-- Bandeau cédant (V8) : photo assombrie, accroche, estimation et dépôt d'annonce. -->
      <section class="px-4 pb-14 sm:px-6 sm:pb-20 lg:px-8" aria-labelledby="seller-banner-title">
        <div class="relative mx-auto flex max-w-[78rem] flex-col items-start justify-between gap-6 overflow-hidden rounded-[1.25rem] bg-primary px-5 py-8 text-white sm:px-10 sm:py-11 lg:flex-row lg:items-center lg:gap-8 lg:px-12">
          <img src="/assets/images/v3/advice.webp" alt="" width="1400" height="933" loading="lazy" aria-hidden="true"
               class="absolute inset-0 h-full w-full object-cover object-[50%_57%]">
          <span class="absolute inset-0 bg-[linear-gradient(100deg,rgba(8,21,39,0.91),rgba(12,27,48,0.81))]" aria-hidden="true"></span>
          <div class="relative max-w-[37rem]">
            <h2 id="seller-banner-title" class="text-[length:calc(1.75rem*var(--text-scale,1)*var(--title-scale,1))] leading-tight text-white sm:text-[length:calc(2.1rem*var(--text-scale,1)*var(--title-scale,1))]">Vous pensez à passer la main ?</h2>
            <p class="mt-3 text-lg leading-relaxed text-[#e2e8f4]">Estimez gratuitement la valeur de votre entreprise ou publiez votre annonce sans commission</p>
          </div>
          <div class="relative grid w-full flex-shrink-0 grid-cols-1 gap-3 sm:flex sm:w-auto sm:items-center">
            <a routerLink="/estimation" class="rounded-[11px] border border-white/45 bg-[#091628]/20 px-4 py-2 text-center font-semibold text-white transition-colors hover:border-white hover:bg-white/10 text-sm">Estimer mon entreprise</a>
            <a [routerLink]="sellHref()" class="rounded-[11px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">{{ hasListing() ? 'Voir mes annonces' : 'Déposer mon annonce' }}</a>
          </div>
        </div>
      </section>

      <app-footer />
    </div>
  `
})
export class LandingComponent implements OnInit {
  private readonly maService = inject(MaService);
  private readonly auth = inject(AuthService);
  private readonly navState = inject(NavStateService);
  private readonly showcaseService = inject(ShowcaseService);
  private readonly router = inject(Router);

  readonly showAssociates = FEATURES.associates;
  readonly showPros = FEATURES.pros;
  readonly heroText = FEATURES.associates
    ? 'Trouvez une entreprise à reprendre, un associé pour votre projet ou une équipe à rejoindre'
    : 'Trouvez une entreprise à reprendre, ou confiez la vôtre à un repreneur';
  readonly trustPoints = [
    { icon: 'file', title: `${OFFER_PRICES.INTRO.label} par dossier`, text: 'Consultez les chiffres complets et écrivez au cédant' },
    { icon: 'shield', title: 'Confidentialité', text: 'Le cédant choisit entre accès direct et accord préalable' },
    FEATURES.pros
      ? { icon: 'chat', title: 'Accompagnement', text: 'Des experts-comptables et des avocats dans l’annuaire' }
      : { icon: 'chat', title: 'Publication gratuite', text: 'Aucune commission sur la vente' },
  ];

  readonly tabs: Array<{ value: HomeTab; label: string }> = [
    { value: 'entreprises', label: 'Entreprises' },
    { value: 'associes', label: 'Associés' },
    { value: 'projets', label: 'Projets' },
  ];
  readonly tab = signal<HomeTab>('entreprises');
  readonly heroKind = signal<HomeTab>('entreprises');
  readonly heroQuery = signal('');

  private readonly listings = signal<MaListingData[]>([]);
  private readonly showcase = signal<ShowcaseEntry[]>([]);

  // Trois annonces : en vedette d'abord, puis les plus récentes.
  readonly latestListings = computed(() =>
    [...this.listings()].sort((a, b) => Number(b.featured ?? false) - Number(a.featured ?? false)).slice(0, 3)
  );
  readonly talents = computed(() => this.showcase().filter(entry => entry.kind === 'talent').slice(0, 3));
  readonly projects = computed(() => {
    const all = this.showcase().filter(entry => entry.kind === 'project');
    return [...all].sort((a, b) => Number(b.featured ?? false) - Number(a.featured ?? false)).slice(0, 3);
  });

  // Lancement : exemples pour compléter les trois cartes, une fois les vraies fiches chargées et si elles sont peu nombreuses.
  private readonly listingsLoaded = signal(false);
  private readonly showcaseLoaded = signal(false);
  readonly exampleListings = computed(() =>
    this.listingsLoaded() && showExamples(this.listings().length) ? EXAMPLE_LISTINGS.slice(0, 3 - this.latestListings().length) : []);
  readonly exampleTalents = computed(() =>
    this.showcaseLoaded() && showExamples(this.showcase().filter(entry => entry.kind === 'talent').length) ? EXAMPLE_ASSOCIATES.slice(0, 3 - this.talents().length) : []);
  readonly exampleProjects = computed(() =>
    this.showcaseLoaded() && showExamples(this.showcase().filter(entry => entry.kind === 'project').length) ? EXAMPLE_PROJECTS.slice(0, 3 - this.projects().length) : []);
  readonly exampleNote = computed(() => {
    switch (this.tab()) {
      case 'associes': return this.exampleTalents().length > 0 ? 'Foundeel vient d’ouvrir : les fiches « Exemple » sont des profils types, qui ne correspondent à personne' : '';
      case 'projets': return this.exampleProjects().length > 0 ? 'Foundeel vient d’ouvrir : les fiches « Exemple » sont des projets fictifs, pour montrer comment présenter le vôtre' : '';
      default: return this.exampleListings().length > 0 ? 'Foundeel vient d’ouvrir : les fiches « Exemple » sont fictives. Déposez l’une des premières annonces, c’est gratuit' : '';
    }
  });

  // Porteurs de projet et associés connectés : recherche complète ; les autres : vitrine publique.
  readonly associatesHref = computed(() => (usesTeamMarketplace(this.auth.currentUser()) ? '/recherche' : '/associes'));
  // Membre qui a déjà une annonce ou un projet : on le ramène à ce qu'il a commencé.
  readonly hasListing = computed(() => this.auth.isAuthenticated() && this.navState.flags().listing);
  readonly hasProject = computed(() => this.auth.isAuthenticated() && this.navState.flags().project);
  readonly isPro = computed(() => this.auth.currentUser()?.profileType === 'pro');
  readonly sellHref = computed(() => (this.hasListing() ? '/ma/mes-annonces' : '/ma/deposer'));
  readonly projectHref = computed(() => (this.auth.isAuthenticated() ? '/mon-projet' : '/inscription'));
  readonly projectParams = computed(() => (this.auth.isAuthenticated() ? null : { profil: 'entrepreneur' }));

  readonly heroPlaceholder = computed(() => {
    switch (this.heroKind()) {
      case 'associes': return 'Compétence, métier…';
      case 'projets': return 'Secteur, rôle…';
      default: return 'Activité, région…';
    }
  });

  readonly tabLink = computed<{ path: string; params: Record<string, string> | null; label: string }>(() => {
    switch (this.tab()) {
      case 'associes': return { path: this.associatesHref(), params: null, label: 'Tous les associés' };
      case 'projets': return { path: this.associatesHref(), params: { onglet: 'projets' }, label: 'Tous les projets' };
      default: return { path: '/ma', params: null, label: 'Toutes les entreprises' };
    }
  });

  ngOnInit(): void {
    void this.loadListings();
    if (FEATURES.associates) {
      void this.loadShowcase();
    }
  }

  search(): void {
    const q = this.heroQuery().trim();
    const kind = this.showAssociates ? this.heroKind() : 'entreprises';
    if (kind === 'entreprises') {
      void this.router.navigate(['/ma'], { queryParams: q ? { q } : {} });
      return;
    }
    const params: Record<string, string> = {};
    if (kind === 'projets') {
      params['onglet'] = 'projets';
    }
    if (q) {
      params['q'] = q;
    }
    void this.router.navigate([this.associatesHref()], { queryParams: params });
  }

  projectMeta(entry: ShowcaseEntry): string {
    const stage = entry.stage ? STAGE_LABELS[entry.stage] ?? entry.stage : '';
    return [entry.sector, stage].filter(Boolean).join(' · ');
  }

  // Premier rôle recherché « +n », comme sur /recherche et /associes.
  projectNeed(entry: ShowcaseEntry): string {
    const roles = (entry.looking_for ?? []).filter(Boolean);
    if (roles.length === 0) {
      return entry.skills[0] ?? 'Associé recherché';
    }
    return roles.length > 1 ? `${roles[0]} +${roles.length - 1}` : roles[0];
  }

  // Membre connecté : la fiche ; visiteur : inscription, puis retour sur la fiche.
  entryLink(entry: ShowcaseEntry): { path: string; params: Record<string, string> | null } {
    if (this.auth.isAuthenticated()) {
      return { path: `/profil/${entry.profile_id}`, params: null };
    }
    return { path: '/inscription', params: { profil: entry.kind === 'talent' ? 'entrepreneur' : 'talent', returnUrl: `/profil/${entry.profile_id}` } };
  }

  private async loadShowcase(): Promise<void> {
    this.showcase.set(await this.showcaseService.list());
    this.showcaseLoaded.set(true);
  }

  private async loadListings(): Promise<void> {
    this.listings.set(await this.maService.getListingCards());
    this.listingsLoaded.set(true);
  }
}
