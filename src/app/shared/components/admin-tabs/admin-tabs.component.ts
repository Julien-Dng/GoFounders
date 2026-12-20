import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

// Pages d'administration : une seule entrée dans le menu (« Administration »), les pages en onglets.
@Component({
  selector: 'app-admin-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="-mx-4 mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" aria-label="Administration">
      @for (tab of tabs; track tab.path) {
        <a [routerLink]="tab.path" routerLinkActive="border-accent !text-accent" #active="routerLinkActive"
           [attr.aria-current]="active.isActive ? 'page' : null"
           class="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-primary sm:px-4 sm:text-base">
          {{ tab.label }}
        </a>
      }
    </nav>
  `,
})
export class AdminTabsComponent {
  readonly tabs = [
    { path: '/admin/annonces', label: 'Annonces' },
    { path: '/admin/profils', label: 'Profils' },
    { path: '/admin/verifications', label: 'Dossiers vérifiés' },
    { path: '/admin/credits', label: 'Crédits' },
    { path: '/admin/temoignages', label: 'Ventes' },
    { path: '/admin/messages', label: 'Messages' },
  ];
}
