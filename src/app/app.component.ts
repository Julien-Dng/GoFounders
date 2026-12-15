import { animate, style, transition, trigger } from '@angular/animations';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { scrollToTopOnPageChange } from './core/routing/scroll-to-top';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('routeFade', [
      transition('* <=> *', [
        style({ opacity: 0, transform: 'translateY(6px)' }),
        animate('180ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ])
  ],
  template: `
    <div class="min-h-screen" [@routeFade]="routeAnimationState(outlet)">
      <router-outlet #outlet="outlet" />
    </div>
  `
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  constructor() {
    scrollToTopOnPageChange();
    // Texte réduit de 20 % partout sauf sur l'accueil (--text-scale, styles.scss).
    this.markHomePage(this.router.url);
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(event => this.markHomePage(event.urlAfterRedirects));
  }

  private markHomePage(url: string): void {
    const path = url.split(/[?#]/)[0];
    this.document.documentElement.classList.toggle('home-page', path === '/' || path === '');
  }

  protected routeAnimationState(outlet: RouterOutlet): string {
    if (!outlet.isActivated) {
      return 'app-root-idle';
    }

    return outlet.activatedRoute?.snapshot.url.map(segment => segment.path).join('/') || 'app-root';
  }
}
