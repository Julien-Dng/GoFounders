import { SECTORS } from '../../core/config/sectors';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  OnDestroy,
  QueryList,
  ViewChildren,
  computed,
  inject,
  signal
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FavoriteButtonComponent } from '../../shared/components/favorite-button/favorite-button.component';
import { StickyBarDirective } from '../../shared/directives/sticky-bar.directive';
import { SectorIconComponent } from '../../shared/components/sector-icon/sector-icon.component';
import { associateRoleLabel } from '../../core/config/associate-details';
import { SKILL_DOMAINS, matchesSkillDomain } from '../../core/config/skill-domains';
import { PROJECT_STAGES } from '../../core/config/project-details';
import { Subscription } from 'rxjs';
import { ExamplesSectionComponent } from '../../shared/components/examples-section/examples-section.component';
import { EXAMPLE_ENTRIES, showExamples } from '../../core/data/examples.data';
import { MarketplaceProfile } from '../../core/data/mock-platform.data';
import { ProfileType, MATCH_REASONS_UPSELL, canSeeMatchReasons, canUseAdvancedSearch, hasUsage, associateHighlights, profileTabsFor, shortDisplayName } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { MatchingService } from '../../core/services/matching.service';
import { ProjectService } from '../../core/services/project.service';

type SearchProfileType = ProfileType;

@Component({
  selector: 'app-recherche',
  standalone: true,
  imports: [NgClass, NgTemplateOutlet, RouterLink, FavoriteButtonComponent, SectorIconComponent, StickyBarDirective, ExamplesSectionComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-white pb-16 pt-16 sm:pt-20">
      <!-- En-tête : titre de l'onglet, onglets et filtres principaux (appliqués aussitôt) ; les autres sous « Plus de filtres ». -->
      <div class="bg-secondary px-4 pb-1 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <div class="mx-auto max-w-[78rem]">
          <h1 class="text-2xl font-semibold text-primary sm:text-4xl">{{ visibleProfileType() === 'talent' ? 'Associés disponibles' : 'Projets qui recrutent' }}</h1>
          <p class="mt-2 text-muted-foreground sm:text-lg">{{ visibleProfileType() === 'talent' ? 'Des profils complémentaires pour lancer votre projet' : 'Un projet à rejoindre, une équipe à construire' }}</p>

          <div class="mt-5 flex gap-6 border-b border-border" role="tablist" aria-label="Que cherchez-vous ?">
            <button type="button" role="tab" [attr.aria-selected]="visibleProfileType() === 'talent'" (click)="showSide('talent')"
                    class="-mb-px border-b-2 px-0.5 pb-3 pt-1 text-base font-semibold transition-colors"
                    [ngClass]="visibleProfileType() === 'talent' ? 'border-accent text-accent' : 'border-transparent text-muted-foreground hover:text-primary'">Associés</button>
            <button type="button" role="tab" [attr.aria-selected]="visibleProfileType() === 'entrepreneur'" (click)="showSide('entrepreneur')"
                    class="-mb-px border-b-2 px-0.5 pb-3 pt-1 text-base font-semibold transition-colors"
                    [ngClass]="visibleProfileType() === 'entrepreneur' ? 'border-accent text-accent' : 'border-transparent text-muted-foreground hover:text-primary'">Projets</button>
          </div>

        </div>
      </div>

      <!-- Filtres en pastilles, appliqués aussitôt ; « Filtres » ouvre les autres critères. Fixés au défilement. -->
      <div appStickyBar (dismiss)="filtersOpen.set(false)" class="px-4 sm:px-6 lg:px-8">
        <div class="relative mx-auto max-w-[78rem]">
          <div class="scrollbar-none -mx-1 flex flex-nowrap items-center gap-2.5 overflow-x-auto px-1 py-0.5 sm:flex-wrap sm:overflow-visible [&>*]:flex-shrink-0">
            <button type="button" (click)="filtersOpen.set(!filtersOpen())" [attr.aria-expanded]="filtersOpen()" aria-controls="search-filters"
                    class="inline-flex items-center gap-2 rounded-full border bg-white py-2 pl-4 font-semibold max-sm:text-[16px] text-primary transition-colors hover:border-primary text-sm"
                    [ngClass]="moreFilterCount() > 0 || filtersOpen() ? 'border-primary pr-2.5' : 'border-input pr-4'">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>
              Filtres
              @if (moreFilterCount() > 0) {
                <span class="flex h-6 min-w-6 items-center justify-center rounded-full border border-primary px-1.5 text-sm font-bold">{{ moreFilterCount() }}<span class="sr-only"> actifs</span></span>
              }
            </button>
            @if (visibleProfileType() === 'entrepreneur') {
            <div class="relative" [ngClass]="selectedSector() !== 'Tous' ? 'text-primary' : 'text-foreground/75'">
              <label for="search-sector" class="sr-only">Secteur</label>
              <select id="search-sector" [value]="selectedSector()" (change)="onSectorChange($event)"
                      class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                      [ngClass]="selectedSector() !== 'Tous' ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                @for (sector of sectors; track sector) {
                  <option [value]="sector" [selected]="sector === selectedSector()">{{ sector === 'Tous' ? 'Secteur' : sector }}</option>
                }
              </select>
              <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </div>
            }
            @if (visibleProfileType() === 'talent') {
            <div class="relative" [ngClass]="selectedDomain() !== '' ? 'text-primary' : 'text-foreground/75'">
              <label for="search-domain" class="sr-only">Domaine de compétences</label>
              <select id="search-domain" [value]="selectedDomain()" (change)="selectedDomain.set($any($event.target).value)"
                      class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                      [ngClass]="selectedDomain() !== '' ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                <option value="">Domaine</option>
                @for (domain of skillDomains; track domain) {
                  <option [value]="domain" [selected]="domain === selectedDomain()">{{ domain }}</option>
                }
              </select>
              <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </div>
            }
            <div class="relative" [ngClass]="selectedLocation() !== '' ? 'text-primary' : 'text-foreground/75'">
              <label for="search-location" class="sr-only">Localisation</label>
              <select id="search-location" [value]="selectedLocation()" (change)="onLocationInput($event)"
                      class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                      [ngClass]="selectedLocation() !== '' ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                <option value="">Localisation</option>
                @for (location of locations(); track location) {
                  <option [value]="location" [selected]="location === selectedLocation()">{{ location }}</option>
                }
              </select>
              <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </div>
            @if (visibleProfileType() === 'entrepreneur') {
            <div class="relative" [ngClass]="selectedRole() !== '' ? 'text-primary' : 'text-foreground/75'">
              <label for="search-role" class="sr-only">Rôle recherché</label>
              <select id="search-role" [value]="selectedRole()" (change)="onRoleChange($event)"
                      class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                      [ngClass]="selectedRole() !== '' ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                <option value="">Rôle recherché</option>
                @for (role of roles(); track role) {
                  <option [value]="role" [selected]="role === selectedRole()">{{ role }}</option>
                }
              </select>
              <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </div>
            } @else {
            <div class="relative" [ngClass]="isAvailableNow() ? 'text-primary' : 'text-foreground/75'">
              <label for="search-availability" class="sr-only">Disponibilité</label>
              <select id="search-availability" [value]="isAvailableNow() ? 'now' : ''" (change)="onAvailabilityChange($event)"
                      class="max-w-[15rem] cursor-pointer appearance-none truncate rounded-full border bg-white py-2.5 pl-4 pr-10 text-base outline-none transition-colors focus:ring-2 focus:ring-accent/20"
                      [ngClass]="isAvailableNow() ? 'border-primary font-semibold' : 'border-input hover:border-primary'">
                <option value="" [selected]="!isAvailableNow()">Disponibilité</option>
                <option value="now" [selected]="isAvailableNow()">Disponible maintenant</option>
              </select>
              <svg class="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </div>
            <button type="button" (click)="investorsOnly.set(!investorsOnly())" [attr.aria-pressed]="investorsOnly()"
                    title="Associés prêts à entrer au capital avec un apport, ou à en discuter. Les montants se discutent en privé ; Foundeel ne propose pas d'investissement"
                    class="flex-shrink-0 whitespace-nowrap rounded-full border bg-white px-4 py-2.5 text-[16px] leading-tight transition-colors sm:text-base sm:leading-normal"
                    [ngClass]="investorsOnly() ? 'border-primary font-semibold text-primary' : 'border-input text-foreground/75 hover:border-primary'">Prêt à investir</button>
            }
            @if (hasActiveFilters()) {
              <button type="button" (click)="resetFilters()" class="inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-2.5 font-semibold text-accent transition-colors hover:bg-white">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                Réinitialiser
              </button>
            }
          </div>

          <div id="search-filters" [attr.inert]="filtersOpen() ? null : ''" [attr.aria-hidden]="!filtersOpen()"
             class="absolute inset-x-0 top-full z-10 mt-1 origin-top transition-[opacity,transform,visibility] duration-200 ease-out grid max-h-[65vh] overflow-y-auto gap-5 rounded-[1.125rem] bg-white p-5 ring-1 ring-border md:grid-cols-2"
             [ngClass]="filtersOpen() ? 'visible translate-y-0 opacity-100' : 'pointer-events-none invisible -translate-y-1 opacity-0'">
            @if (visibleProfileType() === 'entrepreneur') {
              <div>
                <span class="mb-2 block text-sm font-semibold" id="search-stage-label">Stade</span>
                <div class="flex flex-wrap gap-2" role="group" aria-labelledby="search-stage-label">
                  @for (stage of projectStages; track stage) {
                    <button type="button" (click)="toggleStage(stage)" [attr.aria-pressed]="selectedStage().includes(stage)"
                            class="rounded-lg px-3 py-1.5 text-sm font-semibold transition-all"
                            [ngClass]="selectedStage().includes(stage) ? 'bg-accent text-white shadow-md' : 'border border-border bg-white hover:border-accent'">{{ stage }}</button>
                  }
                </div>
              </div>

              <div class="space-y-4">
                <label class="flex cursor-pointer items-center gap-3 text-base text-foreground/85">
                  <input type="checkbox" [checked]="isAvailableNow()" (change)="isAvailableNow.set(!isAvailableNow())" class="h-4 w-4 rounded border-input accent-[#2450E8]">
                  Démarrage immédiat
                </label>
                <label class="flex cursor-pointer items-start gap-3 text-base text-foreground/85">
                  <input type="checkbox" [checked]="openToEquityOnly()" (change)="openToEquityOnly.set(!openToEquityOnly())" class="mt-1 h-4 w-4 flex-shrink-0 rounded border-input accent-[#2450E8]" aria-describedby="equity-filter-help">
                  <span>
                    Ouvert à un associé avec apport
                    <span id="equity-filter-help" class="mt-1 block text-sm leading-relaxed text-muted-foreground">Les conditions se négocient en privé ; Foundeel ne propose pas d'investissement</span>
                  </span>
                </label>
              </div>
            }

            <div class="md:col-span-2" [ngClass]="visibleProfileType() === 'entrepreneur' ? 'border-t border-border pt-5' : ''">
              <div class="mb-3 flex items-center gap-2">
                <h2 class="text-sm font-semibold">Recherche avancée</h2>
                <span class="rounded-full bg-primary px-2 py-0.5 text-sm font-semibold text-white">PRO</span>
              </div>
              @if (canUseAdvanced()) {
                <div class="grid gap-5 md:grid-cols-2">
                  <div>
                    <label class="mb-2 block text-sm font-semibold text-foreground/80" for="search-keywords">Mots-clés</label>
                    <input id="search-keywords" type="search" [value]="keywords()" (input)="onKeywordsInput($event)" placeholder="Ex. SaaS, fintech, growth"
                           class="w-full rounded-lg border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-accent">
                  </div>
                  <div>
                    <label class="mb-2 flex items-center justify-between text-sm font-semibold text-foreground/80" for="search-min-score">
                      <span>Compatibilité minimale</span>
                      <span class="text-accent">{{ minScore() === 0 ? 'Toutes' : minScore() + ' %' }}</span>
                    </label>
                    <input id="search-min-score" type="range" min="0" max="90" step="10" [value]="minScore()" (input)="onMinScoreInput($event)" class="w-full accent-[#2450E8]">
                  </div>
                  @if (skillOptions().length > 0) {
                    <div class="md:col-span-2">
                      <span class="mb-2 block text-sm font-semibold text-foreground/80" id="search-skills-label">{{ skillsFilterLabel() }}</span>
                      <div class="flex flex-wrap gap-2" role="group" aria-labelledby="search-skills-label">
                        @for (skill of skillOptions(); track skill) {
                          <button type="button" (click)="toggleSkill(skill)" [attr.aria-pressed]="selectedSkills().includes(skill)"
                                  class="rounded-lg px-2.5 py-1 text-sm font-semibold transition-all"
                                  [ngClass]="selectedSkills().includes(skill) ? 'bg-primary text-white' : 'border border-border bg-white hover:border-accent'">{{ skill }}</button>
                        }
                      </div>
                    </div>
                  }
                </div>
              } @else {
                <p class="text-sm leading-relaxed text-muted-foreground">Mots-clés, compétences précises et compatibilité minimale pour aller droit aux profils qui comptent</p>
                <a routerLink="/tarifs" fragment="associes" class="mt-2 inline-block text-sm font-semibold text-accent hover:underline">Passer en PRO</a>
              }
            </div>

          </div>
        </div>
      </div>

      <div class="px-4 sm:px-6 lg:px-8">
        <div class="mx-auto max-w-[78rem]">
          @if (!loaded()) {
            <p class="py-16 text-center text-muted-foreground" role="status">Chargement…</p>
          } @else if (filteredProfiles().length === 0 && examples().length === 0) {
            <div class="py-16 text-center">
              <p class="text-base text-muted-foreground">{{ emptyDescription() }}</p>
              @if (hasActiveFilters()) {
                <button type="button" (click)="resetFilters()" class="mt-3 font-medium text-accent underline-offset-4 hover:underline">Effacer les filtres</button>
              } @else {
                <a [routerLink]="visibleProfileType() === 'talent' ? '/mon-projet' : '/profil/associe'" class="mt-3 inline-block font-medium text-accent underline-offset-4 hover:underline">
                  {{ visibleProfileType() === 'talent' ? 'Présenter mon projet' : 'Proposer mes compétences' }}
                </a>
              }
            </div>
          } @else if (visibleProfileType() === 'entrepreneur') {
            @if (featuredProjects().length > 0) {
              <!-- À la une : projets en vedette (porteur PRO), 2 à la fois sur ordinateur, 1 sur mobile. -->
              <section class="mt-8" aria-labelledby="projects-featured-title" aria-roledescription="carrousel">
                <div class="flex items-center justify-between gap-4">
                  <h2 id="projects-featured-title" class="text-2xl text-primary sm:text-3xl">À la une</h2>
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
                  @for (profile of featuredVisible(); track profile.id) {
                    <li>
                      <ng-container *ngTemplateOutlet="projectCard; context: { $implicit: profile, large: true }" />
                    </li>
                  }
                </ul>
              </section>
            }

            @if (otherProjects().length > 0) {
              <section class="mt-10" aria-labelledby="projects-others-title">
                <div class="flex items-end justify-between gap-4">
                  <h2 id="projects-others-title" class="text-2xl text-primary sm:text-3xl">{{ featuredProjects().length > 0 ? 'Les autres projets' : 'Les projets' }}</h2>
                  <p class="tabular text-muted-foreground" aria-live="polite">{{ filteredProfiles().length }} projet{{ filteredProfiles().length > 1 ? 's' : '' }}</p>
                </div>
                <ul class="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  @for (profile of otherProjects(); track profile.id; let profileIndex = $index) {
                    <li #searchCard class="search-card-reveal" [style.--reveal-delay]="revealDelay(profileIndex)">
                      <ng-container *ngTemplateOutlet="projectCard; context: { $implicit: profile, large: false }" />
                    </li>
                  }
                </ul>
              </section>
            }
          } @else if (filteredProfiles().length > 0) {
            <div class="mb-6 mt-8 flex items-end justify-between gap-4">
              <h2 class="text-2xl text-primary sm:text-3xl">Les associés</h2>
              <p class="tabular text-muted-foreground" aria-live="polite">{{ filteredProfiles().length }} associé{{ filteredProfiles().length > 1 ? 's' : '' }}@if (hasScores()) { · triés par compatibilité }</p>
            </div>
            <ul class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              @for (profile of filteredProfiles(); track profile.id; let profileIndex = $index) {
                <!-- Carte d'associé compacte (comme la vitrine) : photo, intitulé, nom, deux compétences, disponibilité ;
                     toute la carte mène à la fiche. -->
                <li
                  #searchCard
                  class="search-card-reveal group relative flex flex-col rounded-[1.125rem] bg-white p-5 ring-1 ring-border transition-all focus-within:ring-2 focus-within:ring-accent hover:shadow-lg hover:ring-accent/50"
                  [style.--reveal-delay]="revealDelay(profileIndex)"
                >
                  <div class="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl bg-accent/10">
                    <span class="absolute inset-0 flex items-center justify-center text-2xl font-bold text-accent" aria-hidden="true">{{ profile.initials }}</span>
                    @if (profile.photoURL) {
                      <img [src]="profile.photoURL" [alt]="'Photo de ' + shortName(profile.displayName)" (error)="hideBrokenImage($event)" class="absolute inset-0 h-full w-full object-cover object-[50%_25%]">
                    }
                  </div>
                  <div class="absolute right-3 top-3 z-10 flex items-center gap-1.5">
                    @if (profile.match > 0) {
                      <span class="tabular rounded-full bg-accent/10 px-2.5 py-1 text-sm font-bold text-accent" [title]="canSeeReasons() ? (profile.matchReasons ?? []).join(' · ') : reasonsUpsell">{{ profile.match }}&nbsp;%<span class="sr-only"> de compatibilité</span></span>
                    }
                    <app-favorite-button [listingId]="profile.id" kind="associate" [label]="shortName(profile.displayName)" />
                  </div>

                  <h3 class="mt-4 line-clamp-1 text-xl font-bold leading-snug text-primary transition-colors group-hover:text-accent">{{ profile.title || 'Associé' }}</h3>
                  <p class="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <span class="truncate">{{ shortName(profile.displayName) }}{{ profile.location ? ' · ' + profile.location : '' }}</span>
                    @if (profile.verified) {
                      <svg class="flex-shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Profil vérifié">
                        <title>Profil vérifié par Foundeel</title>
                        <circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>
                      </svg>
                    }
                  </p>
                  @if (associateHighlights(profile).join(' · '); as line) {
                    <p class="mt-1 line-clamp-1 text-muted-foreground"><span class="sr-only">Ce qu’il ou elle apporte : </span>{{ line }}</p>
                  }

                  <div class="mt-auto flex items-center justify-between gap-3 pt-4">
                    <p class="flex min-w-0 items-center gap-2 text-foreground/85">
                      <span class="h-2.5 w-2.5 flex-shrink-0 rounded-full" [ngClass]="profile.availableNow ? 'bg-emerald-500' : 'bg-amber-500'" aria-hidden="true"></span>
                      <span class="truncate">{{ profile.availabilityLabel || (profile.availableNow ? 'Disponible' : 'Disponibilité à préciser') }}</span>
                    </p>
                    <a [routerLink]="['/profil', profile.id]" [attr.aria-label]="'Voir le profil de ' + shortName(profile.displayName)"
                       class="flex-shrink-0 text-accent outline-none transition-transform after:absolute after:inset-0 after:rounded-2xl after:content-[''] group-hover:translate-x-1">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                    </a>
                  </div>
                </li>
              }
            </ul>
          }
          @if (examples().length > 0) {
            <app-examples-section [kind]="visibleProfileType() === 'talent' ? 'associes' : 'projets'" [entries]="examples()" [launch]="realCount() === 0" />
          }
        </div>
      </div>
    </div>

    <!-- Carte de projet, comme les cartes d'annonces : pictogramme du secteur, nom, secteur · stade, accroche et rôle recherché ;
         toute la carte mène au projet. -->
    <ng-template #projectCard let-profile let-large="large">
      <article class="group relative flex h-full flex-col rounded-[1.125rem] bg-white p-5 ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-accent hover:shadow-xl" [attr.aria-labelledby]="'project-' + profile.id">
        <app-favorite-button class="absolute right-3 top-3 z-10" [listingId]="profile.projectId ?? profile.id" kind="project" [label]="profile.displayName" />
        <div class="mb-3 flex items-start gap-3 pr-10">
          <app-sector-icon class="!h-11 !w-11 !rounded-xl" [sector]="profile.sector" [logo]="profile.logoUrl" />
          <div class="min-w-0">
            <h3 [id]="'project-' + profile.id" class="flex items-center gap-1.5 font-bold leading-snug text-primary group-hover:text-accent" [ngClass]="large ? 'text-lg sm:text-xl' : 'text-lg'">
              <a [routerLink]="['/profil', profile.id]" class="line-clamp-1 outline-none after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:underline">{{ profile.displayName }}</a>
              @if (profile.verified) {
                <svg class="flex-shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Porteur de projet vérifié">
                  <title>Porteur de projet vérifié par Foundeel</title>
                  <circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>
                </svg>
              }
            </h3>
            <p class="mt-1 text-sm text-muted-foreground">{{ projectMetaLine(profile) }}</p>
          </div>
        </div>
        @if (large) {
          <span class="mb-2 self-start rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-white" title="Projet d'un porteur PRO, affiché en priorité">En vedette</span>
        }
        <p class="mb-4 line-clamp-2 text-foreground/80">{{ profile.projectDetails?.tagline || profile.bio }}</p>
        <div class="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
          <p class="min-w-0 truncate font-semibold text-accent"><span class="sr-only">Recherche : </span>{{ projectSearch(profile) }}</p>
          @if (profile.match > 0) {
            <span class="tabular ml-auto flex-shrink-0 rounded-full bg-accent/10 px-2.5 py-0.5 text-sm font-bold text-accent" [title]="canSeeReasons() ? (profile.matchReasons ?? []).join(' · ') : reasonsUpsell">{{ profile.match }}&nbsp;%<span class="sr-only"> de compatibilité</span></span>
          }
          <svg class="flex-shrink-0 text-accent transition-transform group-hover:translate-x-1" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
        </div>
      </article>
    </ng-template>
  `
})
export class RechercheComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  readonly canSeeReasons = computed(() => canSeeMatchReasons(this.auth.plan()));
  readonly reasonsUpsell = MATCH_REASONS_UPSELL;
  readonly shortName = shortDisplayName;
  private readonly matchingService = inject(MatchingService);
  private readonly projects = inject(ProjectService);
  private intersectionObserver: IntersectionObserver | null = null;
  private cardsChangesSubscription: Subscription | null = null;

  @ViewChildren('searchCard', { read: ElementRef })
  private readonly searchCards?: QueryList<ElementRef<HTMLElement>>;

  readonly selectedSector = signal('Tous');
  readonly selectedStage = signal<string[]>([]);
  readonly selectedLocation = signal('');
  // Associés : domaine de compétences (liste fixe, déduit des compétences, de l'intitulé et du rôle).
  readonly skillDomains = SKILL_DOMAINS;
  readonly selectedDomain = signal('');
  // Projets : profil recherché (valeurs saisies par les porteurs).
  readonly selectedRole = signal('');
  readonly isAvailableNow = signal(false);
  readonly openToEquityOnly = signal(false);
  // Associés prêts à investir (ou à en discuter).
  readonly investorsOnly = signal(false);
  // Carte de projet : « Santé · Prototype ».
  projectMetaLine(profile: MarketplaceProfile): string {
    return [profile.sector, profile.stage].filter(Boolean).join(' · ');
  }
  readonly associateHighlights = associateHighlights;
  // Carte de projet : le premier rôle recherché (sinon compétence recherchée), « +n » pour les autres.
  projectSearch(profile: MarketplaceProfile): string {
    const wanted = profile.lookingFor.length > 0 ? profile.lookingFor : profile.skills;
    if (wanted.length === 0) {
      return 'Recherche un associé';
    }
    return `${wanted[0]}${wanted.length > 1 ? ` +${wanted.length - 1}` : ''}`;
  }
  readonly keywords = signal('');
  readonly selectedSkills = signal<string[]>([]);
  readonly minScore = signal(0);
  readonly canUseAdvanced = computed(() => canUseAdvancedSearch(this.auth.plan()));

  readonly sectors = ['Tous', ...SECTORS];
  readonly projectStages = PROJECT_STAGES.map(stage => stage.label);
  readonly allProfiles = signal<MarketplaceProfile[]>([]);
  readonly loaded = signal(false);
  readonly realCount = computed(() => this.allProfiles().filter(profile => profile.profileType === this.visibleProfileType()).length);
  // Exemples du lancement, sous les vraies fiches : sans filtre, ou par domaine (ils n'ont ni lieu précis ni compatibilité).
  readonly examples = computed(() =>
    this.loaded() && !this.hasOtherFilters() && showExamples(this.realCount())
      ? EXAMPLE_ENTRIES.filter(entry => (entry.kind === 'project') === (this.visibleProfileType() === 'entrepreneur')
        && matchesSkillDomain(this.selectedDomain(), [entry.title, ...entry.skills]))
      : []);

  // Onglet affiché : associés (pour un projet) ou projets (pour les rejoindre). Par défaut selon les usages du membre.
  readonly visibleProfileType = signal<SearchProfileType>('talent');

  // Score nul (membre sans projet ni profil d'associé) : ni pastille « 0 % » ni mention du tri par compatibilité.
  readonly hasScores = computed(() => this.filteredProfiles().some(profile => profile.match > 0));

  readonly filteredProfiles = computed<MarketplaceProfile[]>(() => {
    const targetType = this.visibleProfileType();
    const projects = targetType === 'entrepreneur';
    const activeSector = projects ? this.selectedSector() : 'Tous';
    const activeStages = projects ? this.selectedStage() : [];
    const location = this.selectedLocation();
    const domain = this.selectedDomain();
    const role = targetType === 'entrepreneur' ? this.selectedRole() : '';
    const availableNowOnly = this.isAvailableNow();
    const equityOnly = this.openToEquityOnly() && targetType === 'entrepreneur';
    const investorsOnly = this.investorsOnly() && targetType === 'talent';
    const advanced = this.canUseAdvanced();
    const keywords = advanced ? this.normalize(this.keywords()).split(/\s+/).filter(Boolean) : [];
    const skills = advanced ? this.selectedSkills().map(skill => this.normalize(skill)) : [];
    const minScore = advanced ? this.minScore() : 0;

    return this.allProfiles().filter(profile => {
      const matchesRole = profile.profileType === targetType;
      const matchesSector = activeSector === 'Tous' || profile.sector === activeSector;
      const matchesStage = activeStages.length === 0 || activeStages.includes(profile.stage);
      const matchesLocation = location.length === 0 || profile.location === location;
      const matchesDomain = matchesSkillDomain(domain, [profile.title, associateRoleLabel(profile.associateDetails?.role), ...profile.skills]);
      const matchesRoleWanted = role.length === 0 || profile.lookingFor.includes(role);
      const matchesAvailability = !availableNowOnly || profile.availableNow;
      const matchesEquity = (!equityOnly || profile.openToEquity === true)
        && (!investorsOnly || profile.investmentReadiness === 'yes' || profile.investmentReadiness === 'discuss');
      const profileSkills = profile.skills.map(skill => this.normalize(skill));
      const haystack = this.normalize([profile.displayName, profile.title, profile.bio, profile.sector, associateRoleLabel(profile.associateDetails?.role), ...profile.skills, ...profile.lookingFor].join(' '));
      const matchesKeywords = keywords.every(keyword => haystack.includes(keyword));
      const matchesSkills = skills.every(skill => profileSkills.includes(skill));
      const matchesScore = profile.match >= minScore;

      return matchesRole && matchesDomain && matchesRoleWanted && matchesSector && matchesStage && matchesLocation && matchesAvailability && matchesEquity
        && matchesKeywords && matchesSkills && matchesScore;
    });
  });

  // Lieux et profils recherchés proposés dans les filtres, tirés des fiches de l'onglet affiché.
  readonly locations = computed(() =>
    [...new Set(this.allProfiles().filter(p => p.profileType === this.visibleProfileType()).map(p => p.location).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'fr'))
  );
  readonly roles = computed(() => {
    const counts = new Map<string, number>();
    for (const profile of this.allProfiles()) {
      if (profile.profileType === 'entrepreneur') {
        for (const role of profile.lookingFor) {
          counts.set(role, (counts.get(role) ?? 0) + 1);
        }
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .slice(0, 20)
      .map(([role]) => role)
      .sort((a, b) => a.localeCompare(b, 'fr'));
  });

  // Projets : « À la une » (porteur PRO), 2 à la fois sur ordinateur, 1 sur mobile ; les autres en grille.
  readonly featuredProjects = computed(() => this.filteredProfiles().filter(p => p.featured));
  readonly otherProjects = computed(() => this.filteredProfiles().filter(p => !p.featured));
  private readonly wideQuery = window.matchMedia('(min-width: 1024px)');
  private readonly wide = signal(this.wideQuery.matches);
  private readonly onWideChange = (event: MediaQueryListEvent) => this.wide.set(event.matches);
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
  // Compétences les plus fréquentes parmi les profils affichables, proposées en filtre (recherche avancée).
  readonly skillOptions = computed(() => {
    const counts = new Map<string, number>();

    for (const profile of this.allProfiles()) {
      if (profile.profileType !== this.visibleProfileType()) {
        continue;
      }

      for (const skill of profile.skills) {
        counts.set(skill, (counts.get(skill) ?? 0) + 1);
      }
    }

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .slice(0, 30)
      .map(([skill]) => skill);
  });
  readonly skillsFilterLabel = computed(() =>
    this.visibleProfileType() === 'talent' ? 'Compétences (toutes requises)' : 'Compétences recherchées (toutes requises)'
  );
  readonly filtersOpen = signal(false);
  // Filtres rangés sous « Filtres » : stade, démarrage et apport (projets), recherche avancée (les deux onglets).
  readonly moreFilterCount = computed(() => {
    const projects = this.visibleProfileType() === 'entrepreneur';
    return [
      projects && this.selectedStage().length > 0,
      projects && this.isAvailableNow(),
      projects && this.openToEquityOnly(),
      this.canUseAdvanced() && (this.keywords().trim().length > 0 || this.selectedSkills().length > 0 || this.minScore() > 0),
    ].filter(Boolean).length;
  });

  readonly hasActiveFilters = computed(() => this.selectedDomain() !== '' || this.hasOtherFilters());
  private readonly hasOtherFilters = computed(() =>
    this.selectedSector() !== 'Tous'
    || this.selectedStage().length > 0
    || this.selectedLocation().length > 0
    || (this.visibleProfileType() === 'entrepreneur' && this.selectedRole().length > 0)
    || this.isAvailableNow()
    || this.investorsOnly()
    || this.openToEquityOnly()
    || (this.canUseAdvanced() && (this.keywords().trim().length > 0 || this.selectedSkills().length > 0 || this.minScore() > 0))
  );
  readonly emptyDescription = computed(() => {
    if (this.hasActiveFilters()) {
      return this.visibleProfileType() === 'talent' ? 'Aucun associé ne correspond à ces filtres' : 'Aucun projet ne correspond à ces filtres';
    }
    return this.visibleProfileType() === 'talent'
      ? "Aucun associé visible pour l'instant. Présentez votre projet pour pouvoir leur écrire dès leur arrivée"
      : "Aucun projet publié pour l'instant. Complétez votre profil d'associé pour pouvoir écrire aux porteurs dès leur arrivée";
  });

  showSide(side: SearchProfileType): void {
    // Chaque onglet a ses propres filtres : on repart de zéro en changeant d'onglet.
    this.visibleProfileType.set(side);
    this.resetFilters();
    this.filtersOpen.set(false);
    this.featuredPage.set(0);
  }

  onSectorChange(event: Event): void {
    const select = event.target as HTMLSelectElement | null;
    this.selectedSector.set(select?.value ?? 'Tous');
  }

  onLocationInput(event: Event): void {
    const select = event.target as HTMLSelectElement | null;
    this.selectedLocation.set(select?.value ?? '');
  }

  onRoleChange(event: Event): void {
    const select = event.target as HTMLSelectElement | null;
    this.selectedRole.set(select?.value ?? '');
  }

  onAvailabilityChange(event: Event): void {
    const select = event.target as HTMLSelectElement | null;
    this.isAvailableNow.set(select?.value === 'now');
  }

  onKeywordsInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.keywords.set(input?.value ?? '');
  }

  onMinScoreInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.minScore.set(Number(input?.value ?? 0));
  }

  toggleSkill(skill: string): void {
    this.selectedSkills.update(skills =>
      skills.includes(skill) ? skills.filter(activeSkill => activeSkill !== skill) : [...skills, skill]
    );
  }

  toggleStage(stage: string): void {
    this.selectedStage.update(stages =>
      stages.includes(stage) ? stages.filter(activeStage => activeStage !== stage) : [...stages, stage]
    );
  }

  resetFilters(): void {
    this.selectedSector.set('Tous');
    this.selectedStage.set([]);
    this.selectedLocation.set('');
    this.selectedDomain.set('');
    this.selectedRole.set('');
    this.isAvailableNow.set(false);
    this.openToEquityOnly.set(false);
    this.investorsOnly.set(false);
    this.keywords.set('');
    this.selectedSkills.set([]);
    this.minScore.set(0);
  }

  revealDelay(index: number): string {
    return `${(index % 3) * 70}ms`;
  }

  hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;

    if (image) {
      image.hidden = true;
    }
  }

  ngOnInit(): void {
    this.wideQuery.addEventListener('change', this.onWideChange);
    void this.loadProfiles();
  }

  ngAfterViewInit(): void {
    if (this.shouldSkipScrollReveal()) {
      this.showCardsImmediately();
      return;
    }

    this.intersectionObserver = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }

          entry.target.classList.add('is-visible');
          this.intersectionObserver?.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.12 }
    );

    this.observeSearchCards();
    this.cardsChangesSubscription = this.searchCards?.changes.subscribe(() => {
      this.observeSearchCards();
    }) ?? null;
  }

  ngOnDestroy(): void {
    this.wideQuery.removeEventListener('change', this.onWideChange);
    this.cardsChangesSubscription?.unsubscribe();
    this.intersectionObserver?.disconnect();
  }

  private observeSearchCards(): void {
    const cards = this.searchCards?.toArray() ?? [];

    for (const card of cards) {
      const element = card.nativeElement;
      element.classList.remove('is-visible');
      this.intersectionObserver?.observe(element);
    }
  }

  private showCardsImmediately(): void {
    queueMicrotask(() => {
      const cards = this.searchCards?.toArray() ?? [];
      for (const card of cards) {
        card.nativeElement.classList.add('is-visible');
      }
    });
  }

  private shouldSkipScrollReveal(): boolean {
    return typeof window === 'undefined'
      || typeof IntersectionObserver === 'undefined'
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private async loadProfiles(): Promise<void> {
    await this.auth.ensureSessionReady();
    const user = this.auth.currentUser();
    this.visibleProfileType.set(await this.defaultSide());
    const profiles = await this.matchingService.getMarketplaceProfilesForSearch();
    this.allProfiles.set(profiles);
    this.loaded.set(true);
  }

  // Onglet ouvert d'abord : un associé voit les projets, un porteur qui a un projet voit les associés. Avec les deux
  // (ou aucun), l'objectif choisi départage : « Rejoindre un projet » seul → projets, sinon associés.
  private async defaultSide(): Promise<SearchProfileType> {
    // Lien explicite (accueil « Voir les projets », « Tous les projets ») : ?onglet=projets ou ?onglet=associes.
    const requested = this.route.snapshot.queryParamMap.get('onglet');
    if (requested === 'projets') {
      return 'entrepreneur';
    }
    if (requested === 'associes') {
      return 'talent';
    }
    const user = this.auth.currentUser();
    if (!user) {
      return 'talent';
    }
    const ownsProject = (await this.projects.getOwnedProject(user.uid)) !== null;
    const isAssociate = profileTabsFor(user, ownsProject).associe;
    if (isAssociate !== ownsProject) {
      return isAssociate ? 'entrepreneur' : 'talent';
    }
    return hasUsage(user, 'associe') && !hasUsage(user, 'projet') ? 'entrepreneur' : 'talent';
  }
}
