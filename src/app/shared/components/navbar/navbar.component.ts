import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { FEATURES } from '../../../core/config/features';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth.service';
import { UserMenuComponent } from '../user-menu/user-menu.component';
import { NotificationMenuComponent } from '../notification-menu/notification-menu.component';
import { MemberNavIconComponent } from '../member-nav-icon/member-nav-icon.component';
import { MemberDiscoverAction, MemberNavItem, buildMemberNav, isMemberNavActive, memberDiscoverActions } from '../../../core/config/member-nav';
import { usagesOf } from '../../../core/models/user.model';
import { NavStateService } from '../../../core/services/nav-state.service';
import { MessagingService } from '../../../core/services/messaging.service';

type DrawerIcon = 'home' | 'search' | 'users' | 'chart' | 'credit-card';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, UserMenuComponent, NotificationMenuComponent, MemberNavIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!isHidden()) {
      <nav class="fixed top-0 left-0 right-0 z-[100] overflow-visible border-b" [class]="onDark() ? 'border-white/10 bg-primary' : 'border-border bg-white'">

          <!-- Hamburger aligné avec la flèche retour (left-6 = 24px du bord) -->
          <button
            type="button"
            (click)="toggleDrawer($event)"
            [class]="auth.isAuthenticated()
              ? 'absolute left-4 top-0 z-10 flex h-14 items-center sm:h-16 px-1 transition-colors sm:left-6 ' + (onDark() ? 'text-white/70 hover:text-white' : 'text-muted-foreground hover:text-foreground')
              : 'absolute left-4 top-0 z-10 flex h-14 items-center sm:h-16 px-1 transition-colors lg:hidden ' + (onDark() ? 'text-white/70 hover:text-white' : 'text-muted-foreground hover:text-foreground')"
            aria-label="Ouvrir le menu"
            [attr.aria-expanded]="drawerOpen()"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>

        <div class="mx-auto flex h-14 max-w-[78rem] sm:h-16 items-center overflow-visible pl-12 pr-4 sm:pl-16 md:pr-6" [class]="auth.isAuthenticated() ? 'xl:pr-0 min-[1400px]:pl-0' : 'xl:px-0'">

          <!-- Logo -->
          <a [routerLink]="logoLink()" class="group flex flex-shrink-0 items-center gap-2.5 px-2 sm:px-4 xl:px-0">
            <div class="brand-logo-mark h-8 w-8 flex-shrink-0">
              <img
                src="/assets/images/gofounders-logo-256.png"
                alt="Logo GoFounders"
                class="h-full w-full object-contain"
              >
            </div>
            <span class="font-display truncate text-xl font-bold" [class]="onDark() ? 'text-white' : 'text-primary'">GoFounders</span>
          </a>

          <!-- Nav links (center) -->
          <div class="hidden flex-1 items-center justify-center gap-5 lg:flex xl:gap-8">
            @for (link of navLinks(); track link.href) {
              <a
                [routerLink]="link.href"
                routerLinkActive="is-active"
                #rla="routerLinkActive"
                class="whitespace-nowrap py-2 text-sm font-semibold transition-colors"
                [class]="onDark() ? (rla.isActive ? 'text-white' : 'text-white/75 hover:text-white') : (rla.isActive ? 'text-accent' : 'text-primary hover:text-accent')"
              >@if (link.href === '/pros') {<span class="xl:hidden">Annuaire</span><span class="hidden xl:inline">{{ link.label }}</span>} @else {{{ link.label }}}</a>
            }
          </div>

          <!-- Right actions -->
          <div class="ml-auto hidden items-center gap-3 px-2 md:flex lg:ml-0 lg:pl-8 lg:pr-0">
            @if (auth.isAuthenticated()) {

              <a routerLink="/dashboard" class="whitespace-nowrap px-3 py-2 text-sm font-semibold transition-colors" [class]="onDark() ? 'text-white/75 hover:text-white' : 'text-primary hover:text-accent'">
                Tableau de bord
              </a>
              <a
                routerLink="/messages"
                routerLinkActive="!text-accent"
                class="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors lg:inline-flex"
                [class]="onDark() ? 'text-white/75 hover:bg-white/10 hover:text-white' : 'text-primary hover:bg-secondary hover:text-accent'"
                aria-label="Ouvrir les messages"
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
                <span class="hidden xl:inline">Messages</span>
              </a>
              <app-notification-menu [onDark]="onDark()" />
              <app-user-menu [avatarClass]="onDark() ? 'h-11 w-11 ring-1 ring-white/30' : 'h-11 w-11'" />

            } @else {
              <a routerLink="/connexion" class="px-4 py-2 text-sm font-semibold transition-colors" [class]="onDark() ? 'text-white/85 hover:text-white' : 'text-primary hover:text-accent'">
                Connexion
              </a>
              <a routerLink="/inscription" class="rounded-[10px] bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">
                S'inscrire
              </a>
            }
          </div>

        </div>
      </nav>

      <!-- OVERLAY drawer -->
      @if (drawerOpen()) {
        <div
          class="fixed inset-0 z-[110] bg-primary/40"
          (click)="drawerOpen.set(false)"
          aria-hidden="true"
        ></div>
      }

      <!-- DRAWER -->
      <aside
        class="fixed bottom-0 left-0 top-0 z-[120] flex w-64 flex-col bg-primary text-white transition-transform duration-300 ease-in-out"
        [style.transform]="drawerOpen() ? 'translateX(0)' : 'translateX(-100%)'"
        [attr.aria-hidden]="!drawerOpen()"
        [attr.inert]="drawerOpen() ? null : ''"
        aria-label="Menu de navigation"
      >
        <div class="flex h-14 items-center justify-between border-b border-white/10 px-5 sm:h-16">
          <a routerLink="/" (click)="drawerOpen.set(false)" class="flex items-center gap-2.5">
            <span class="brand-logo-mark h-9 w-9"><img src="/assets/images/gofounders-logo-256.png" alt="Logo GoFounders" class="h-full w-full object-contain"></span>
            <span class="font-display text-xl font-extrabold">GoFounders</span>
          </a>
          <button
            type="button"
            (click)="drawerOpen.set(false)"
            class="rounded-lg p-1 text-white/70 transition-colors hover:text-white"
            aria-label="Fermer le menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-3 space-y-0.5">
          @if (auth.isAuthenticated()) {
            <!-- Membre : même navigation personnelle que le bandeau de l'espace membre (core/config/member-nav.ts) -->
            <nav aria-label="Mon espace" class="space-y-0.5" [attr.aria-busy]="memberNavStatus() === 'loading'">
              @if (memberNavStatus() === 'loading') {
                @for (slot of [1, 2, 3, 4, 5]; track slot) {
                  <div class="flex items-center gap-3 px-3 py-2.5" aria-hidden="true">
                    <span class="h-5 w-5 rounded bg-white/10"></span>
                    <span class="h-3 flex-1 rounded bg-white/10" [style.max-width.%]="50 + slot * 8"></span>
                  </div>
                }
                <span class="sr-only">Chargement du menu</span>
              }
              @for (item of memberNavStatus() === 'loading' ? [] : memberItems(); track item.id) {
                <a [routerLink]="item.path" (click)="drawerOpen.set(false)" [attr.aria-current]="isMemberActive(item) ? 'page' : null"
                   class="flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[length:calc(0.95rem*var(--text-scale,1))] font-medium transition-colors"
                   [class]="isMemberActive(item) ? 'bg-accent text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'">
                  <app-member-nav-icon [icon]="item.icon" />
                  <span class="flex-1">{{ item.label }}</span>
                  @if (item.badge) {
                    <span class="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-white">{{ item.badge }}<span class="sr-only"> non lus</span></span>
                  }
                </a>
              }
              @if (memberNavStatus() === 'error') {
                <p class="mt-2 rounded-[10px] bg-white/10 px-3 py-2.5 text-sm text-white/75" role="status">
                  Menu incomplet
                  <button type="button" (click)="retryMemberNav()" class="ml-1 font-semibold text-white underline">Réessayer</button>
                </p>
              }
            </nav>
            @if (memberNavStatus() !== 'loading' && discoverActions().length) {
              <nav aria-label="Découvrir d’autres usages" class="mt-4 space-y-0.5 border-t border-white/10 pt-4">
                <p class="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-white/50">Découvrir d’autres usages</p>
                @for (action of discoverActions(); track action.id) {
                  <a [routerLink]="action.path" (click)="drawerOpen.set(false)" class="block rounded-[10px] px-3 py-2 transition-colors hover:bg-white/10">
                    <span class="block text-sm font-medium text-white/85">{{ action.label }}</span>
                    <span class="block text-xs text-white/50">{{ action.description }}</span>
                  </a>
                }
              </nav>
            }
            @if (siteLinks().length) {
              <nav aria-label="Sur le site" class="mt-4 space-y-0.5 border-t border-white/10 pt-4">
                <p class="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-white/50">Sur le site</p>
                @for (link of siteLinks(); track link.href) {
                  <a [routerLink]="link.href" routerLinkActive="!text-white !bg-white/10" [routerLinkActiveOptions]="{ exact: true }" (click)="drawerOpen.set(false)"
                     class="block rounded-[10px] px-3 py-2 text-sm font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white">{{ link.label }}</a>
                }
              </nav>
            }
          } @else {
            @for (item of navItems(); track item.id) {
              <a
                [routerLink]="item.path"
                routerLinkActive="!bg-accent !text-white"
                [routerLinkActiveOptions]="{ exact: item.exact }"
                (click)="drawerOpen.set(false)"
                class="flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              >
                <span class="flex h-5 w-5 items-center justify-center" aria-hidden="true">
                  @switch (item.icon) {
                    @case ('home') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M3 10.5 12 3l9 7.5"/>
                        <path d="M5 9.5V21h14V9.5"/>
                      </svg>
                    }
                    @case ('search') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="11" cy="11" r="7"/>
                        <path d="m20 20-3.5-3.5"/>
                      </svg>
                    }
                    @case ('users') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                        <circle cx="9" cy="7" r="4"/>
                        <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
                        <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                      </svg>
                    }
                    @case ('chart') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M3 3v18h18"/>
                        <path d="m7 14 4-4 3 3 5-7"/>
                      </svg>
                    }
                    @case ('credit-card') {
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="2" y="5" width="20" height="14" rx="2"/>
                        <path d="M2 10h20"/>
                      </svg>
                    }
                  }
                </span>
                <span class="flex-1 text-[length:calc(0.95rem*var(--text-scale,1))] font-medium">{{ item.label }}</span>
                @if (item.badge) {
                  <span class="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-white">
                    {{ item.badge }}
                  </span>
                }
              </a>
            }
          }
        </div>

        <div class="border-t border-white/10 p-4">
          @if (auth.isAuthenticated()) {
            <a
              [routerLink]="profilePath()"
              (click)="drawerOpen.set(false)"
              class="flex items-center gap-3 rounded-[14px] bg-white/5 p-2.5 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              [attr.aria-label]="'Voir le profil de ' + displayName()"
            >
              @if (showPhoto()) {
                <img
                  [src]="photoUrl()"
                  [alt]="'Photo de profil de ' + displayName()"
                  (error)="handlePhotoError()"
                  class="h-10 w-10 flex-shrink-0 rounded-full object-cover"
                >
              } @else {
                <span class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold text-white" aria-hidden="true">
                  {{ auth.initials() }}
                </span>
              }
              <div class="min-w-0">
                <div class="truncate text-sm font-semibold">{{ displayName() }}</div>
                <span class="mt-0.5 inline-block rounded-full bg-accent px-2 py-0.5 text-xs font-semibold">{{ planLabel() }}</span>
              </div>
            </a>
          } @else {
            <div class="grid gap-2">
              <a routerLink="/connexion" (click)="drawerOpen.set(false)" class="rounded-[10px] border border-white/25 px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-white/10">Connexion</a>
              <a routerLink="/inscription" (click)="drawerOpen.set(false)" class="rounded-[10px] bg-accent px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">S'inscrire</a>
            </div>
          }
        </div>
      </aside>
    }
  `
})
export class NavbarComponent {
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  protected readonly auth = inject(AuthService);

  readonly drawerOpen = signal(false);
  // Même libellé que le bandeau de l'espace membre et le menu du compte.
  readonly planLabel = computed(() => {
    const user = this.auth.currentUser();
    if (user?.profileType === 'pro') {
      return 'Compte pro';
    }
    return { FREE: 'Offre gratuite', PRO: 'Offre PRO', PREMIUM: 'Offre PREMIUM' }[user?.plan ?? 'FREE'];
  });
  private readonly failedPhotoUrl = signal('');

  readonly displayName = computed(() => this.auth.currentUser()?.displayName ?? 'Mon compte');
  readonly photoUrl = computed(() => this.auth.currentUser()?.photoURL?.trim() ?? '');
  readonly showPhoto = computed(() => {
    const photoUrl = this.photoUrl();
    return photoUrl.length > 0 && this.failedPhotoUrl() !== photoUrl;
  });

  constructor() {
    // Mode sombre retiré : on efface un ancien choix enregistré pour revenir au thème clair.
    this.doc.documentElement.classList.remove('dark');
    try {
      localStorage.removeItem('gofounders.dark');
    } catch {
      // Stockage indisponible : rien à effacer.
    }
  }

  // Acheteurs et vendeurs n'ont pas accès à la recherche Talents & Associés.
  // « Trouver un associé » reste visible pour tous les rôles dès que le module est actif.
  private readonly hidesRecherche = computed(() => !FEATURES.associates);

  // Compte multi-usages : tout membre peut publier une annonce. Pros : « Vendre » seulement quand le compte pro
  // (publication pour leurs clients) est proposé. L'assistant IA sort de la navigation (route conservée).
  private readonly hidesVendre = computed(() => this.auth.currentUser()?.profileType === 'pro' && !FEATURES.proAccount);


  private readonly allNavLinks = [
    { href: '/ma', label: 'Entreprises' },
    { href: '/ma/deposer', label: 'Vendre' },
    { href: '/recherche', label: 'Associés & projets' },
    { href: '/pros', label: 'Annuaire des pros' },
    { href: '/tarifs', label: 'Tarifs' },
  ];

  // Visiteurs : vitrine anonyme /associes. Membres : recherche complète (consulter est ouvert à tous les membres).
  private readonly associateHref = computed(() => (this.auth.isAuthenticated() ? '/recherche' : '/associes'));

  readonly navLinks = computed(() =>
    this.allNavLinks
      .filter(link => !(link.href === '/recherche' && this.hidesRecherche()) && !(link.href === '/ma/deposer' && this.hidesVendre()) && !(link.href === '/pros' && !FEATURES.pros))
      .map(link => (link.href === '/recherche'
        ? { ...link, href: this.associateHref(), label: this.auth.isAuthenticated() ? 'Associés & projets' : link.label }
        : link))
  );

  // Visiteurs : mêmes liens que le menu ordinateur.
  private readonly allNavItems: Array<{ id: string; label: string; icon: DrawerIcon; path: string; badge: number | null; exact: boolean }> = [
    { id: 'accueil',    label: 'Accueil',      icon: 'home', path: '/',            badge: null, exact: true  },
    { id: 'ma',         label: 'Entreprises',  icon: 'search', path: '/ma',          badge: null, exact: true  },
    { id: 'vendre',     label: 'Vendre',       icon: 'chart', path: '/ma/deposer',  badge: null, exact: true  },
    { id: 'recherche',  label: 'Associés & projets', icon: 'users', path: '/associes', badge: null, exact: true  },
    { id: 'annuaire',   label: 'Annuaire des pros', icon: 'users', path: '/pros',      badge: null, exact: true  },
    { id: 'tarifs',     label: 'Tarifs',       icon: 'credit-card', path: '/tarifs',  badge: null, exact: true  },
  ];

  readonly navItems = computed(() =>
    this.allNavItems.filter(item =>
      !(item.id === 'recherche' && this.hidesRecherche())
      && !(item.id === 'vendre' && this.hidesVendre())
      && !(item.id === 'annuaire' && !FEATURES.pros)
    )
  );

  // Membre connecté : navigation personnelle partagée avec l'espace membre, puis les seuls liens du site qu'elle
  // ne contient pas déjà (Vendre, Tarifs).
  private readonly messaging = inject(MessagingService);
  readonly profilePath = computed(() => {
    const uid = this.auth.currentUser()?.uid;
    return uid ? `/profil/${uid}` : '/profil/modifier';
  });
  private readonly navState = inject(NavStateService);
  private readonly isPro = computed(() => this.auth.currentUser()?.profileType === 'pro');
  readonly memberNavStatus = computed(() => (this.isPro() ? 'ready' : this.navState.status()));
  readonly memberItems = computed<MemberNavItem[]>(() =>
    buildMemberNav({
      profilePath: this.profilePath(), isAdmin: this.auth.isAdmin(), unread: this.messaging.unreadCount(), isPro: this.isPro(),
      usages: usagesOf(this.auth.currentUser()), flags: this.navState.status() === 'ready' ? this.navState.flags() : null,
    }));
  // Mêmes actions que le bas du bandeau de l'espace membre, sans doubler le menu.
  readonly discoverActions = computed<MemberDiscoverAction[]>(() => {
    if (this.isPro()) {
      return [];
    }
    const paths = new Set(this.memberItems().map(item => item.path));
    const usages = usagesOf(this.auth.currentUser());
    return memberDiscoverActions().filter(action => !paths.has(action.path) && !(action.id === 'associe' && usages.includes('associe')));
  });
  readonly siteLinks = computed(() => {
    const taken = new Set([...this.memberItems().map(item => item.path), ...this.discoverActions().map(action => action.path)]);
    return this.navLinks().filter(link => !taken.has(link.href));
  });

  retryMemberNav(): void {
    this.navState.retry();
  }

  isMemberActive(item: MemberNavItem): boolean {
    return isMemberNavActive(item, this.currentUrl() ?? '', this.profilePath());
  }

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url)
    ),
    { initialValue: this.router.url }
  );

  // En-têtes sombres (accueil, /ma) : la barre prend la couleur encre, comme le haut de page.
  // V3 : barre du haut toujours blanche, même au-dessus des en-têtes foncés.
  // Accueil visiteur (maquette V3) : barre bleu nuit, dans la continuité du haut de page. Partout ailleurs, et pour un
  // membre connecté (cloche et menu du compte prévus sur fond clair), barre blanche.
  // Accueil : barre sombre dans le prolongement du bandeau, pour les visiteurs comme pour les membres.
  readonly onDark = computed(() => (this.currentUrl() ?? '').split(/[?#]/)[0] === '/');

  readonly isHidden = computed(() => {
    const url = this.currentUrl() ?? '';
    // Le tableau de bord utilise la même barre que les autres pages ; seul l'assistant IA garde sa mise en page.
    // Connexion et inscription (V3) : pleine page avec leur propre volet, sans barre du haut.
    return url.startsWith('/coaching-ia') || url.startsWith('/connexion') || url.startsWith('/inscription');
  });

  readonly logoLink = computed(() =>
    this.auth.isAuthenticated() ? '/dashboard' : '/'
  );

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.drawerOpen.set(false);
  }

  toggleDrawer(event: Event): void {
    event.stopPropagation();
    this.drawerOpen.update(v => !v);
  }

  handlePhotoError(): void {
    this.failedPhotoUrl.set(this.photoUrl());
  }

}
