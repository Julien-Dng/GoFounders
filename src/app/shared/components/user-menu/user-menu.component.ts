import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, Input, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-user-menu',
  standalone: true,
  imports: [NgClass, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative z-[110]">
      <button
        type="button"
        [ngClass]="buttonClass"
        class="inline-flex items-center justify-center rounded-full transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-accent/20"
        aria-haspopup="menu"
        [attr.aria-expanded]="isMenuOpen()"
        aria-label="Ouvrir le menu utilisateur"
        (click)="toggleMenu($event)"
      >
        @if (showPhoto()) {
          <img
            [src]="photoUrl()"
            [alt]="'Photo de profil de ' + displayName()"
            (error)="handlePhotoError()"
            [ngClass]="avatarClass"
            class="rounded-full border border-border object-cover shadow-sm"
          >
        } @else {
          <div
            [ngClass]="avatarClass"
            class="flex items-center justify-center rounded-full bg-primary font-semibold text-white shadow-md"
          >
            {{ initials() }}
          </div>
        }
      </button>

      @if (isMenuOpen()) {
        <div
          class="absolute right-0 top-full z-[120] mt-3 w-64 overflow-hidden rounded-[1.125rem] bg-white shadow-[0_18px_50px_-12px_rgba(13,27,45,0.25)] ring-1 ring-border"
          role="menu"
          (click)="$event.stopPropagation()"
        >
          <div class="flex items-center gap-3 border-b border-border px-4 py-3.5">
            @if (showPhoto()) {
              <img
                [src]="photoUrl()"
                [alt]="'Photo de profil de ' + displayName()"
                (error)="handlePhotoError()"
                class="h-10 w-10 rounded-full border border-border object-cover"
              >
            } @else {
              <div class="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                {{ initials() }}
              </div>
            }

            <div class="min-w-0">
              <div class="truncate text-sm font-semibold text-primary">{{ displayName() }}</div>
              <span class="mt-0.5 inline-block rounded-full bg-[#EAF0FF] px-2 py-0.5 text-xs font-semibold text-accent">{{ planLabel() }}</span>
            </div>
          </div>

          <div class="p-1.5">
            <a
              [routerLink]="profileLink()"
              class="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-medium text-primary transition-colors hover:bg-secondary"
              role="menuitem"
              (click)="closeMenu()"
            >
              <span class="flex h-5 w-5 items-center justify-center text-muted-foreground" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 21a8 8 0 0 0-16 0"/>
                  <circle cx="12" cy="8" r="4"/>
                </svg>
              </span>
              <span>Mon profil</span>
            </a>

            <a
              routerLink="/messages"
              class="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-medium text-primary transition-colors hover:bg-secondary"
              role="menuitem"
              (click)="closeMenu()"
            >
              <span class="flex h-5 w-5 items-center justify-center text-muted-foreground" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
              </span>
              <span>Messages</span>
            </a>

            <!-- Offre et facturation : ici plutôt que dans le bandeau (rarement utile au quotidien). -->
            <a
              routerLink="/abonnement"
              class="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-medium text-primary transition-colors hover:bg-secondary"
              role="menuitem"
              (click)="closeMenu()"
            >
              <span class="flex h-5 w-5 items-center justify-center text-muted-foreground" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="5" width="20" height="14" rx="2"/>
                  <path d="M2 10h20"/>
                </svg>
              </span>
              <span>Offre et facturation</span>
            </a>

            <a
              routerLink="/parametres"
              class="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-medium text-primary transition-colors hover:bg-secondary"
              role="menuitem"
              (click)="closeMenu()"
            >
              <span class="flex h-5 w-5 items-center justify-center text-muted-foreground" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09A1.65 1.65 0 0 0 10.09 3H10a2 2 0 1 1 4 0h-.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09A1.65 1.65 0 0 0 21 10.09V10a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
              </span>
              <span>Paramètres</span>
            </a>

            <div class="my-1 border-t border-border"></div>

            <button
              type="button"
              class="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/5"
              role="menuitem"
              (click)="openLogoutConfirm()"
            >
              <span class="flex h-5 w-5 items-center justify-center text-destructive" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                  <path d="m16 17 5-5-5-5"/>
                  <path d="M21 12H9"/>
                </svg>
              </span>
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>
      }
    </div>

    @if (isLogoutConfirmOpen()) {
      <div
        class="fixed inset-0 z-[130] flex items-center justify-center bg-primary/25 p-6 backdrop-blur-sm"
        (click)="cancelLogout()"
      >
        <div
          class="w-full max-w-md rounded-[1.125rem] bg-white p-6 shadow-[0_18px_50px_-12px_rgba(13,27,45,0.35)] ring-1 ring-border sm:p-7"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="logout-title"
          aria-describedby="logout-text"
          (click)="$event.stopPropagation()"
        >
          <div class="mb-5 flex items-center gap-3">
            <div class="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                <path d="m16 17 5-5-5-5"/>
                <path d="M21 12H9"/>
              </svg>
            </div>
            <div>
              <h3 id="logout-title" class="text-xl font-semibold text-primary">Se déconnecter ?</h3>
              <p id="logout-text" class="text-sm text-muted-foreground">Vous pourrez vous reconnecter à tout moment avec votre email</p>
            </div>
          </div>

          <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              class="rounded-[10px] border border-input bg-white px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-secondary"
              (click)="cancelLogout()"
            >
              Annuler
            </button>
            <button
              type="button"
              class="rounded-[10px] bg-destructive px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              (click)="confirmLogout()"
            >
              Oui, me déconnecter
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class UserMenuComponent {
  private readonly auth = inject(AuthService);

  @Input() avatarClass = 'h-11 w-11';
  @Input() buttonClass = '';

  readonly isMenuOpen = signal(false);
  readonly isLogoutConfirmOpen = signal(false);
  private readonly failedPhotoUrl = signal('');
  readonly currentUser = this.auth.currentUser;
  readonly photoUrl = computed(() => this.currentUser()?.photoURL?.trim() ?? '');
  readonly showPhoto = computed(() => {
    const photoUrl = this.photoUrl();
    return photoUrl.length > 0 && this.failedPhotoUrl() !== photoUrl;
  });
  readonly initials = this.auth.initials;
  readonly displayName = computed(() => this.currentUser()?.displayName ?? 'Mon compte');
  readonly userId = computed(() => this.currentUser()?.uid ?? '');
  readonly profileLink = computed(() => this.userId() ? ['/profil', this.userId()] : ['/dashboard']);
  // Compte pro à part ; sinon l'offre « trouver un associé » (même libellé que le bandeau du compte).
  readonly planLabel = computed(() => {
    const user = this.currentUser();
    if (user?.profileType === 'pro') {
      return 'Compte pro';
    }
    return { FREE: 'Offre gratuite', PRO: 'Offre PRO', PREMIUM: 'Offre PREMIUM' }[user?.plan ?? 'FREE'];
  });

  @HostListener('document:click')
  handleDocumentClick(): void {
    this.closeMenu();
  }

  @HostListener('document:keydown.escape')
  handleEscape(): void {
    this.closeMenu();
    this.isLogoutConfirmOpen.set(false);
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    this.isMenuOpen.update(isOpen => !isOpen);
  }

  closeMenu(): void {
    this.isMenuOpen.set(false);
  }

  handlePhotoError(): void {
    this.failedPhotoUrl.set(this.photoUrl());
  }

  openLogoutConfirm(): void {
    this.closeMenu();
    this.isLogoutConfirmOpen.set(true);
  }

  cancelLogout(): void {
    this.isLogoutConfirmOpen.set(false);
  }

  async confirmLogout(): Promise<void> {
    this.isLogoutConfirmOpen.set(false);
    await this.auth.signOut();
  }
}
