import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgClass } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { AuthAsideComponent } from '../../../shared/components/auth-aside/auth-aside.component';

@Component({
  selector: 'app-connexion',
  standalone: true,
  imports: [RouterLink, NgClass, AuthAsideComponent],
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
          <h1 class="text-[length:calc(2.4rem*var(--text-scale,1)*var(--title-scale,1))] text-primary sm:text-[length:calc(2.8rem*var(--text-scale,1)*var(--title-scale,1))]">Heureux de vous retrouver</h1>
          <p class="mt-3 text-muted-foreground">Connectez-vous à votre compte Foundeel</p>
        </div>

        <div>
          @if (infoMessage()) {
            <div class="mb-6 rounded-[14px] border border-success/20 bg-success/5 px-4 py-3 text-sm text-success" role="status">
              {{ infoMessage() }}
            </div>
          }

          <div class="mb-5">
            <label class="block text-sm font-semibold mb-2" for="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              [value]="email()"
              (input)="onEmailInput($event)"
              placeholder="vous@exemple.fr"
              class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/20"
            >
          </div>

          <div class="mb-4">
            <label class="block text-sm font-semibold mb-2" for="login-password">Mot de passe</label>
            <div class="relative">
              <input
                id="login-password"
                [type]="isPasswordVisible() ? 'text' : 'password'"
                [value]="password()"
                (input)="onPasswordInput($event)"
                (keyup.enter)="handleLogin()"
                placeholder="••••••••"
                class="w-full rounded-[10px] border border-input bg-white py-3 pl-4 pr-12 outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/20"
              >
              <button
                type="button"
                (click)="togglePasswordVisibility()"
                [attr.aria-label]="isPasswordVisible() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
                [attr.aria-pressed]="isPasswordVisible()"
                aria-controls="login-password"
                class="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                @if (isPasswordVisible()) {
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" class="h-5 w-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 3l18 18" />
                    <path d="M10.6 10.7a2 2 0 0 0 2.7 2.7" />
                    <path d="M9.9 4.2A10.7 10.7 0 0 1 12 4c5.5 0 9 5 9 5a15.7 15.7 0 0 1-2.1 2.7" />
                    <path d="M6.6 6.6C4.3 8.1 3 10 3 10s3.5 5 9 5a9.8 9.8 0 0 0 3.4-.6" />
                  </svg>
                } @else {
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" class="h-5 w-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 12s3.5-5 9-5 9 5 9 5-3.5 5-9 5-9-5-9-5Z" />
                    <circle cx="12" cy="12" r="2.5" />
                  </svg>
                }
              </button>
            </div>
          </div>

          <div class="mb-6 text-right">
            <button type="button" (click)="toggleResetForm()" class="text-sm font-semibold text-accent hover:underline" [attr.aria-expanded]="isResetFormOpen()">
              Mot de passe oublié ?
            </button>
          </div>

          @if (isResetFormOpen()) {
            <div class="mb-6 rounded-[14px] bg-[#EAF0FF] p-4 text-sm">
              <p class="mb-3 text-primary">
                Indiquez votre email ci-dessus : nous vous envoyons un lien pour choisir un nouveau mot de passe
              </p>
              <button
                type="button"
                (click)="handlePasswordReset()"
                [disabled]="isSendingReset()"
                class="w-full rounded-[10px] border border-input bg-white py-2 font-semibold text-primary transition-colors hover:bg-secondary disabled:cursor-wait disabled:opacity-60 text-sm"
              >
                {{ isSendingReset() ? 'Envoi…' : 'Recevoir le lien de réinitialisation' }}
              </button>
              @if (resetMessage()) {
                <p class="mt-3" [class.text-success]="resetSucceeded()" [class.text-destructive]="!resetSucceeded()" role="status">{{ resetMessage() }}</p>
              }
            </div>
          }

          @if (errorMessage()) {
            <div class="mb-6 rounded-[14px] border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
              {{ errorMessage() }}
            </div>
          }

          <button
            (click)="handleLogin()"
            [disabled]="isSubmitting()"
            [ngClass]="isSubmitting() ? 'opacity-70 cursor-wait' : ''"
            class="w-full rounded-[10px] bg-accent py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]"
          >
            {{ isSubmitting() ? 'Connexion...' : 'Se connecter' }}
          </button>
        </div>

        <p class="mt-6 text-sm text-muted-foreground">
          Pas encore de compte ?
          <a
            routerLink="/inscription"
            [queryParams]="returnUrl() ? { returnUrl: returnUrl() } : null"
            class="text-accent font-semibold hover:underline"
          >S'inscrire gratuitement</a>
        </p>

      </div>
      </div>
    </div>
  `
})
export class ConnexionComponent {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly returnUrl = signal<string | null>(this.route.snapshot.queryParamMap.get('returnUrl'));
  readonly infoMessage = signal(this.route.snapshot.queryParamMap.get('confirmation') === '1'
    ? "Compte créé. Confirmez votre email si vous avez reçu un message, puis connectez-vous"
    : this.route.snapshot.queryParamMap.get('reinitialisation') === '1'
      ? 'Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe'
      : this.route.snapshot.queryParamMap.get('compteSupprime') === '1'
        ? 'Votre compte et vos données ont été supprimés'
        : ''
  );
  readonly email = signal(this.route.snapshot.queryParamMap.get('email') ?? '');
  readonly password = signal('');
  readonly isPasswordVisible = signal(false);
  readonly errorMessage = signal('');
  readonly isSubmitting = signal(false);
  readonly isResetFormOpen = signal(false);
  readonly isSendingReset = signal(false);
  readonly resetMessage = signal('');
  readonly resetSucceeded = signal(false);

  onEmailInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.email.set(input?.value ?? '');
  }

  onPasswordInput(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    this.password.set(input?.value ?? '');
  }

  togglePasswordVisibility(): void {
    this.isPasswordVisible.update((isVisible) => !isVisible);
  }

  toggleResetForm(): void {
    this.isResetFormOpen.update(isOpen => !isOpen);
    this.errorMessage.set('');
    this.resetMessage.set('');
  }

  async handlePasswordReset(): Promise<void> {
    const email = this.email().trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.resetSucceeded.set(false);
      this.resetMessage.set('Saisissez d’abord une adresse email valide dans le champ Email');
      return;
    }

    this.isSendingReset.set(true);

    try {
      const result = await this.auth.requestPasswordReset(email);
      this.resetSucceeded.set(result.success);
      this.resetMessage.set(result.message ?? '');
    } finally {
      this.isSendingReset.set(false);
    }
  }

  async handleLogin(): Promise<void> {
    this.errorMessage.set('');

    if (!this.email().trim() || !this.password().trim()) {
      this.errorMessage.set('Renseignez votre email et votre mot de passe');
      return;
    }

    this.isSubmitting.set(true);

    try {
      const result = await this.auth.signIn(
        {
          email: this.email(),
          password: this.password(),
        },
        this.returnUrl()
      );

      if (!result.success) {
        this.errorMessage.set(result.message ?? 'Connexion impossible');
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
