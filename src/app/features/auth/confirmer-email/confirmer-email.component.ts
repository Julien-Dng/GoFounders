import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { AuthAsideComponent } from '../../../shared/components/auth-aside/auth-aside.component';

// Délai minimum entre deux envois, imposé aussi par Supabase (« Minimum interval per user »).
const RESEND_DELAY_SECONDS = 60;

// Longueur réglable dans Supabase (« Email OTP Length ») : 6 chiffres par défaut, 10 au plus.
const CODE_PATTERN = /^\d{6,10}$/;

// Dernière étape de l'inscription : saisir le code reçu par e-mail (noreply@foundeel.com). Ouvre la session.
@Component({
  selector: 'app-confirmer-email',
  standalone: true,
  imports: [RouterLink, AuthAsideComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid min-h-screen bg-white lg:grid-cols-2">
      <app-auth-aside />
      <div class="flex justify-center px-5 py-10 sm:px-10 lg:items-center lg:px-16">
      <div class="w-full max-w-[36rem]">
        <div class="flex items-center justify-between gap-4 lg:block">
          <a routerLink="/" class="flex items-center gap-2 lg:hidden" aria-label="Foundeel, accueil">
            <img src="/assets/images/foundeel-logo-256.png" alt="" class="h-7 w-7 object-contain">
            <span class="text-lg font-bold text-primary">Found<span class="text-[#0BD2B1]">eel</span></span>
          </a>
          <a routerLink="/" class="text-sm font-medium text-accent hover:underline">Retour au site</a>
        </div>

        <div class="mb-8 mt-6">
          <h1 class="text-[length:calc(2.4rem*var(--text-scale,1)*var(--title-scale,1))] text-primary sm:text-[length:calc(2.8rem*var(--text-scale,1)*var(--title-scale,1))]">Confirmez votre email</h1>
          <p class="mt-3 text-muted-foreground">
            @if (fromLogin) {
              Votre compte existe, mais votre email n’est pas encore confirmé. Saisissez le code reçu à
            } @else {
              Nous avons envoyé un code à
            }
            <span class="break-words font-semibold text-primary">{{ email }}</span>
          </p>
        </div>

        <label class="mb-2 block text-sm font-semibold" for="confirmation-code">Code de confirmation</label>
        <input
          id="confirmation-code"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="14"
          placeholder="000000"
          [value]="code()"
          (input)="onCodeInput($event)"
          (keyup.enter)="confirm()"
          [attr.aria-invalid]="!!errorMessage()"
          [attr.aria-describedby]="errorMessage() ? 'confirmation-error' : 'confirmation-help'"
          class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-center text-2xl font-semibold tracking-[0.4em] text-primary outline-none transition-colors placeholder:text-muted-foreground/40 focus:border-accent focus:ring-2 focus:ring-accent/20"
        >
        <p id="confirmation-help" class="mt-2 text-sm text-muted-foreground">Rien reçu ? Regardez aussi dans vos courriers indésirables</p>

        @if (errorMessage()) {
          <div id="confirmation-error" class="mt-5 rounded-[14px] border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
            {{ errorMessage() }}
          </div>
        }

        @if (infoMessage()) {
          <div class="mt-5 rounded-[14px] border border-success/20 bg-success/5 px-4 py-3 text-sm text-success" role="status">
            {{ infoMessage() }}
          </div>
        }

        <button
          type="button"
          (click)="confirm()"
          [disabled]="isSubmitting()"
          class="mt-6 w-full rounded-[10px] bg-accent py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-70"
        >
          {{ isSubmitting() ? 'Vérification…' : 'Confirmer mon email' }}
        </button>

        <button
          type="button"
          (click)="resend()"
          [disabled]="isResending() || secondsLeft() > 0"
          class="mt-3 w-full rounded-[10px] border border-input bg-white py-2 text-sm font-semibold text-primary transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {{ resendLabel() }}
        </button>

        <p class="mt-6 text-sm text-muted-foreground">
          Mauvaise adresse ?
          <a routerLink="/inscription" [queryParams]="returnUrl ? { returnUrl } : null" class="font-semibold text-accent hover:underline">Recommencer l’inscription</a>
        </p>
      </div>
      </div>
    </div>
  `,
})
export class ConfirmerEmailComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly email = this.params.get('email')?.trim() ?? '';
  readonly returnUrl = this.params.get('returnUrl');
  // Arrivée depuis la connexion : aucun code ne vient de partir, le renvoi est possible tout de suite.
  readonly fromLogin = this.params.get('connexion') === '1';

  readonly code = signal('');
  readonly errorMessage = signal('');
  readonly infoMessage = signal(inject(SupabaseService).isConfigured ? '' : 'Mode démonstration : aucun e-mail n’est envoyé, saisissez 6 chiffres au choix');
  readonly isSubmitting = signal(false);
  readonly isResending = signal(false);
  readonly secondsLeft = signal(0);
  readonly resendLabel = computed(() =>
    this.isResending() ? 'Envoi…' : this.secondsLeft() > 0 ? `Renvoyer un code dans ${this.secondsLeft()} s` : 'Renvoyer un code'
  );

  async ngOnInit(): Promise<void> {
    if (!this.fromLogin) {
      this.startCountdown();
    }

    await this.auth.ensureSessionReady();

    if (this.auth.isAuthenticated()) {
      await this.router.navigateByUrl('/dashboard');
    } else if (!this.email) {
      await this.router.navigateByUrl('/connexion');
    }
  }

  ngOnDestroy(): void {
    this.stopCountdown();
  }

  // Code collé avec des espaces ou un tiret : seuls les chiffres sont gardés.
  onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = digits;
    this.code.set(digits);
    this.errorMessage.set('');
  }

  async confirm(): Promise<void> {
    if (this.isSubmitting()) {
      return;
    }

    this.infoMessage.set('');

    if (!CODE_PATTERN.test(this.code())) {
      this.errorMessage.set('Saisissez tous les chiffres du code reçu par e-mail');
      return;
    }

    this.errorMessage.set('');
    this.isSubmitting.set(true);

    try {
      const result = await this.auth.confirmEmail(this.email, this.code(), this.returnUrl);

      if (!result.success) {
        this.errorMessage.set(result.message ?? 'Vérification impossible');
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async resend(): Promise<void> {
    this.errorMessage.set('');
    this.infoMessage.set('');
    this.isResending.set(true);

    try {
      const result = await this.auth.resendConfirmationCode(this.email);
      (result.success ? this.infoMessage : this.errorMessage).set(result.message ?? '');

      if (result.success) {
        this.code.set('');
        this.startCountdown();
      }
    } finally {
      this.isResending.set(false);
    }
  }

  private startCountdown(): void {
    this.stopCountdown();
    const end = Date.now() + RESEND_DELAY_SECONDS * 1000;
    this.secondsLeft.set(RESEND_DELAY_SECONDS);
    this.timer = setInterval(() => {
      this.secondsLeft.set(Math.max(0, Math.ceil((end - Date.now()) / 1000)));

      if (this.secondsLeft() === 0) {
        this.stopCountdown();
      }
    }, 1000);
  }

  private stopCountdown(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
