import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { isMemberAreaUrl } from '../../../core/config/member-area';
import { AuthService } from '../../../core/services/auth.service';
import { MemberShellComponent } from '../member-shell/member-shell.component';
import { NavbarComponent } from '../navbar/navbar.component';

@Component({
  selector: 'app-root-layout',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, MemberShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Espace membre : bandeau bleu à gauche ; pages publiques : barre du haut (même connecté). -->
    @if (inMemberArea()) {
      <app-member-shell />
    } @else {
      <app-navbar />
    }

    <main [class]="inMemberArea() ? 'lg:pl-64' : ''">
      <router-outlet />
    </main>
  `
})
export class RootLayoutComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd), map(event => event.urlAfterRedirects)),
    { initialValue: this.router.url },
  );
  readonly inMemberArea = computed(() => this.auth.isAuthenticated() && isMemberAreaUrl(this.url()));
}
