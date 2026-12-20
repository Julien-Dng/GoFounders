import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRO_CATEGORY_LABELS, ProCategory, isActiveUntil } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { MaService, ProDirectoryEntry } from '../../core/services/ma.service';
import { FooterComponent } from '../../shared/components/footer/footer.component';

// Annuaire public des professionnels de la transmission (refonte « reprise »).
@Component({
  selector: 'app-pros',
  standalone: true,
  imports: [FooterComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 lg:px-8">
      <div class="mx-auto max-w-[78rem]">
        <div class="mb-8">
          <p class="eyebrow">Des professionnels pour vous accompagner</p>
          <h1 class="mt-3 text-2xl font-semibold text-primary sm:text-4xl">L'annuaire des pros</h1>
          <p class="mt-2 max-w-3xl text-muted-foreground">
            Experts-comptables, avocats, notaires et cabinets de cession qui accompagnent les cessions et les reprises
          </p>
        </div>

        <div class="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filtrer par métier">
          <button type="button" (click)="filter(null)" [class]="chipClass(category() === null)">Tous</button>
          @for (option of categories; track option.value) {
            <button type="button" (click)="filter(option.value)" [class]="chipClass(category() === option.value)">{{ option.label }}</button>
          }
        </div>

        @if (entries().length === 0) {
          <div class="rounded-[1.125rem] border border-dashed border-input bg-white p-10 text-center text-muted-foreground">Aucun professionnel dans cette catégorie pour l'instant.</div>
        } @else {
          <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            @for (entry of entries(); track entry.id) {
              <article class="group relative flex flex-col rounded-[1.125rem] bg-white p-6 ring-1 transition-shadow hover:shadow-lg" [class]="entry.has_pro_account ? 'ring-accent/40' : 'ring-border'">
                <div class="flex items-start justify-between gap-3">
                  @if (entry.photo_url) {
                    <img [src]="entry.photo_url" [alt]="'Photo de ' + entry.display_name" class="h-16 w-16 flex-shrink-0 rounded-xl object-cover">
                  } @else {
                    <span class="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-xl bg-accent/10 text-xl font-bold text-accent" aria-hidden="true">{{ initials(entry.display_name) }}</span>
                  }
                  @if (entry.has_pro_account) {
                    <span class="rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-white">Compte pro</span>
                  }
                </div>
                @if (entry.pro_category) {
                  <p class="eyebrow mt-5">{{ categoryLabel(entry.pro_category) }}</p>
                }
                <h2 class="mt-1.5 text-xl font-bold text-primary">{{ entry.display_name }}</h2>
                @if (entry.title || entry.location) {
                  <p class="mt-1 text-sm text-muted-foreground">{{ subtitle(entry) }}</p>
                }
                @if (entry.pro_details?.tagline || entry.bio) {
                  <p class="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-foreground/80">{{ entry.pro_details?.tagline || entry.bio }}</p>
                } @else {
                  <span class="flex-1"></span>
                }
                <div class="mt-5 border-t border-border pt-4">
                  @if (isAuthenticated()) {
                    <a [routerLink]="['/pros', entry.id]" class="font-semibold text-accent after:absolute after:inset-0 hover:underline">Découvrir le professionnel</a>
                  } @else {
                    <!-- Visiteur : connexion ou inscription, puis retour sur la fiche de ce professionnel. -->
                    <a routerLink="/connexion" [queryParams]="{ returnUrl: '/pros/' + entry.id }" class="font-semibold text-accent after:absolute after:inset-0 hover:underline">Découvrir le professionnel</a>
                  }
                </div>
              </article>
            }
          </div>
        }

        <!-- Compte pro : invitation seulement tant que sa fiche n'est pas activée. -->
        @if (!ownListed()) {
          <div class="mt-12 rounded-[1.125rem] bg-white ring-1 ring-border p-6 text-center">
            <p class="font-semibold">{{ isPro() ? 'Votre fiche n’apparaît pas encore dans l’annuaire' : 'Vous êtes un professionnel de la transmission ?' }}</p>
            <a routerLink="/tarifs" fragment="pros" class="mt-2 inline-block text-sm font-semibold text-accent hover:underline">{{ isPro() ? 'Activer ma fiche' : 'Apparaître dans l’annuaire' }}</a>
          </div>
        }

        <p class="mt-6 text-center text-sm text-muted-foreground">
          GoFounders met en relation avec ces professionnels mais n'assure pas de conseil juridique ou comptable
        </p>
      </div>
    </div>
    @if (!isAuthenticated()) {
      <app-footer />
    }
  `,
})
export class ProsComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly maService = inject(MaService);
  readonly isPro = computed(() => this.auth.currentUser()?.profileType === 'pro');
  readonly ownListed = computed(() => this.isPro() && isActiveUntil(this.auth.currentUser()?.proDirectoryUntil));

  readonly categories = (Object.keys(PRO_CATEGORY_LABELS) as ProCategory[]).map(value => ({ value, label: PRO_CATEGORY_LABELS[value] }));
  readonly category = signal<ProCategory | null>(null);
  readonly entries = signal<ProDirectoryEntry[]>([]);
  readonly isAuthenticated = this.auth.isAuthenticated;

  ngOnInit(): void {
    void this.load();
  }

  filter(category: ProCategory | null): void {
    this.category.set(category);
    void this.load();
  }

  chipClass(active: boolean): string {
    return active
      ? 'rounded-full bg-white px-4 py-2 text-sm font-semibold text-primary ring-2 ring-primary'
      : 'rounded-full bg-white px-4 py-2 text-sm font-semibold text-foreground/80 ring-1 ring-border transition-colors hover:ring-primary/40';
  }

  // « Cabinet · Lieu » : seulement ce qui est renseigné.
  subtitle(entry: ProDirectoryEntry): string {
    return [entry.title, entry.location].filter(Boolean).join(' · ');
  }

  categoryLabel(category: ProCategory): string {
    return PRO_CATEGORY_LABELS[category];
  }

  initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('');
  }

  private async load(): Promise<void> {
    this.entries.set(await this.maService.listProDirectory(this.category() ?? undefined));
  }
}
