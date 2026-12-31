import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FEATURES } from '../../../core/config/features';
import { SUPPORT_EMAIL } from '../../../core/config/offers';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="border-t border-border bg-[#F8F9FD] text-primary">
      <div class="mx-auto max-w-[78rem] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div class="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div class="flex items-center gap-2.5">
              <div class="brand-logo-mark h-8 w-8">
                <img src="/assets/images/foundeel-logo-256.png" alt="" class="h-full w-full object-contain">
              </div>
              <span class="font-display text-xl font-extrabold">Found<span class="text-[#0BD2B1]">eel</span></span>
            </div>
            <p class="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Des entreprises à transmettre.<br>Des rencontres pour entreprendre
            </p>
            <a [href]="'mailto:' + supportEmail" class="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-accent">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
              {{ supportEmail }}
            </a>
          </div>

          <!-- Téléphones : rubriques dépliables pour raccourcir la page. -->
          <div class="-mt-4 divide-y divide-border overflow-hidden rounded-[14px] bg-white px-4 ring-1 ring-border sm:hidden">
            @for (section of footerSections; track section.category) {
              <details class="group">
                <summary class="flex cursor-pointer list-none items-center justify-between py-3.5 text-sm font-semibold text-primary">
                  {{ section.category }}
                  <span class="text-lg leading-none text-muted-foreground transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                </summary>
                <nav [attr.aria-label]="section.category">
                  <ul class="space-y-2.5 pb-4">
                    @for (link of section.links; track link.label) {
                      <li>
                        <a [routerLink]="link.href" class="text-sm text-muted-foreground transition-colors hover:text-accent">{{ link.label }}</a>
                      </li>
                    }
                  </ul>
                </nav>
              </details>
            }
          </div>

          @for (section of footerSections; track section.category) {
            <nav class="hidden sm:block" [attr.aria-label]="section.category">
              <h2 class="font-sans text-sm font-semibold text-primary">{{ section.category }}</h2>
              <ul class="mt-3 space-y-2">
                @for (link of section.links; track link.label) {
                  <li>
                    <a [routerLink]="link.href" class="text-sm text-muted-foreground transition-colors hover:text-accent">{{ link.label }}</a>
                  </li>
                }
              </ul>
            </nav>
          }
        </div>

        <div class="mt-6 text-sm text-muted-foreground sm:mt-10 sm:border-t sm:border-border sm:pt-6">
          <p>© {{ year }} Foundeel. Foundeel met en relation et n'assure pas de conseil juridique ou financier</p>
        </div>
      </div>
    </footer>
  `
})
export class FooterComponent {
  readonly supportEmail = SUPPORT_EMAIL;
  readonly year = new Date().getFullYear();
  readonly footerSections = [
    {
      category: 'Explorer',
      links: [
        { label: 'Entreprises à reprendre', href: '/ma' },
        ...(FEATURES.associates ? [{ label: 'Associés & projets', href: '/associes' }] : []),
        ...(FEATURES.pros ? [{ label: 'Annuaire des pros', href: '/pros' }] : []),
      ],
    },
    {
      category: 'Entreprendre',
      links: [
        { label: 'Vendre mon entreprise', href: '/ma/deposer' },
        { label: 'Estimer mon entreprise', href: '/estimation' },
        { label: 'Les tarifs', href: '/tarifs' },
      ],
    },
    {
      category: 'À votre écoute',
      links: [
        { label: 'Questions fréquentes', href: '/faq' },
        { label: 'Contact', href: '/contact' },
        { label: 'Conditions générales', href: '/conditions-generales' },
        { label: 'Mentions légales', href: '/mentions-legales' },
        { label: 'Confidentialité', href: '/confidentialite' },
      ],
    },
  ];
}
