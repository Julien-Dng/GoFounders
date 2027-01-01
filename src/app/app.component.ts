import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { scrollToTopOnPageChange } from './core/routing/scroll-to-top';
import { applySeoOnPageChange } from './core/seo/page-seo';
import { installDropdownEnhancer } from './core/ui/dropdown-enhancer';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen">
      <router-outlet />
    </div>
  `
})
export class AppComponent {
  constructor() {
    scrollToTopOnPageChange();
    applySeoOnPageChange();
    installDropdownEnhancer();
  }
}
