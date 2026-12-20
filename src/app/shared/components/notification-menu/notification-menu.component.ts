import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, Input, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-notification-menu',
  standalone: true,
  imports: [NgClass, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <button
        type="button"
        (click)="toggleMenu($event)"
        class="group relative rounded-[10px] p-2 transition-colors"
        [class]="onDark ? 'hover:bg-white/10' : 'hover:bg-secondary'"
        aria-haspopup="menu"
        [attr.aria-expanded]="isMenuOpen()"
        aria-label="Ouvrir les notifications"
      >
        <svg
          class="transition-colors"
          [ngClass]="onDark ? 'text-white/75 group-hover:text-white' : 'text-muted-foreground group-hover:text-accent'"
          [class.bell-ring]="unreadCount() > 0"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/>
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
        </svg>
        @if (unreadCount() > 0) {
          <span class="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-white">
            {{ unreadCount() }}
          </span>
        }
      </button>

      @if (isMenuOpen()) {
        <div
          class="absolute right-0 z-50 mt-3 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-[1.125rem] bg-white shadow-[0_18px_50px_-12px_rgba(13,27,45,0.25)] ring-1 ring-border"
          role="menu"
          (click)="$event.stopPropagation()"
        >
          <div class="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-primary">Notifications</span>
              @if (newCount() > 0) {
                <span class="rounded-full bg-[#EAF0FF] px-2 py-0.5 text-xs font-semibold text-accent">{{ newCount() }} {{ newCount() > 1 ? 'nouvelles' : 'nouvelle' }}</span>
              }
            </div>
            <a routerLink="/dashboard" class="text-sm font-semibold text-accent hover:underline" (click)="closeMenu()">Tableau de bord</a>
          </div>

          <div class="max-h-[24rem] overflow-y-auto p-2">
            @for (notification of notifications(); track notification.id) {
              <a
                [routerLink]="notification.href"
                [queryParams]="notification.queryParams ?? null"
                class="flex gap-3 rounded-[14px] px-3 py-3 text-left transition-colors hover:bg-secondary"
                [ngClass]="notification.unread ? 'bg-[#EAF0FF]/60' : ''"
                role="menuitem"
                (click)="handleNotificationClick(notification.id)"
              >
                <span class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" [ngClass]="notification.unread ? 'bg-white text-accent ring-1 ring-[#D6E0FF]' : 'bg-secondary text-muted-foreground'" aria-hidden="true">
                  @switch (notification.kind) {
                    @case ('message') {
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                      </svg>
                    }
                    @case ('match') {
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="8"/>
                        <circle cx="12" cy="12" r="4"/>
                        <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>
                      </svg>
                    }
                    @case ('profile') {
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M20 21a8 8 0 0 0-16 0"/>
                        <circle cx="12" cy="8" r="4"/>
                      </svg>
                    }
                    @case ('ma') {
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M3 3v18h18"/>
                        <path d="m7 14 4-4 3 3 5-7"/>
                      </svg>
                    }
                  }
                </span>

                <div class="min-w-0 flex-1">
                  <div class="flex items-start justify-between gap-3">
                    <h3 class="min-w-0 truncate text-sm font-semibold text-primary">{{ notification.title }}</h3>
                    <span class="flex-shrink-0 text-xs text-muted-foreground">{{ notification.time }}</span>
                  </div>
                  <p class="mt-0.5 line-clamp-2 text-sm leading-snug text-muted-foreground">{{ notification.description }}</p>
                </div>

                @if (notification.unread) {
                  <span class="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-accent" aria-hidden="true"></span>
                  <span class="sr-only">Non lue</span>
                }
              </a>
            } @empty {
              <div class="px-4 py-8 text-center">
                <div class="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/>
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
                  </svg>
                </div>
                <p class="text-sm font-semibold text-primary">Aucune notification</p>
                <p class="mx-auto mt-1 max-w-[30ch] text-sm leading-relaxed text-muted-foreground">Messages, dossiers débloqués, relecture de vos annonces : vos alertes apparaîtront ici</p>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `
})
export class NotificationMenuComponent {
  // Barre du haut sombre (accueil) : cloche claire.
  @Input() onDark = false;
  private readonly notificationService = inject(NotificationService);

  readonly isMenuOpen = signal(false);
  readonly notifications = this.notificationService.notifications;
  readonly unreadCount = computed(() => this.notificationService.unreadCount());
  // Non lues au moment de l'ouverture : l'ouverture les marque comme lues, le compteur garde l'info.
  readonly newCount = signal(0);

  @HostListener('document:click')
  handleDocumentClick(): void {
    this.closeMenu();
  }

  @HostListener('document:keydown.escape')
  handleEscape(): void {
    this.closeMenu();
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    const shouldOpen = !this.isMenuOpen();
    this.isMenuOpen.set(shouldOpen);

    if (shouldOpen) {
      this.newCount.set(this.unreadCount());
      void this.refreshAndMarkNotificationsAsRead();
    }
  }

  closeMenu(): void {
    this.isMenuOpen.set(false);
  }

  handleNotificationClick(notificationId: string): void {
    this.notificationService.markAsRead(notificationId);
    this.closeMenu();
  }

  private async refreshAndMarkNotificationsAsRead(): Promise<void> {
    await this.notificationService.refreshNotifications();
    this.newCount.set(Math.max(this.newCount(), this.unreadCount()));

    if (this.isMenuOpen()) {
      this.notificationService.markAllAsRead();
    }
  }
}
