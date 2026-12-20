import { AdminTabsComponent } from '../../shared/components/admin-tabs/admin-tabs.component';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaListingData } from '../../core/data/mock-platform.data';
import { VERIFIED_CHECKS, VerifiedCheck } from '../../core/ma/listing-options';
import { AuthService } from '../../core/services/auth.service';
import { MaService, VerificationRequest } from '../../core/services/ma.service';

// Admins : vérification manuelle des dossiers (badge « Dossier vérifié »). Les droits sont contrôlés par
// Supabase (decide_listing_verification), cette page ne fait qu'afficher.
@Component({
  selector: 'app-admin-verifications',
  standalone: true,
  imports: [AdminTabsComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-5xl">
        <app-admin-tabs />
        <p class="eyebrow">Administration</p>
        <h1 class="mt-3 text-3xl font-semibold text-primary">Dossiers à vérifier</h1>

        @if (!isAdmin()) {
          <p class="mt-4 text-muted-foreground">Page réservée aux administrateurs</p>
        } @else {
          <p class="mt-2 text-sm text-muted-foreground">
            Contrôlez la cohérence des justificatifs avec l'annonce, puis cochez ce que vous avez réellement contrôlé : la fiche l'affiche avec la date
          </p>

          @if (requests().length === 0) {
            <div class="mt-6 rounded-[1.125rem] border border-dashed border-input bg-white p-10 text-center text-muted-foreground">Aucune demande en attente</div>
          } @else {
            <ul class="mt-6 space-y-6">
              @for (request of requests(); track request.id) {
                <li class="rounded-[1.125rem] bg-white ring-1 ring-border p-6">
                  <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 class="font-semibold">{{ request.listing?.sector ?? 'Annonce' }} · {{ request.listing?.region ?? '' }}</h2>
                      <p class="text-sm text-muted-foreground">Demande du {{ formatDate(request.created_at) }}</p>
                    </div>
                    <a [routerLink]="['/ma/annonce', request.listing_id]" class="text-sm font-semibold text-accent hover:underline">Voir l'annonce</a>
                  </div>
                  @if (request.listing) {
                    <p class="mt-3 text-sm text-foreground/80">
                      CA {{ request.listing.revenue }} · marge {{ request.listing.margin }} · {{ request.listing.age }} · prix {{ request.listing.priceMin }} – {{ request.listing.priceMax }}
                    </p>
                  }
                  <div class="mt-3 whitespace-pre-line rounded-[10px] bg-secondary p-3 text-sm">{{ request.evidence }}</div>
                  <fieldset class="mt-4">
                    <legend class="mb-1 text-sm font-semibold">Points contrôlés (affichés sur la fiche, au moins un pour valider)</legend>
                    <div class="grid gap-1.5 sm:grid-cols-2">
                      @for (check of checkOptions; track check.value) {
                        <label class="flex cursor-pointer items-center gap-2 text-sm">
                          <input type="checkbox" [checked]="isChecked(request.id, check.value)" (change)="toggleCheck(request.id, check.value)" class="h-4 w-4 rounded border-input accent-[#2450E8]">
                          {{ check.label }}
                        </label>
                      }
                    </div>
                  </fieldset>
                  <label class="mb-1 mt-4 block text-sm font-semibold" [attr.for]="'note-' + request.id">Note au cédant (facultatif, obligatoire en cas de refus)</label>
                  <input [id]="'note-' + request.id" type="text" maxlength="300" [value]="notes()[request.id] ?? ''" (input)="setNote(request.id, $any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-3 py-2 text-sm outline-none focus:border-accent">
                  <div class="mt-3 flex gap-2">
                    <button type="button" (click)="decide(request, true)" [disabled]="busy() || checksOf(request.id).length === 0" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-[#173bc3] disabled:opacity-50">Valider le dossier</button>
                    <button type="button" (click)="decide(request, false)" [disabled]="busy() || !(notes()[request.id] ?? '').trim()" class="rounded-[10px] border border-input bg-white px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-destructive hover:text-destructive disabled:opacity-50">Refuser</button>
                  </div>
                </li>
              }
            </ul>
          }
        }
      </div>
    </div>
  `,
})
export class VerificationsComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly maService = inject(MaService);

  readonly isAdmin = this.auth.isAdmin;
  readonly requests = signal<Array<VerificationRequest & { listing?: MaListingData }>>([]);
  readonly notes = signal<Record<string, string | undefined>>({});
  readonly busy = signal(false);
  readonly checkOptions = VERIFIED_CHECKS;
  // Points cochés par demande ; par défaut CA, marge et ancienneté (la consigne habituelle).
  private readonly checks = signal<Record<string, VerifiedCheck[] | undefined>>({});

  checksOf(requestId: string): VerifiedCheck[] {
    return this.checks()[requestId] ?? ['chiffre_affaires', 'marge', 'anciennete'];
  }

  isChecked(requestId: string, check: VerifiedCheck): boolean {
    return this.checksOf(requestId).includes(check);
  }

  toggleCheck(requestId: string, check: VerifiedCheck): void {
    const current = this.checksOf(requestId);
    const next = current.includes(check) ? current.filter(value => value !== check) : [...current, check];
    this.checks.update(all => ({ ...all, [requestId]: next }));
  }

  ngOnInit(): void {
    void this.load();
  }

  setNote(requestId: string, value: string): void {
    this.notes.update(current => ({ ...current, [requestId]: value }));
  }

  async decide(request: VerificationRequest, approve: boolean): Promise<void> {
    this.busy.set(true);

    try {
      if (await this.maService.decideVerification(request.id, approve, this.notes()[request.id] ?? '', this.checksOf(request.id))) {
        await this.load();
      }
    } finally {
      this.busy.set(false);
    }
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  private async load(): Promise<void> {
    await this.auth.ensureSessionReady();

    if (this.isAdmin()) {
      this.requests.set(await this.maService.getPendingVerifications());
    }
  }
}
