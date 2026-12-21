import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { passwordPolicyValidator, passwordsMatchValidator } from '../../../core/validators/password-policy.validator';
import { PasswordCriteriaComponent } from '../../../shared/components/password-criteria/password-criteria.component';

// Page ouverte par le lien de l'email « Mot de passe oublié » : Supabase lit le jeton dans l'URL
// et ouvre une session de récupération, qui permet de définir le nouveau mot de passe.
@Component({
  selector: 'app-reinitialiser',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, PasswordCriteriaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen items-center justify-center bg-secondary px-4 py-12 sm:px-8">
      <div class="w-full max-w-md">
        <div class="mb-8 text-center">
          <p class="eyebrow">Mon compte</p>
          <h1 class="mb-2 mt-3 text-3xl font-semibold text-primary sm:text-4xl">Nouveau mot de passe</h1>
          <p class="text-muted-foreground">Choisissez le mot de passe de votre compte GoFounders</p>
        </div>

        <div class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-10">
          @switch (state()) {
            @case ('loading') {
              <p class="text-center text-muted-foreground" role="status">Vérification du lien…</p>
            }
            @case ('invalid') {
              <p class="mb-6 rounded-[14px] border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
                Ce lien a expiré ou a déjà été utilisé. Refaites une demande depuis la page de connexion
              </p>
              <a routerLink="/connexion" class="block w-full rounded-[10px] bg-accent py-2 text-center font-semibold text-white hover:bg-[#173bc3] text-sm">
                Retour à la connexion
              </a>
            }
            @case ('ready') {
              <div [formGroup]="form">
                <label class="mb-2 block text-sm font-semibold text-primary" for="new-password">Nouveau mot de passe</label>
                <div class="relative">
                  <input
                    id="new-password"
                    [type]="isPasswordVisible() ? 'text' : 'password'"
                    formControlName="password"
                    autocomplete="new-password"
                    aria-describedby="new-password-criteria"
                    class="w-full rounded-[10px] border border-input bg-white py-3 pl-4 pr-12 outline-none transition-colors focus:border-accent"
                  >
                  <button
                    type="button"
                    (click)="isPasswordVisible.set(!isPasswordVisible())"
                    [attr.aria-pressed]="isPasswordVisible()"
                    [attr.aria-label]="isPasswordVisible() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
                    aria-controls="new-password new-password-confirm"
                    class="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-[10px] text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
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
                <app-password-criteria id="new-password-criteria" [password]="form.controls.password.value" />

                <label class="mb-2 mt-5 block text-sm font-semibold text-primary" for="new-password-confirm">Confirmer le mot de passe</label>
                <input
                  id="new-password-confirm"
                  [type]="isPasswordVisible() ? 'text' : 'password'"
                  formControlName="passwordConfirm"
                  autocomplete="new-password"
                  (keyup.enter)="submit()"
                  (blur)="confirmTouched.set(true)"
                  [attr.aria-invalid]="showMismatch()"
                  [attr.aria-describedby]="showMismatch() ? 'new-password-mismatch' : null"
                  class="w-full rounded-[10px] border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                  [class]="showMismatch() ? 'border-destructive' : 'border-input'"
                >
                @if (showMismatch()) {
                  <p id="new-password-mismatch" class="mt-2 text-sm text-destructive" role="alert">Les deux mots de passe ne sont pas identiques</p>
                }
              </div>

              @if (errorMessage()) {
                <p class="mt-5 rounded-[14px] border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">{{ errorMessage() }}</p>
              }

              <button
                type="button"
                (click)="submit()"
                [disabled]="isSubmitting() || form.invalid"
                class="mt-6 w-full rounded-[10px] bg-accent py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {{ isSubmitting() ? 'Enregistrement…' : 'Enregistrer le mot de passe' }}
              </button>
            }
          }
        </div>
      </div>
    </div>
  `,
})
export class ReinitialiserComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  readonly state = signal<'loading' | 'invalid' | 'ready'>('loading');
  readonly isPasswordVisible = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal('');
  readonly form = this.fb.nonNullable.group({
    password: ['', [Validators.required, passwordPolicyValidator]],
    passwordConfirm: ['', Validators.required],
  }, { validators: passwordsMatchValidator });
  // Même règle qu'à l'inscription : l'erreur s'affiche une fois la confirmation saisie.
  readonly confirmTouched = signal(false);
  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  readonly showMismatch = computed(() => {
    const { password, passwordConfirm } = this.values();
    return (this.confirmTouched() || (passwordConfirm ?? '').length >= (password ?? '').length) && !!passwordConfirm && password !== passwordConfirm;
  });

  async ngOnInit(): Promise<void> {
    this.state.set((await this.auth.hasRecoverySession()) ? 'ready' : 'invalid');
  }

  async submit(): Promise<void> {
    if (this.form.invalid || this.isSubmitting()) {
      this.confirmTouched.set(true);
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');

    try {
      const result = await this.auth.updatePassword(this.form.controls.password.value);

      if (!result.success) {
        this.errorMessage.set(result.message ?? 'Impossible de modifier le mot de passe.');
        return;
      }

      // Déconnexion de la session de récupération : l'utilisateur se reconnecte avec le nouveau mot de passe.
      await this.auth.signOut({ reinitialisation: '1' });
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
