import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { FEATURES } from '../../../core/config/features';
import { MemberDiscoverAction, MemberNavItem, buildMemberNav, isMemberNavActive, memberDiscoverActions } from '../../../core/config/member-nav';
import { usagesOf } from '../../../core/models/user.model';
import { NavStateService } from '../../../core/services/nav-state.service';
import { AuthService } from '../../../core/services/auth.service';
import { MessagingService } from '../../../core/services/messaging.service';
import { MaService } from '../../../core/services/ma.service';
import { MatchingService } from '../../../core/services/matching.service';
import { MaListingData, MarketplaceProfile } from '../../../core/data/mock-platform.data';
import { NotificationMenuComponent } from '../notification-menu/notification-menu.component';
import { UserMenuComponent } from '../user-menu/user-menu.component';
import { MemberNavIconComponent } from '../member-nav-icon/member-nav-icon.component';

// Espace membre (V3) : bandeau bleu nuit à gauche (ordinateur) ou tiroir (mobile), et une barre haute avec les
// notifications et le compte. Les pages gardent leur propre contenu ; la barre haute fait 64 px comme celle du site.
@Component({
  selector: 'app-member-shell',
  standalone: true,
  imports: [RouterLink, NotificationMenuComponent, UserMenuComponent, MemberNavIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Barre haute : menu (mobile), notifications, compte -->
    <header class="fixed left-0 right-0 top-0 z-[90] flex h-16 items-center gap-3 border-b border-border bg-white px-4 sm:px-6 lg:left-64">
      <button type="button" (click)="drawerOpen.set(true)" class="-ml-1 rounded-lg p-1.5 text-muted-foreground hover:text-primary lg:hidden" aria-label="Ouvrir le menu" [attr.aria-expanded]="drawerOpen()">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
      </button>
      <a routerLink="/dashboard" class="flex items-center gap-2 lg:hidden">
        <span class="brand-logo-mark h-8 w-8"><img src="/assets/images/foundeel-logo-256.png" alt="" class="h-full w-full object-contain"></span>
        <span class="font-display text-lg font-bold text-primary">Found<span class="text-[#0BD2B1]">eel</span></span>
      </a>
      <!-- Recherche globale : entreprises, noms des projets et des associés, pages de l'espace membre. -->
      <div class="relative ml-2 hidden max-w-md flex-1 md:block" (focusin)="openSearch()">
        <label for="global-search" class="sr-only">Rechercher sur Foundeel</label>
        <svg class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="global-search" type="search" autocomplete="off" [value]="query()" (input)="query.set($any($event.target).value); openSearch()" (keydown.enter)="goFirst()"
               placeholder="Rechercher une entreprise, un projet, une page…" role="combobox" [attr.aria-expanded]="searchOpen() && !!query().trim()" aria-controls="global-search-results"
               class="h-10 w-full rounded-lg border border-transparent bg-secondary pl-10 pr-3 text-sm outline-none transition-colors focus:border-accent focus:bg-white">
        @if (searchOpen() && query().trim()) {
          <div id="global-search-results" class="absolute left-0 right-0 top-full z-10 mt-2 max-h-[26rem] overflow-y-auto rounded-xl bg-white p-2 shadow-xl ring-1 ring-border" role="listbox">
            @for (group of results(); track group.label) {
              <p class="px-2 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">{{ group.label }}</p>
              @for (item of group.items; track item.link) {
                <a [routerLink]="item.link" (click)="closeSearch()" role="option" class="block rounded-lg px-2 py-2 hover:bg-secondary">
                  <span class="block truncate text-sm font-semibold text-primary">{{ item.title }}</span>
                  @if (item.subtitle) { <span class="block truncate text-xs text-muted-foreground">{{ item.subtitle }}</span> }
                </a>
              }
            } @empty {
              <p class="px-2 py-3 text-sm text-muted-foreground">Aucun résultat pour « {{ query().trim() }} »</p>
            }
            @if (associatesEnabled) {
              <a routerLink="/recherche" (click)="closeSearch()" class="mt-1 block rounded-lg border-t border-border px-2 pb-1 pt-2.5 text-sm font-semibold text-accent hover:underline">Explorer les associés et projets <span aria-hidden="true">→</span></a>
            }
          </div>
        }
      </div>
      <a routerLink="/" class="ml-auto hidden text-sm font-medium text-primary transition-colors hover:text-accent lg:inline">Voir le site</a>
      <a routerLink="/messages" class="hidden text-sm font-medium text-primary transition-colors hover:text-accent lg:ml-5 lg:inline">Messages</a>
      <div class="ml-auto flex items-center gap-3 sm:ml-4">
        <app-notification-menu />
        <app-user-menu avatarClass="h-10 w-10" />
      </div>
    </header>

    <!-- Bandeau (ordinateur) et tiroir (mobile) -->
    @if (drawerOpen()) {
      <div class="fixed inset-0 z-[110] bg-primary/40 lg:hidden" (click)="drawerOpen.set(false)" aria-hidden="true"></div>
    }
    <aside class="fixed bottom-0 left-0 top-0 z-[120] flex w-64 flex-col bg-primary text-white transition-transform lg:z-[95] lg:translate-x-0"
           [class]="drawerOpen() ? 'translate-x-0' : '-translate-x-full'" aria-label="Espace membre"
           [attr.inert]="drawerOpen() || isDesktop() ? null : ''">
      <div class="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <a routerLink="/dashboard" class="flex items-center gap-2.5">
          <span class="brand-logo-mark h-9 w-9"><img src="/assets/images/foundeel-logo-256.png" alt="Logo Foundeel" class="h-full w-full object-contain"></span>
          <span class="font-display text-xl font-extrabold">Found<span class="text-[#0BD2B1]">eel</span></span>
        </a>
        <button type="button" (click)="drawerOpen.set(false)" class="-mr-2 rounded-lg p-2 text-white/70 hover:text-white lg:hidden" aria-label="Fermer le menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>

      <nav class="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Navigation de l'espace membre" [attr.aria-busy]="navStatus() === 'loading'">
        @if (navStatus() === 'loading') {
          <!-- Chargement : emplacements vides, jamais le menu complet qui se réduirait ensuite. -->
          @for (slot of [1, 2, 3, 4, 5]; track slot) {
            <div class="flex items-center gap-3 px-3 py-2.5" aria-hidden="true">
              <span class="h-5 w-5 rounded bg-white/10"></span>
              <span class="h-3 flex-1 rounded bg-white/10" [style.max-width.%]="50 + slot * 8"></span>
            </div>
          }
          <span class="sr-only">Chargement du menu</span>
        } @else {
          @for (item of items(); track item.id) {
            <a [routerLink]="item.path" (click)="drawerOpen.set(false)" [attr.aria-current]="isActive(item) ? 'page' : null"
               class="flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[length:calc(0.95rem*var(--text-scale,1))] font-medium transition-colors"
               [class]="isActive(item) ? 'bg-accent text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'">
              <app-member-nav-icon [icon]="item.icon" />
              <span class="flex-1">{{ item.label }}</span>
              @if (item.badge) {
                <span class="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold text-primary">{{ item.badge }}<span class="sr-only"> non lus</span></span>
              }
            </a>
          }
          @if (navStatus() === 'error') {
            <div class="mt-2 rounded-lg bg-white/5 px-3 py-2.5 text-sm text-white/75" role="status">
              Menu incomplet
              <button type="button" (click)="retryNav()" class="ml-1 font-semibold text-white underline-offset-2 hover:underline">Réessayer</button>
            </div>
          }
        }
      </nav>

      @if (!isPro() && navStatus() !== 'loading' && discoverActions().length > 0) {
        <!-- Découvrir d'autres usages : chaque action ouvre son parcours, sans toucher aux objectifs. -->
        <div class="border-t border-white/10 px-3 pt-3">
          <button type="button" (click)="discoverOpen.set(!discoverOpen())" [attr.aria-expanded]="discoverOpen()" aria-controls="member-discover"
                  class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg>
            <span class="flex-1">Découvrir d’autres usages</span>
            <svg class="transition-transform" [class.rotate-180]="discoverOpen()" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>
          </button>
          @if (discoverOpen()) {
            <ul id="member-discover" class="mt-1 space-y-0.5 pb-1">
              @for (action of discoverActions(); track action.id) {
                <li>
                  <a [routerLink]="action.path" (click)="closeDiscover()" class="block rounded-lg px-3 py-2 transition-colors hover:bg-white/10">
                    <span class="block text-sm font-semibold text-white">{{ action.label }}</span>
                    <span class="block text-xs text-white/60">{{ action.description }}</span>
                  </a>
                </li>
              }
            </ul>
          }
        </div>
      }

      <a [routerLink]="profilePath()" (click)="drawerOpen.set(false)" class="m-3 flex items-center gap-3 rounded-xl border-t border-white/10 bg-white/5 p-3 transition-colors hover:bg-white/10">
        <span class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white/15 font-semibold">{{ initials() }}</span>
        <span class="min-w-0">
          <span class="block truncate text-sm font-semibold">{{ displayName() }}</span>
          <span class="mt-0.5 inline-block rounded-full bg-accent px-2 py-0.5 text-xs font-semibold">{{ plan() }}</span>
        </span>
      </a>
    </aside>
  `,
})
export class MemberShellComponent {
  private readonly auth = inject(AuthService);
  private readonly messaging = inject(MessagingService);
  private readonly router = inject(Router);
  private readonly ma = inject(MaService);
  private readonly matching = inject(MatchingService);

  readonly drawerOpen = signal(false);
  // Sur mobile, le tiroir fermé sort de l'écran : inert l'écarte aussi du clavier et des lecteurs d'écran.
  private readonly desktopQuery = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 1024px)') : null;
  readonly isDesktop = signal(this.desktopQuery?.matches ?? true);
  private readonly watchDesktop = (() => {
    const onChange = (event: MediaQueryListEvent) => this.isDesktop.set(event.matches);
    this.desktopQuery?.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => this.desktopQuery?.removeEventListener('change', onChange));
  })();
  private readonly url = toSignal(
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd), map(event => event.urlAfterRedirects)),
    { initialValue: this.router.url },
  );

  readonly displayName = computed(() => this.auth.currentUser()?.displayName ?? 'Mon compte');
  readonly initials = this.auth.initials;
  // Compte pro : son offre d'associé (FREE, PRO) ne le concerne pas.
  readonly plan = computed(() => {
    const user = this.auth.currentUser();
    if (user?.profileType === 'pro') {
      return 'Compte pro';
    }
    return { FREE: 'Offre gratuite', PRO: 'Offre PRO', PREMIUM: 'Offre PREMIUM' }[user?.plan ?? 'FREE'];
  });
  readonly profilePath = computed(() => {
    const uid = this.auth.currentUser()?.uid;
    return uid ? `/profil/${uid}` : '/profil/modifier';
  });

  private readonly navState = inject(NavStateService);
  readonly isPro = computed(() => this.auth.currentUser()?.profileType === 'pro');
  // Compte pro : menu fixe, sans attendre les contenus.
  readonly navStatus = computed(() => (this.isPro() ? 'ready' : this.navState.status()));
  readonly items = computed<MemberNavItem[]>(() =>
    buildMemberNav({
      profilePath: this.profilePath(), isAdmin: this.auth.isAdmin(), unread: this.messaging.unreadCount(), isPro: this.isPro(),
      usages: usagesOf(this.auth.currentUser()), flags: this.navState.status() === 'ready' ? this.navState.flags() : null,
    }));
  readonly discoverOpen = signal(false);
  // Actions qui ne doublent pas une rubrique déjà dans le menu.
  readonly discoverActions = computed<MemberDiscoverAction[]>(() => {
    const ids = new Set(this.items().map(item => item.id));
    const usages = usagesOf(this.auth.currentUser());
    return memberDiscoverActions().filter(action =>
      !(action.id === 'explorer' && ids.has('reprendre'))
      && !(action.id === 'projet' && ids.has('projet'))
      && !(action.id === 'associe' && usages.includes('associe')));
  });

  retryNav(): void {
    this.navState.retry();
  }

  closeDiscover(): void {
    this.discoverOpen.set(false);
    this.drawerOpen.set(false);
  }

  isActive(item: MemberNavItem): boolean {
    return isMemberNavActive(item, this.url(), this.profilePath());
  }

  @HostListener('document:keydown.escape')
  closeDrawer(): void {
    this.drawerOpen.set(false);
    this.searchOpen.set(false);
  }

  // Recherche globale ------------------------------------------------------------------------------------------
  readonly associatesEnabled = FEATURES.associates;
  readonly query = signal('');
  readonly searchOpen = signal(false);
  private readonly searchListings = signal<MaListingData[]>([]);
  private readonly searchProfiles = signal<MarketplaceProfile[]>([]);
  private searchLoaded = false;

  readonly results = computed<Array<{ label: string; items: Array<{ title: string; subtitle: string; link: string }> }>>(() => {
    const words = this.normalize(this.query()).split(/\s+/).filter(Boolean);
    if (!words.length) {
      return [];
    }
    const matches = (text: string) => words.every(word => this.normalize(text).includes(word));
    const pages = this.items()
      .filter(item => matches(item.label))
      .map(item => ({ title: item.label, subtitle: '', link: item.path }));
    const listings = this.searchListings()
      .filter(listing => matches([listing.title, listing.sector, listing.region].filter(Boolean).join(' ')))
      .slice(0, 5)
      .map(listing => ({ title: listing.title || `${listing.sector}, ${listing.region}`, subtitle: `${listing.sector} · ${listing.region}`, link: `/ma/annonce/${listing.id}` }));
    // Noms et intitulés seulement : la recherche par compétences reste la recherche avancée de l'offre PRO.
    const projects = this.searchProfiles()
      .filter(profile => profile.profileType === 'entrepreneur' && matches(profile.displayName))
      .slice(0, 4)
      .map(profile => ({ title: profile.displayName, subtitle: [profile.sector, profile.location].filter(Boolean).join(' · '), link: `/profil/${profile.id}` }));
    const associates = this.searchProfiles()
      .filter(profile => profile.profileType === 'talent' && matches([profile.displayName, profile.title].join(' ')))
      .slice(0, 4)
      .map(profile => ({ title: profile.title || profile.displayName, subtitle: [profile.displayName, profile.location].filter(Boolean).join(' · '), link: `/profil/${profile.id}` }));
    return [
      { label: 'Entreprises', items: listings },
      { label: 'Projets', items: projects },
      { label: 'Associés', items: associates },
      { label: 'Pages', items: pages },
    ].filter(group => group.items.length > 0);
  });

  async openSearch(): Promise<void> {
    this.searchOpen.set(true);
    if (this.searchLoaded) {
      return;
    }
    this.searchLoaded = true;
    const [listings, profiles] = await Promise.all([
      this.ma.getListingCards(),
      FEATURES.associates ? this.matching.getMarketplaceProfilesForSearch() : Promise.resolve<MarketplaceProfile[]>([]),
    ]);
    this.searchListings.set(listings);
    this.searchProfiles.set(profiles);
  }

  closeSearch(): void {
    this.searchOpen.set(false);
    this.query.set('');
  }

  goFirst(): void {
    const first = this.results()[0]?.items[0];
    if (first) {
      void this.router.navigateByUrl(first.link);
      this.closeSearch();
    }
  }

  @HostListener('document:click', ['$event'])
  closeOnOutside(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (this.searchOpen() && !target?.closest('#global-search, #global-search-results')) {
      this.searchOpen.set(false);
    }
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
}
