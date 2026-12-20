import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { CreditReview, ListingAccessService } from '../../core/services/listing-access.service';
import { AdminTabsComponent } from '../../shared/components/admin-tabs/admin-tabs.component';

// Admins : dossiers débloqués dont le cédant n'a pas répondu sous 7 jours au premier message du repreneur.
// Accorder un crédit de 50 € (dossier d'une autre entreprise) ou refuser avec un motif. Droits contrôlés par Supabase.
@Component({
  selector: 'app-admin-credits',
  standalone: true,
  imports: [AdminTabsComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-5xl">
        <app-admin-tabs />
        <p class="eyebrow">Administration</p>
        <h1 class="mt-3 text-3xl font-semibold text-primary">Crédits à examiner</h1>

        @if (!isAdmin()) {
          <p class="mt-4 text-muted-foreground">Page réservée aux administrateurs</p>
        } @else {
          <p class="mt-2 max-w-3xl text-sm text-muted-foreground">
            Le cédant n'a pas répondu sur la plateforme dans les 7 jours qui ont suivi le premier message du repreneur.
            Vérifiez la conversation, puis accordez un crédit de 50 € (utilisable pour le dossier d'une autre entreprise, sans remboursement bancaire)
            ou refusez avec un motif. Les échanges hors plateforme ne sont pas suivis
          </p>

          @if (message()) {
            <div class="mt-6 rounded-xl border px-5 py-4 text-sm" [class]="messageIsError() ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'" role="status">{{ message() }}</div>
          }

          @if (loading()) {
            <p class="mt-6 text-muted-foreground">Chargement…</p>
          } @else if (reviews().length === 0) {
            <div class="mt-6 rounded-[1.125rem] border border-dashed border-input bg-white p-10 text-center text-muted-foreground">Aucun crédit à examiner</div>
          } @else {
            <ul class="mt-6 space-y-6">
              @for (review of reviews(); track review.id) {
                <li class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border">
                  <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 class="font-semibold text-primary">{{ review.listing_label }}</h2>
                      <p class="text-sm text-muted-foreground">Repreneur : {{ review.buyer_name }} · Cédant : {{ review.owner_name }}</p>
                    </div>
                    @if (review.listing_id) {
                      <a [routerLink]="['/ma/annonce', review.listing_id]" class="text-sm font-semibold text-accent hover:underline">Voir l'annonce</a>
                    }
                  </div>
                  <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div><dt class="font-semibold text-muted-foreground">Dossier débloqué le</dt><dd>{{ formatDate(review.unlocked_at) }}</dd></div>
                    <div><dt class="font-semibold text-muted-foreground">Premier message le</dt><dd>{{ formatDate(review.first_message_at) }}</dd></div>
                    <div><dt class="font-semibold text-muted-foreground">Réponse attendue avant le</dt><dd>{{ formatDate(review.reply_due_at) }}</dd></div>
                  </dl>
                  @if (review.late_reply_at) {
                    <p class="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Réponse tardive du cédant le {{ formatDate(review.late_reply_at) }}</p>
                  } @else {
                    <p class="mt-3 text-sm text-muted-foreground">Aucune réponse du cédant sur la plateforme à ce jour</p>
                  }
                  <label class="mb-1 mt-4 block text-sm font-semibold" [attr.for]="'reason-' + review.id">Motif (obligatoire en cas de refus, transmis au repreneur)</label>
                  <input [id]="'reason-' + review.id" type="text" maxlength="200" [value]="reasons()[review.id] ?? ''" (input)="setReason(review.id, $any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-3 py-2 text-sm outline-none focus:border-accent">
                  <div class="mt-3 flex flex-wrap gap-2">
                    <button type="button" (click)="decide(review, true)" [disabled]="busy()" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-[#173bc3] disabled:opacity-50">Accorder le crédit de 50 €</button>
                    <button type="button" (click)="decide(review, false)" [disabled]="busy() || (reasons()[review.id] ?? '').trim().length < 5" class="rounded-[10px] border border-input bg-white px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-destructive hover:text-destructive disabled:opacity-50">Refuser</button>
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
export class AdminCreditsComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly access = inject(ListingAccessService);

  readonly isAdmin = this.auth.isAdmin;
  readonly reviews = signal<CreditReview[]>([]);
  readonly reasons = signal<Record<string, string | undefined>>({});
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly messageIsError = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  setReason(id: string, value: string): void {
    this.reasons.update(current => ({ ...current, [id]: value }));
  }

  async decide(review: CreditReview, grant: boolean): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      const result = await this.access.decideCreditReview(review.id, grant, this.reasons()[review.id] ?? '');
      this.messageIsError.set(!result.success);
      this.message.set(result.message);
      if (result.success) {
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
    this.reviews.set(await this.access.listCreditReviews());
    this.loading.set(false);
  }
}
