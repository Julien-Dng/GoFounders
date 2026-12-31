import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaListingData, MarketplaceProfile } from '../../core/data/mock-platform.data';
import { FEATURES } from '../../core/config/features';
import { isInvestorAssociate } from '../../core/config/associate-details';
import { associateHighlights, bringsSkillOrContribution, hasUsage, offersAssociateProfile, seeksAssociates, isAssociateProfileComplete, shortDisplayName, isBuyerOnly, isProjectPresented, isSellerOnly, repriseSearchProgress, usesTeamMarketplace, profileTabsFor } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { StatsService } from '../../core/services/stats.service';
import { ListingAccessService } from '../../core/services/listing-access.service';
import { MaListing } from '../../core/models/ma-listing.model';
import { mostRelevantListing } from '../../core/ma/listing-state';
import { MaService } from '../../core/services/ma.service';
import { MatchingService } from '../../core/services/matching.service';
import { MessagingService } from '../../core/services/messaging.service';
import { NotificationService } from '../../core/services/notification.service';
import { EditableProject, ProjectService } from '../../core/services/project.service';
import { KIND_LABELS, buildFavoriteCards } from '../favoris/favoris.component';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { SectorIconComponent } from '../../shared/components/sector-icon/sector-icon.component';
import { ListingCoverComponent } from '../../shared/components/listing-cover/listing-cover.component';

interface NextStep {
  id: 'projet' | 'associe' | 'cession' | 'pro-annuaire' | 'pro-fiche' | 'associe-fiche';
  eyebrow: string;
  title: string;
  text: string;
  cta: string;
  path: string;
  fragment?: string;
  steps: Array<{ label: string; done: boolean }>;
}

interface Tile {
  value: string;
  label: string;
  path: string;
  fragment?: string;
  icon: 'messages' | 'users' | 'heart' | 'file' | 'building' | 'eye';
}

// Tableau de bord : prochaine étape, chiffres utiles, derniers favoris, suggestions, activité et profil.
// Il suit les objectifs du membre (personnalisation seulement, aucun droit).
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [NgClass, RouterLink, AvatarComponent, SectorIconComponent, ListingCoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-14 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-6xl space-y-5 sm:space-y-6">
        <div>
          <h1 class="text-3xl text-primary sm:text-4xl">Bonjour {{ firstName() }}</h1>
          <p class="mt-1 text-muted-foreground">{{ subtitle() }}</p>
        </div>

        @if (lastDismissed()) {
          <p class="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm text-muted-foreground ring-1 ring-border" role="status">
            Suggestion masquée
            <span aria-hidden="true">·</span>
            <button type="button" (click)="undoDismiss()" class="font-semibold text-accent hover:underline">Annuler</button>
          </p>
        }

        @if (nextStep(); as step) {
          <section class="rounded-[1.125rem] bg-gradient-to-r from-primary to-[#173a7a] p-5 text-white sm:p-8" aria-labelledby="next-step-title">
            <div class="grid gap-4 sm:gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <p class="text-xs font-bold uppercase tracking-[0.13em] text-[#7FD8BE]">{{ step.eyebrow }}</p>
                <h2 id="next-step-title" class="mt-1.5 flex items-center justify-between gap-3 text-xl text-white sm:text-2xl">{{ step.title }}
                  @if (step.steps.length) {
                    <span class="tabular flex-shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 text-sm font-bold text-white sm:hidden">{{ stepsDone(step.steps) }}/{{ step.steps.length }}</span>
                  }
                </h2>
                <p class="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-white/70 sm:mt-2 sm:text-base">{{ step.text }}</p>
                @if (step.steps.length) {
                  <!-- Téléphones : barre d'avancement au lieu de la frise. -->
                  <div class="mt-3 h-2 overflow-hidden rounded-full bg-white/15 sm:hidden" role="progressbar" [attr.aria-valuenow]="stepsDone(step.steps)" aria-valuemin="0" [attr.aria-valuemax]="step.steps.length" aria-label="Avancement">
                    <div class="h-full rounded-full bg-accent" [style.width.%]="stepsDone(step.steps) / step.steps.length * 100"></div>
                  </div>
                }
                <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-5">
                  <a [routerLink]="step.path" [fragment]="step.fragment" class="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">{{ step.cta }} <span aria-hidden="true">→</span></a>
                  <button type="button" (click)="dismissStep(step.id)" class="text-sm font-semibold text-white/70 underline-offset-4 hover:text-white hover:underline">Ne plus me proposer cette étape</button>
                </div>
              </div>
              @if (step.steps.length) {
                <ol class="hidden items-start sm:flex" aria-label="Étapes">
                  @for (item of step.steps; track item.label; let i = $index; let last = $last) {
                    <li class="flex items-start">
                      <span class="flex w-24 flex-col items-center text-center sm:w-28">
                        <span class="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold"
                              [class]="item.done ? 'bg-accent text-white' : 'bg-white/10 text-white/70 ring-1 ring-white/20'">
                          {{ item.done ? '✓' : i + 1 }}
                        </span>
                        <span class="mt-2 text-sm text-white/70">{{ item.label }}<span class="sr-only">{{ item.done ? ' : fait' : ' : à faire' }}</span></span>
                      </span>
                      @if (!last) {
                        <span class="mt-[1.1rem] h-0.5 w-6 sm:w-10" [class]="item.done ? 'bg-accent' : 'bg-white/20'" aria-hidden="true"></span>
                      }
                    </li>
                  }
                </ol>
              }
            </div>
          </section>
        }

        <!-- Téléphones : deux chiffres côte à côte. -->
        @if (sellerCard(); as card) {
          <!-- Mon annonce : celle qui demande une action d'abord, avec son titre et la prochaine étape (listing-state.ts). -->
          <section class="rounded-[1.125rem] bg-white p-4 ring-1 ring-border sm:p-6" aria-labelledby="seller-card-title">
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-sm font-bold uppercase tracking-wide text-accent">Mon annonce</p>
              <span class="rounded-full px-2.5 py-0.5 text-sm font-semibold" [class]="card.state.css">{{ card.state.label }}</span>
            </div>
            <h2 id="seller-card-title" class="mt-1 text-xl text-primary sm:text-2xl">{{ card.listing.title }}</h2>
            @if (card.state.note) {
              <p class="mt-2 rounded-lg px-3 py-2 text-sm" [class]="card.state.key === 'refused' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'">Motif : {{ card.state.note }}</p>
            }
            <p class="mt-2 text-sm text-muted-foreground sm:text-base">{{ card.state.explanation }}</p>
            <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              @if (card.state.action; as action) {
                <a [routerLink]="action.link" [queryParams]="action.queryParams" [fragment]="action.fragment" class="inline-flex items-center gap-2 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">{{ action.label }} <span aria-hidden="true">→</span></a>
              }
              @if (card.others > 0) {
                <a routerLink="/ma/mes-annonces" class="text-sm font-semibold text-accent hover:underline">{{ card.others === 1 ? '1 autre annonce' : card.others + ' autres annonces' }} <span aria-hidden="true">→</span></a>
              }
            </div>
          </section>
        }

        <div class="grid grid-cols-2 gap-3 sm:gap-4" [ngClass]="[tiles().length > 2 ? 'sm:grid-cols-3' : 'sm:grid-cols-2', isPro() ? 'max-sm:[&>*:nth-child(3)]:col-span-2' : 'max-sm:[&>*:nth-child(3)]:hidden']">
          @for (tile of tiles(); track tile.label) {
            <a [routerLink]="tile.path" [fragment]="tile.fragment" class="flex items-start gap-3 rounded-[1.125rem] bg-white p-4  sm:items-center sm:gap-4 sm:p-5 ring-1 ring-border transition-shadow hover:shadow-lg">
              <span class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent sm:h-11 sm:w-11" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  @switch (tile.icon) {
                    @case ('messages') { <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/> }
                    @case ('users') { <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/> }
                    @case ('heart') { <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.6 4.5 7.1 4.5c2 0 3.6 1.1 4.9 2.8 1.3-1.7 2.9-2.8 4.9-2.8 3.5 0 5.6 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/> }
                    @case ('file') { <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/> }
                    @case ('eye') { <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/> }
                    @case ('building') { <rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M10 21v-3h4v3"/> }
                  }
                </svg>
              </span>
              <span class="min-w-0">
                <span class="tabular block text-2xl font-bold leading-tight text-primary">{{ tile.value }}</span>
                <span class="block text-sm leading-snug text-muted-foreground">{{ tile.label }}</span>
              </span>
            </a>
          }
        </div>

        <!-- Compte pro : ni favoris ni suggestions (pages hors de son menu, member-nav.ts). Sans favori : la tuile
             « favoris enregistrés » suffit, pas de bloc vide. -->
        @if (!isPro()) {
        @if (favoriteCards().length) {
        <section aria-labelledby="favorites-title">
          <div class="flex items-end justify-between gap-4">
            <h2 id="favorites-title" class="text-2xl text-primary">Vos derniers favoris</h2>
            @if (favoriteCards().length) {
              <a routerLink="/favoris" class="text-sm font-semibold text-accent hover:underline">Voir tous mes favoris <span aria-hidden="true">→</span></a>
            }
          </div>
          @if (favoriteCards().length) {
            <ul class="mt-3 grid grid-cols-1 gap-3 sm:mt-4 sm:gap-4 md:grid-cols-3">
              @for (card of favoriteCards(); track card.kind + card.id) {
                <li class="group relative flex flex-col rounded-[1.125rem] bg-white p-4 sm:p-5 ring-1 ring-border transition-colors hover:ring-primary/40">
                  <span class="self-start rounded-full bg-[#EAF0FF] px-2.5 py-0.5 text-xs font-semibold text-accent">{{ kindLabel(card.kind) }}</span>
                  <h3 class="mt-2 text-base font-semibold leading-snug text-primary group-hover:text-accent sm:mt-3 sm:text-lg">
                    <a [routerLink]="card.link" class="after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:underline">{{ card.title }}</a>
                  </h3>
                  <p class="text-sm text-muted-foreground">{{ card.subtitle }}</p>
                  @if (card.figures.length) {
                    <p class="tabular mt-2 text-sm text-foreground/80">@for (figure of card.figures; track figure.label; let last = $last) { {{ figure.label }} {{ figure.value }}@if (!last) { · } }</p>
                  } @else if (card.detail) {
                    <p class="mt-2 text-sm text-foreground/80">{{ card.detail }}</p>
                  }
                  <span class="absolute right-4 top-4 text-accent sm:static sm:mt-auto sm:self-end sm:pt-3" aria-hidden="true">→</span>
                </li>
              }
            </ul>
          }
        </section>
        }

        <section aria-labelledby="suggestions-title">
          <div class="flex items-end justify-between gap-4">
            <h2 id="suggestions-title" class="text-2xl text-primary">{{ suggestionsTitle() }}</h2>
            <a [routerLink]="suggestionsLink()" class="text-sm font-semibold text-accent hover:underline">Voir tout <span aria-hidden="true">→</span></a>
          </div>
          @if (suggestedProfiles().length) {
            <ul class="mt-4 grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-3">
              @for (profile of suggestedProfiles(); track profile.id) {
                @if (profile.profileType === 'entrepreneur') {
                  <!-- Projet : logo ou pictogramme du secteur, comme les cartes de la recherche. -->
                  <li class="group relative flex min-w-0 items-start gap-3.5 rounded-[1.125rem] bg-white p-4 ring-1 ring-border transition-shadow hover:shadow-lg sm:p-5">
                    <app-sector-icon class="!h-11 !w-11 !rounded-xl" [sector]="profile.sector" [logo]="profile.logoUrl" />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-start justify-between gap-2">
                        <h3 class="truncate font-bold text-primary group-hover:text-accent">
                          <a [routerLink]="['/profil', profile.id]" class="after:absolute after:inset-0 after:rounded-[1.125rem] focus:outline-none">{{ profile.displayName }}</a>
                        </h3>
                        @if (profile.match > 0) {
                          <span class="tabular flex-shrink-0 whitespace-nowrap text-sm font-bold text-accent">{{ profile.match }} %<span class="sr-only"> de compatibilité</span></span>
                        }
                      </div>
                      <p class="truncate text-sm text-muted-foreground">{{ projectMeta(profile) }}</p>
                      <p class="mt-2 line-clamp-2 text-sm text-foreground/80">{{ profile.projectDetails?.tagline || profile.bio }}</p>
                    </div>
                  </li>
                } @else {
                <li class="group relative min-w-0 rounded-[1.125rem] bg-white p-4 ring-1 ring-border transition-shadow hover:shadow-lg sm:p-5">
                  <div class="flex items-start gap-3">
                    <app-avatar class="h-11 w-11 flex-shrink-0" [photoUrl]="profile.photoURL" [initials]="profile.initials" [name]="profile.profileType === 'talent' ? shortName(profile.displayName) : profile.displayName" />
                    <div class="min-w-0 flex-1">
                      <h3 class="truncate font-bold text-primary group-hover:text-accent">
                        <a [routerLink]="['/profil', profile.id]" class="after:absolute after:inset-0 after:rounded-[1.125rem] focus:outline-none">{{ profile.profileType === 'talent' ? (profile.title || shortName(profile.displayName)) : profile.displayName }}</a>
                      </h3>
                      <p class="truncate text-sm text-muted-foreground">{{ profile.location }}</p>
                      @if (profile.availabilityLabel) {
                        <p class="mt-0.5 truncate text-sm text-emerald-700">{{ profile.availabilityLabel }}</p>
                      }
                    </div>
                    <span class="tabular flex-shrink-0 whitespace-nowrap text-sm font-bold text-accent">{{ profile.match }} %</span>
                  </div>
                  <div class="mt-3 flex flex-wrap gap-1.5">
                    @for (skill of associateHighlights(profile); track skill) {
                      <span class="rounded-md bg-secondary px-2 py-0.5 text-sm font-medium text-foreground">{{ skill }}</span>
                    }
                  </div>
                </li>
                }
              }
            </ul>
          } @else if (suggestedListings().length) {
            <ul class="mt-4 grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-3">
              @for (listing of suggestedListings(); track listing.id) {
                <li class="group relative flex min-w-0 items-start gap-3.5 rounded-[1.125rem] bg-white p-4 ring-1 ring-border transition-shadow hover:shadow-lg sm:p-5">
                  <app-listing-cover [compact]="true" class="aspect-[4/3] w-16 flex-shrink-0 rounded-xl" [listingId]="listing.id" [sector]="listing.sector" [photoUrl]="listing.coverPhotoUrl" />
                  <div class="min-w-0 flex-1">
                    <h3 class="font-bold leading-snug text-primary group-hover:text-accent">
                      <a [routerLink]="['/ma/annonce', listing.id]" class="after:absolute after:inset-0 after:rounded-[1.125rem] focus:outline-none">{{ listing.title || listing.sector }}</a>
                    </h3>
                    <p class="mt-0.5 truncate text-sm text-muted-foreground">{{ listing.sector }} · {{ listing.region }}</p>
                    <p class="tabular mt-2 text-sm text-foreground/80">CA {{ listing.revenue }} · <span class="font-semibold text-accent">{{ listing.priceMin }} à {{ listing.priceMax }}</span></p>
                  </div>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-3 rounded-[1.125rem] border border-dashed border-input p-5 text-sm text-muted-foreground">Rien à vous proposer pour le moment. Complétez votre profil pour affiner les suggestions</p>
          }
        </section>
        }

        <div class="grid gap-5 sm:gap-6 lg:grid-cols-[3fr_2fr]">
          <section class="rounded-[1.125rem] bg-white p-4 ring-1 ring-border sm:p-6" aria-labelledby="activity-title">
            <h2 id="activity-title" class="text-xl text-primary">Activité récente</h2>
            <ul class="mt-4 space-y-3">
              @for (activity of activities(); track activity.id) {
                <li>
                  <a [routerLink]="activity.href" [queryParams]="activity.queryParams" (click)="markActivityAsRead(activity.id)" class="flex items-start gap-3 rounded-lg p-2 -m-2 hover:bg-secondary">
                    <span class="mt-2 h-2 w-2 flex-shrink-0 rounded-full" [class]="activity.unread ? 'bg-accent' : 'bg-border'" aria-hidden="true"></span>
                    <span class="flex-1">
                      <span class="block text-sm font-medium text-foreground">{{ activity.title }}</span>
                      <span class="block text-sm text-muted-foreground">{{ activity.time }}</span>
                    </span>
                  </a>
                </li>
              } @empty {
                <li class="py-4 text-center">
                  <p class="font-medium text-primary">Aucune activité pour le moment</p>
                  <p class="mt-1 text-sm text-muted-foreground">Vos messages, contacts et mises à jour apparaîtront ici</p>
                </li>
              }
            </ul>
          </section>

          <!-- Cédant seul : pas de pourcentage (son annonce compte). Repreneur seul : sa recherche, ce qui sert au cédant. -->
          @if (buyerOnly()) {
          <section class="rounded-[1.125rem] bg-white p-4 ring-1 ring-border sm:p-6" aria-labelledby="profile-title">
            <h2 id="profile-title" class="text-xl text-primary">Ma recherche de reprise · <span class="text-accent">{{ searchProgress().done }}/{{ searchProgress().total }}</span></h2>
            <ul class="mt-3 space-y-1 text-sm">
              @for (item of searchProgress().items; track item.label) {
                <li class="flex items-center gap-2" [class]="item.done ? 'text-emerald-700' : 'text-muted-foreground'"><span aria-hidden="true">{{ item.done ? '✓' : '○' }}</span>{{ item.label }}</li>
              }
            </ul>
            <p class="mt-3 text-sm text-muted-foreground">Le cédant la voit quand vous débloquez son dossier</p>
            @if (searchProgress().done < searchProgress().total) {
              <a routerLink="/profil/modifier" class="mt-3 inline-block text-sm font-semibold text-accent hover:underline">Compléter ma recherche <span aria-hidden="true">→</span></a>
            }
          </section>
          } @else if (!sellerOnly()) {
          <section class="rounded-[1.125rem] bg-white p-4 ring-1 ring-border sm:p-6" aria-labelledby="profile-title">
            <h2 id="profile-title" class="text-xl text-primary">Votre profil · <span class="text-accent">{{ profileComplete() }} %</span></h2>
            <div class="mt-4 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" [attr.aria-valuenow]="profileComplete()" aria-valuemin="0" aria-valuemax="100" aria-label="Complétion du profil">
              <div class="h-full rounded-full bg-accent" [style.width.%]="profileComplete()"></div>
            </div>
            <p class="mt-4 text-sm leading-relaxed text-muted-foreground">
              {{ profileComplete() >= 100 ? 'Votre profil est complet' : isPro() ? proProfileHint() : teamProfile() ? 'Ajoutez quelques informations (parcours, compétences, présentation) pour être davantage visible' : 'Ajoutez une photo et une courte présentation pour inspirer confiance' }}
            </p>
            <a routerLink="/profil/modifier" class="mt-3 inline-block text-sm font-semibold text-accent hover:underline">Compléter mon profil <span aria-hidden="true">→</span></a>
          </section>
          }
        </div>

        @if (showProUpsell()) {
          <a routerLink="/tarifs" fragment="associes" class="flex items-center justify-between gap-3 rounded-[1.125rem] bg-white px-4 py-3 text-sm ring-1 ring-border transition-colors hover:bg-secondary sm:justify-start sm:px-5 sm:py-4 sm:text-base">
            <span class="font-semibold text-primary">Besoin de plus de contacts ?</span>
            <span class="whitespace-nowrap font-semibold text-accent">Découvrir PRO&nbsp;<span aria-hidden="true">→</span></span>
          </a>
        }
      </div>
    </div>
  `
})
export class DashboardComponent {
  readonly associateHighlights = associateHighlights;
  private readonly auth = inject(AuthService);
  private readonly messaging = inject(MessagingService);
  private readonly matchingService = inject(MatchingService);
  private readonly maService = inject(MaService);
  private readonly notifications = inject(NotificationService);
  private readonly favorites = inject(FavoritesService);
  private readonly projects = inject(ProjectService);
  private readonly listingAccess = inject(ListingAccessService);
  private readonly statsService = inject(StatsService);
  // Compte pro : fiche visible dans l'annuaire (null tant que ce n'est pas chargé).
  readonly proListed = signal<boolean | null>(null);
  // Compte pro : consultations de sa fiche sur 30 jours (null tant que ce n'est pas chargé).
  private readonly proViews = signal<number | null>(null);

  readonly currentUser = this.auth.currentUser;
  readonly isPro = computed(() => this.currentUser()?.profileType === 'pro');
  readonly teamProfile = computed(() => usesTeamMarketplace(this.currentUser()));

  projectMeta(profile: MarketplaceProfile): string {
    return [profile.sector, profile.stage].filter(Boolean).join(' · ');
  }
  readonly shortName = shortDisplayName;
  readonly firstName = computed(() => (this.currentUser()?.displayName ?? '').split(' ')[0] || 'et bienvenue');
  readonly profileComplete = computed(() => this.currentUser()?.profileComplete ?? 0);
  // Compte pro : seulement ce qui manque encore à la fiche d'annuaire (mêmes blocs que la carte « prochaine étape »).
  readonly proProfileHint = computed(() => {
    const user = this.currentUser();
    const details = user?.proDetails;
    const missing = [
      (user?.bio?.trim().length ?? 0) < 50 ? 'une présentation' : '',
      user?.photoURL ? '' : 'une photo',
      (details?.services.length ?? 0) > 0 ? '' : 'vos domaines d’intervention',
      details?.tagline.trim() ? '' : 'une accroche',
      (details?.clientTypes.length ?? 0) > 0 ? '' : 'les projets que vous accompagnez',
    ].filter(Boolean);
    if (missing.length === 0) {
      return 'Complétez votre profil pour être davantage visible';
    }
    const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} et ${missing[missing.length - 1]}` : missing[0];
    return `Ajoutez ${list} pour être davantage visible`;
  });
  readonly activities = computed(() => this.notifications.notifications().slice(0, 3));
  private readonly usesTeam = computed(() => FEATURES.associates && usesTeamMarketplace(this.currentUser()));
  // Seuls les porteurs de projet ont une limite de contacts en FREE ; un associé écrit sans limite.
  readonly showProUpsell = computed(() => hasUsage(this.currentUser(), 'projet') && (this.currentUser()?.plan ?? 'FREE') === 'FREE');

  private readonly ownProject = signal<EditableProject | null>(null);
  private readonly listings = signal<MaListingData[]>([]);
  private readonly profiles = signal<MarketplaceProfile[]>([]);
  private readonly unlockedCount = signal<number | null>(null);
  private readonly myListingsCount = signal<number | null>(null);
  // Annonces du membre (brouillons compris), chargées même sans l'objectif « Vendre » : un contenu existant suffit.
  private readonly myListings = signal<MaListing[]>([]);
  private readonly unlocksByListing = signal<Map<string, number>>(new Map());
  // Demandes d'accès en attente (dossiers renforcés) : « Répondre aux demandes » d'abord.
  private readonly inquiriesByListing = signal<Map<string, number>>(new Map());
  readonly sellerOnly = computed(() => isSellerOnly(this.currentUser(), !!this.ownProject()));
  readonly buyerOnly = computed(() => isBuyerOnly(this.currentUser(), !!this.ownProject()));
  readonly searchProgress = computed(() => repriseSearchProgress(this.currentUser()));
  readonly sellerCard = computed(() => {
    const best = mostRelevantListing(this.myListings(), id => this.unlocksByListing().get(id) ?? 0, id => this.inquiriesByListing().get(id) ?? 0);
    return best ? { ...best, others: this.myListings().length - 1 } : null;
  });

  readonly subtitle = computed(() => {
    const user = this.currentUser();
    if (user?.profileType === 'pro') {
      return 'Votre fiche dans l’annuaire et vos échanges';
    }
    if (hasUsage(user, 'projet')) {
      return 'Votre projet avance ici';
    }
    if (hasUsage(user, 'cession') && !hasUsage(user, 'reprise')) {
      return 'Suivez votre cession et vos échanges';
    }
    return 'Retrouvez vos favoris, vos échanges et vos prochaines étapes';
  });

  // Prochaine étape selon les objectifs : projet à présenter, profil d'associé à compléter, annonce à déposer.
  // Étapes proposées selon les objectifs ; le membre peut en masquer (sans toucher à ses objectifs ni à ses accès).
  readonly nextStep = computed<NextStep | null>(() => {
    const dismissed = this.dismissedSteps();
    return this.candidateSteps().find(step => !dismissed.includes(step.id)) ?? null;
  });
  private readonly candidateSteps = computed<NextStep[]>(() => {
    const user = this.currentUser();
    const steps: NextStep[] = [];
    if (!user) {
      return steps;
    }
    // Compte pro : sa fiche dans l'annuaire, seule chose qui le rend visible (activation, puis présentation).
    if (user.profileType === 'pro') {
      const listed = this.proListed();
      const presented = (user.bio?.trim().length ?? 0) >= 50;
      if (FEATURES.pros && listed === false) {
        steps.push({
          id: 'pro-annuaire',
          eyebrow: 'Votre prochaine étape',
          title: 'Apparaissez dans l’annuaire des professionnels',
          text: 'Les cédants et les repreneurs y cherchent un expert-comptable, un avocat ou un cabinet de cession. Le premier mois est offert',
          cta: 'Activer ma fiche',
          path: '/tarifs',
          fragment: 'pros',
          steps: [
            { label: 'Compte créé', done: true },
            { label: 'Présentation', done: presented },
            { label: 'Fiche activée', done: false },
          ],
        });
      } else if (FEATURES.pros && listed) {
        // Fiche de l'annuaire : chaque bloc renseigné apparaît sur /pros/:id (pro-details.ts).
        const details = user.proDetails;
        const items = [
          { label: 'Présentation', done: presented },
          { label: 'Photo', done: !!user.photoURL },
          { label: 'Domaines', done: (details?.services.length ?? 0) > 0 },
          { label: 'Accroche et projets', done: !!details?.tagline.trim() && (details?.clientTypes.length ?? 0) > 0 },
        ];
        if (items.some(item => !item.done)) {
          steps.push({
            id: 'pro-fiche',
            eyebrow: 'Votre prochaine étape',
            title: 'Complétez votre fiche dans l’annuaire',
            text: 'Votre présentation, une photo, vos domaines d’intervention et les projets que vous accompagnez aident les cédants et les repreneurs à vous choisir',
            cta: 'Compléter ma fiche',
            path: '/profil/modifier',
            steps: items,
          });
        }
      }
      return steps;
    }
    const project = this.ownProject();
    if (FEATURES.associates && hasUsage(user, 'projet') && !project?.isActive) {
      const presented = isProjectPresented(project);
      steps.push({
        id: 'projet',
        eyebrow: 'Votre prochaine étape',
        title: 'Présentez votre projet aux futurs associés',
        text: 'Décrivez votre idée, votre avancement et les compétences recherchées. Un brouillon présenté suffit déjà pour écrire aux associés',
        cta: presented ? 'Publier mon projet' : 'Compléter mon projet',
        path: '/mon-projet',
        steps: [
          { label: 'Présentation', done: !!project && project.description.trim().length >= 50 },
          { label: 'Associés recherchés', done: !!project && seeksAssociates(project) },
          { label: 'Publication', done: !!project?.isActive },
        ],
      });
    }
    if (FEATURES.associates && hasUsage(user, 'associe') && !user.associateOfferedAt) {
      const complete = isAssociateProfileComplete(user);
      const investor = isInvestorAssociate(user.associateDetails);
      steps.push({
        id: 'associe',
        eyebrow: 'Votre prochaine étape',
        title: investor ? 'Présentez-vous aux porteurs de projet' : 'Proposez vos compétences aux porteurs de projet',
        text: investor
          ? 'Un intitulé et une courte présentation suffisent pour écrire aux porteurs : votre apport remplace les compétences. Rendez ensuite votre profil visible si vous le souhaitez'
          : 'Un intitulé, vos compétences et une courte présentation suffisent pour écrire aux porteurs. Rendez ensuite votre profil visible si vous le souhaitez',
        cta: complete ? 'Rendre mon profil visible' : 'Compléter mon profil d’associé',
        path: '/profil/associe',
        steps: [
          { label: 'Intitulé', done: !!user.profileTitle?.trim() },
          { label: investor ? 'Apport' : 'Compétences', done: bringsSkillOrContribution(user) },
          { label: 'Présentation', done: (user.bio?.trim().length ?? 0) >= 50 },
        ],
      });
    }
    if (FEATURES.associates && user.associateOfferedAt) {
      // Profil proposé : la fiche d'associé se complète (photo obligatoire pour apparaître dans la recherche).
      const details = user.associateDetails;
      const items = [
        { label: 'Photo', done: !!user.photoURL },
        { label: 'Présentation', done: (user.bio?.trim().length ?? 0) >= 50 },
        { label: 'Projet souhaité', done: !!details?.wantedProject.trim() && !!details?.role },
        { label: 'Secteurs et mobilité', done: (details?.sectors.length ?? 0) > 0 && !!details?.mobility },
      ];
      if (items.some(item => !item.done)) {
        steps.push({
          id: 'associe-fiche',
          eyebrow: 'Votre prochaine étape',
          title: user.photoURL ? 'Complétez votre fiche d’associé' : 'Ajoutez une photo pour apparaître dans la recherche',
          text: 'Les porteurs de projet lisent votre présentation, le projet que vous souhaitez rejoindre, vos secteurs et votre mobilité avant de vous écrire',
          cta: 'Compléter ma fiche',
          path: '/profil/associe',
          steps: items,
        });
      }
    }
    if (hasUsage(user, 'cession') && this.myListingsCount() !== null && this.myListings().length === 0) {
      steps.push({
        id: 'cession',
        eyebrow: 'Votre prochaine étape',
        title: 'Déposez votre annonce, gratuitement',
        text: 'Activité, chiffres, prix et coordonnées réservées aux repreneurs. Votre annonce reste anonyme et est relue avant publication',
        cta: 'Déposer une annonce',
        path: '/ma/deposer',
        steps: [],
      });
    }
    return steps;
  });

  // Suggestions masquées, gardées dans ce navigateur pour ce membre.
  readonly dismissedSteps = signal<string[]>([]);
  readonly lastDismissed = signal<string | null>(null);

  dismissStep(id: string): void {
    this.saveDismissed([...this.dismissedSteps(), id]);
    this.lastDismissed.set(id);
  }

  undoDismiss(): void {
    const id = this.lastDismissed();
    if (id) {
      this.saveDismissed(this.dismissedSteps().filter(item => item !== id));
      this.lastDismissed.set(null);
    }
  }

  private dismissedKey(): string {
    return `gofounders.dismissed-steps.${this.currentUser()?.uid ?? 'anonyme'}`;
  }

  private saveDismissed(ids: string[]): void {
    this.dismissedSteps.set(ids);
    try {
      localStorage.setItem(this.dismissedKey(), JSON.stringify(ids));
    } catch {
      // Stockage indisponible : la suggestion reste masquée jusqu'au rechargement.
    }
  }

  stepsDone(steps: ReadonlyArray<{ done: boolean }>): number {
    return steps.filter(item => item.done).length;
  }

  readonly tiles = computed<Tile[]>(() => {
    const user = this.currentUser();
    const quota = this.messaging.quota();
    const tiles: Tile[] = [{ value: String(this.messaging.unreadCount()), label: 'messages non lus', path: '/messages', icon: 'messages' }];
    // Compte pro : sa fiche dans l'annuaire (état, puis consultations), à la place des favoris et des dossiers.
    if (user?.profileType === 'pro') {
      if (FEATURES.pros) {
        const listed = this.proListed();
        const views = this.proViews();
        tiles.push(listed
          ? { value: 'Visible', label: 'ma fiche dans l’annuaire', path: `/pros/${user.uid}`, icon: 'file' }
          : { value: listed === null ? '…' : 'À activer', label: 'ma fiche dans l’annuaire', path: '/tarifs', fragment: 'pros', icon: 'file' });
        if (listed) {
          tiles.push({ value: views === null ? '…' : String(views), label: 'consultations de ma fiche (30 jours)', path: `/pros/${user.uid}`, icon: 'eye' });
        }
      }
      return tiles;
    }
    if (quota?.contactsLimit !== null && quota?.contactsLimit !== undefined && hasUsage(user, 'projet')) {
      tiles.push({ value: String(Math.max(0, quota.contactsLimit - quota.contactsUsed)), label: 'contacts disponibles ce mois-ci', path: '/recherche', icon: 'users' });
    } else {
      tiles.push({ value: String(this.favorites.count()), label: 'favoris enregistrés', path: '/favoris', icon: 'heart' });
    }
    if (FEATURES.associates && profileTabsFor(user, !!this.ownProject()).projet) {
      const project = this.ownProject();
      tiles.push({ value: project ? (project.isActive ? 'Publié' : 'Brouillon') : 'À créer', label: 'mon projet', path: '/mon-projet', icon: 'file' });
    } else if (hasUsage(user, 'cession') || this.myListings().length > 0) {
      tiles.push({ value: this.myListingsCount() === null ? '…' : String(this.myListingsCount()), label: 'annonces en ligne', path: '/ma/mes-annonces', icon: 'building' });
    } else if (hasUsage(user, 'associe') && !hasUsage(user, 'reprise') && (this.unlockedCount() ?? 0) === 0) {
      // Associé : la visibilité de son profil compte plus que des dossiers d'entreprise qu'il n'achète pas.
      tiles.push({ value: offersAssociateProfile(user) && !!user?.photoURL ? 'Visible' : 'Masqué', label: 'mon profil d’associé', path: '/profil/associe', icon: 'users' });
    } else {
      tiles.push({ value: this.unlockedCount() === null ? '…' : String(this.unlockedCount()), label: 'dossiers débloqués', path: '/ma/dossiers', icon: 'building' });
    }
    return tiles;
  });

  readonly favoriteCards = computed(() => buildFavoriteCards(this.favorites.all(), this.listings(), this.profiles()).slice(0, 3));

  // Suggestions : associés pour qui a un projet, projets pour qui veut en rejoindre un, sinon des entreprises.
  private readonly suggestionSide = computed<'talent' | 'entrepreneur' | null>(() => {
    const user = this.currentUser();
    if (!this.usesTeam()) {
      return null;
    }
    return hasUsage(user, 'projet') || !hasUsage(user, 'associe') ? 'talent' : 'entrepreneur';
  });
  readonly suggestionsTitle = computed(() =>
    this.suggestionSide() === 'talent' ? 'Des associés à découvrir' : this.suggestionSide() === 'entrepreneur' ? 'Des projets qui recrutent' : 'Des entreprises à reprendre');
  readonly suggestionsLink = computed(() => (this.suggestionSide() ? '/recherche' : '/ma'));
  readonly suggestedProfiles = computed(() => {
    const side = this.suggestionSide();
    return side ? this.profiles().filter(profile => profile.profileType === side).sort((a, b) => b.match - a.match).slice(0, 3) : [];
  });
  readonly suggestedListings = computed(() => (this.suggestionSide() ? [] : this.listings().slice(0, 3)));

  constructor() {
    void this.load();
  }

  kindLabel(kind: keyof typeof KIND_LABELS): string {
    return KIND_LABELS[kind];
  }

  markActivityAsRead(notificationId: string): void {
    this.notifications.markAsRead(notificationId);
  }

  private async load(): Promise<void> {
    await this.auth.ensureSessionReady();
    const user = this.currentUser();
    if (!user) {
      return;
    }
    void this.messaging.refreshQuota();
    try {
      this.dismissedSteps.set(JSON.parse(localStorage.getItem(this.dismissedKey()) ?? '[]') as string[]);
    } catch {
      this.dismissedSteps.set([]);
    }
    if (user.profileType === 'pro') {
      // Compte pro : ni suggestions ni favoris, seulement l'état de sa fiche dans l'annuaire.
      if (FEATURES.pros) {
        const stats = await this.statsService.getProStats();
        this.proListed.set(stats.is_listed);
        this.proViews.set(stats.profile_views_period);
      }
      return;
    }
    const [listings, profiles, project] = await Promise.all([
      this.maService.getListingCards(),
      // Profils et projets : suggestions, et cartes des favoris de projets et d'associés.
      FEATURES.associates ? this.matchingService.getMarketplaceProfilesForSearch() : Promise.resolve<MarketplaceProfile[]>([]),
      // Projet existant (brouillon compris) : la tuile « mon projet » reste, même sans l'objectif (profileTabsFor).
      FEATURES.associates ? this.projects.getOwnedProject(user.uid) : Promise.resolve(null),
      this.favorites.ensureLoaded(),
    ]);
    this.listings.set(listings);
    this.profiles.set(profiles);
    this.ownProject.set(project);
    const [mine, received, inquiries] = await Promise.all([
      this.maService.getMyListings(),
      this.listingAccess.listReceived(),
      this.listingAccess.listReceivedInquiries(),
    ]);
    this.myListings.set(mine);
    this.myListingsCount.set(mine.filter(listing => listing.status === 'active' && !!listing.reviewedAt).length);
    const counts = new Map<string, number>();
    for (const request of received.filter(entry => entry.unlocked)) {
      counts.set(request.listing_id, (counts.get(request.listing_id) ?? 0) + 1);
    }
    this.unlocksByListing.set(counts);
    const pending = new Map<string, number>();
    for (const inquiry of inquiries) {
      pending.set(inquiry.listing_id, (pending.get(inquiry.listing_id) ?? 0) + 1);
    }
    this.inquiriesByListing.set(pending);
    this.unlockedCount.set((await this.listingAccess.listMyUnlocked()).length);
  }
}
