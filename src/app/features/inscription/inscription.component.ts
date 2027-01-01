import { AuthAsideComponent } from '../../shared/components/auth-aside/auth-aside.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FEATURES } from '../../core/config/features';
import { PROJECT_STAGES } from '../../core/config/project-details';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MaService } from '../../core/services/ma.service';
import { NavStateService } from '../../core/services/nav-state.service';
import { SUGGESTED_SKILLS } from '../../core/config/skill-domains';
import { ASSOCIATE_INVOLVEMENTS, ASSOCIATE_MOBILITIES, ASSOCIATE_ROLES, AssociateDetails, EMPTY_ASSOCIATE_DETAILS } from '../../core/config/associate-details';
import { EMPTY_PRO_DETAILS, PRO_SERVICES, ProDetails, ProService } from '../../core/config/pro-details';
import { AuthService } from '../../core/services/auth.service';
import { PRO_CATEGORY_LABELS, ProCategory, ProfileType, Usage, primaryProfileType } from '../../core/models/user.model';

// Cartes de l'étape 1 → usages du compte (le compte pro reste un type à part).
const TYPE_TO_USAGE: Record<Exclude<ProfileType, 'pro'>, Usage> = { entrepreneur: 'projet', talent: 'associe', buyer: 'reprise', seller: 'cession' };
import { EMAIL_POLICY_MESSAGES, registrationEmailValidator } from '../../core/validators/email-policy.validator';
import { passwordPolicyValidator, passwordsMatchValidator } from '../../core/validators/password-policy.validator';
import { PasswordCriteriaComponent } from '../../shared/components/password-criteria/password-criteria.component';
import { ClosedSelectComponent } from '../../shared/components/closed-select/closed-select.component';

// Carte de l'étape 1 : un type de profil, ou « associé investisseur » (même usage que l'associé, rôle déjà choisi).
type ProfileChoice = ProfileType | 'investor';
const PROFILE_CHOICES: readonly ProfileChoice[] = ['entrepreneur', 'talent', 'investor', 'buyer', 'seller', 'pro'];

function isChoiceEnabled(choice: ProfileChoice): boolean {
  if (choice === 'entrepreneur' || choice === 'talent' || choice === 'investor') {
    return FEATURES.associates;
  }
  return choice !== 'pro' || FEATURES.pros;
}

interface ProfileOption {
  id: ProfileChoice;
  icon: 'project' | 'talent' | 'investor' | 'buyer' | 'seller' | 'pro';
  title: string;
  description: string;
}

@Component({
  selector: 'app-inscription',
  standalone: true,
  imports: [NgClass, ReactiveFormsModule, RouterLink, PasswordCriteriaComponent, ClosedSelectComponent, AuthAsideComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid min-h-screen bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <app-auth-aside />
    <div class="px-4 py-8 sm:px-8 lg:px-12 lg:py-12">
      <div class="mx-auto w-full max-w-3xl">
        <div class="flex items-center justify-between gap-4 lg:block">
          <a routerLink="/" class="flex items-center gap-2 lg:hidden" aria-label="Foundeel, accueil">
            <img src="/assets/images/foundeel-logo-256.png" alt="" class="h-7 w-7 object-contain">
            <span class="text-lg font-bold text-primary">Found<span class="text-[#0BD2B1]">eel</span></span>
          </a>
          <a routerLink="/" class="text-sm font-medium text-accent hover:underline">Retour au site</a>
        </div>
        <div class="mb-8 mt-6 animate-fade-in-up sm:mb-10">
          <div class="mb-3 flex items-center justify-between gap-4">
            <span class="text-sm font-semibold text-muted-foreground">Étape {{ currentStep() }} sur {{ totalSteps }}</span>
            <span class="text-sm font-semibold text-accent">{{ progressPercent() }}%</span>
          </div>
          <div class="h-2 overflow-hidden rounded-full bg-secondary">
            <div class="h-full rounded-full bg-accent transition-all duration-500" [style.width]="progressPercent() + '%'"></div>
          </div>
        </div>

        <div class="animate-fade-in-scale delay-100">
          @if (currentStep() === 1) {
            <div>
              <div class="mb-8 sm:mb-10">
                <h1 class="mb-3 text-3xl font-semibold text-primary sm:text-4xl">Vous êtes plutôt…</h1>
                <p class="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Plusieurs choix possibles. Ils personnalisent votre espace et restent modifiables dans les paramètres
                </p>
              </div>

              <div class="mb-8 grid grid-cols-1 gap-3 sm:mb-10 md:grid-cols-2 md:gap-4">
                @for (type of profileTypes; track type.id) {
                  <button
                    type="button"
                    (click)="toggleType(type.id)"
                    [attr.aria-pressed]="isChosen(type.id)"
                    [ngClass]="isChosen(type.id)
                      ? 'relative flex items-start gap-3.5 rounded-[10px] border border-accent bg-accent/5 p-4 pr-11 text-left ring-1 ring-accent transition-colors sm:p-5 sm:pr-12'
                      : 'relative flex items-start gap-3.5 rounded-[10px] border border-border bg-card p-4 pr-11 text-left transition-colors hover:border-accent/50 sm:p-5 sm:pr-12'"
                  >
                    <div class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-primary" [ngClass]="isChosen(type.id) ? 'bg-white' : 'bg-primary/5'">
                      @switch (type.icon) {
                        @case ('project') {
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M4.5 16.5 16 5" />
                            <path d="m10 5 6 0 0 6" />
                            <path d="M6 19h12" />
                          </svg>
                        }
                        @case ('talent') {
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <rect x="3" y="7" width="18" height="13" rx="2" />
                            <path d="M8 7V5a4 4 0 0 1 8 0v2" />
                            <path d="M3 12h18" />
                          </svg>
                        }
                        @case ('investor') {
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <ellipse cx="12" cy="6" rx="7" ry="3" />
                            <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
                            <path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
                          </svg>
                        }
                        @case ('buyer') {
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M3 3v18h18"/>
                            <path d="m7 14 4-4 3 3 5-7"/>
                          </svg>
                        }
                        @case ('seller') {
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <rect x="3" y="4" width="18" height="16" rx="2"/>
                            <path d="M7 8h10"/>
                            <path d="M7 12h6"/>
                            <path d="M7 16h4"/>
                          </svg>
                        }
                        @case ('pro') {
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M12 3 2 8l10 5 10-5-10-5z"/>
                            <path d="M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5"/>
                          </svg>
                        }
                      }
                    </div>

                    <div class="min-w-0">
                      <h3 class="text-base font-semibold text-primary sm:text-lg">{{ type.title }}</h3>
                      <p class="mt-1 text-sm leading-relaxed text-muted-foreground">{{ type.description }}</p>
                    </div>

                    <span class="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full border transition-colors sm:right-5 sm:top-5"
                          [ngClass]="isChosen(type.id) ? 'border-accent bg-accent text-white' : 'border-border bg-white'" aria-hidden="true">
                      @if (isChosen(type.id)) {
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>
                      }
                    </span>
                  </button>
                }
              </div>

              <button
                type="button"
                (click)="goToStep(2)"
                [disabled]="selectedTypes().length === 0"
                [ngClass]="selectedTypes().length > 0
                  ? 'w-full rounded-[10px] bg-accent py-3.5 text-lg font-semibold text-white transition-all hover:bg-[#173bc3]'
                  : 'w-full cursor-not-allowed rounded-[10px] bg-muted py-4 text-lg font-semibold text-muted-foreground opacity-50'"
              >
                Continuer
              </button>
            </div>
          }

          @if (currentStep() === 2) {
            <div [formGroup]="basicsForm">
              <div class="mb-8 sm:mb-10">
                <h2 class="mb-3 text-3xl font-semibold text-primary sm:text-4xl">Créez votre accès</h2>
                <p class="text-sm text-muted-foreground sm:text-base">
                  Quelques informations pour ouvrir votre compte {{ selectedTypeLabel() }}
                </p>
                <p class="mt-2 text-sm text-muted-foreground"><span class="text-destructive" aria-hidden="true">*</span> Champ obligatoire</p>
              </div>

              <div class="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
                <div>
                  <label class="mb-2 block text-sm font-semibold" for="signup-name">Nom complet<span class="text-destructive" aria-hidden="true"> *</span></label>
                  <input
                    id="signup-name"
                    type="text"
                    formControlName="displayName"
                    class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                    placeholder="Marie Dupont"
                  >
                </div>

                <div>
                  <label class="mb-2 block text-sm font-semibold" for="signup-location">Département<span class="text-destructive" aria-hidden="true"> *</span></label>
                  <app-closed-select inputId="signup-location" kind="location" formControlName="location" />
                </div>

                <div class="md:col-span-2">
                  <label class="mb-2 block text-sm font-semibold" for="signup-email">Email<span class="text-destructive" aria-hidden="true"> *</span></label>
                  <input
                    id="signup-email"
                    type="email"
                    formControlName="email"
                    class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                    placeholder="vous@exemple.fr"
                  >
                  @if (emailErrorMessage()) {
                    <p class="mt-2 text-sm text-destructive">{{ emailErrorMessage() }}</p>
                  }
                </div>

                <div>
                  <label class="mb-2 block text-sm font-semibold" for="signup-password">Mot de passe<span class="text-destructive" aria-hidden="true"> *</span></label>
                  <div class="relative">
                    <input
                      id="signup-password"
                      [type]="isPasswordVisible() ? 'text' : 'password'"
                      formControlName="password"
                      class="w-full rounded-[10px] border border-input bg-white py-3 pl-4 pr-12 outline-none transition-colors focus:border-accent"
                      placeholder="8 caractères minimum"
                      aria-describedby="signup-password-criteria"
                    >
                    <button
                      type="button"
                      (click)="togglePasswordVisibility()"
                      [attr.aria-label]="isPasswordVisible() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
                      [attr.aria-pressed]="isPasswordVisible()"
                      aria-controls="signup-password"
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

                <!-- Mobile : critères sous le mot de passe ; ordinateur : mot de passe et confirmation côte à côte, critères dessous -->
                <div class="-mt-3 md:order-last md:col-span-2 md:-mt-4">
                  <app-password-criteria id="signup-password-criteria" [password]="basicsForm.controls.password.value" [wide]="true" />
                </div>

                <div>
                  <label class="mb-2 block text-sm font-semibold" for="signup-password-confirm">Confirmer le mot de passe<span class="text-destructive" aria-hidden="true"> *</span></label>
                  <div class="relative">
                    <input
                      id="signup-password-confirm"
                      [type]="isConfirmVisible() ? 'text' : 'password'"
                      formControlName="passwordConfirm"
                      autocomplete="new-password"
                      class="w-full rounded-[10px] border border-input bg-white py-3 pl-4 pr-12 outline-none transition-colors focus:border-accent"
                      placeholder="Saisissez-le une seconde fois"
                      [attr.aria-invalid]="passwordMismatch()"
                      [attr.aria-describedby]="passwordMismatch() ? 'signup-password-confirm-error' : null"
                    >
                    <button
                      type="button"
                      (click)="isConfirmVisible.set(!isConfirmVisible())"
                      [attr.aria-label]="isConfirmVisible() ? 'Masquer la confirmation du mot de passe' : 'Afficher la confirmation du mot de passe'"
                      [attr.aria-pressed]="isConfirmVisible()"
                      aria-controls="signup-password-confirm"
                      class="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                    >
                      @if (isConfirmVisible()) {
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
                  @if (passwordMismatch()) {
                    <p id="signup-password-confirm-error" class="mt-2 text-sm text-destructive" role="alert">Les deux mots de passe ne sont pas identiques</p>
                  }
                </div>
              </div>

              @if (basicsForm.invalid && basicsForm.touched) {
                <p class="mt-5 text-sm text-destructive">
                  Renseignez un nom, une localisation, un email valide et un mot de passe qui respecte les critères ci-dessus, saisi deux fois à l’identique
                </p>
              }

              <div class="mt-8 flex flex-col gap-3 sm:mt-10 sm:flex-row sm:items-center sm:gap-4">
                <button
                  type="button"
                  (click)="goToStep(1)"
                  class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm"
                >
                  Retour
                </button>
                <button
                  type="button"
                  (click)="goToStep(3)"
                  class="flex-1 rounded-[10px] bg-accent py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]"
                >
                  Continuer
                </button>
              </div>
            </div>
          }

          @if (currentStep() === 3) {
            <!-- Champ obligatoire manquant après l'envoi : bordure rouge (classes posées par Angular), message sous le champ. -->
            <div [formGroup]="detailsForm" class="[&_input.ng-invalid.ng-touched]:border-destructive [&_select.ng-invalid.ng-touched]:border-destructive [&_.ng-invalid.ng-touched_select]:border-destructive">
              <div class="mb-8 sm:mb-10">
                <h2 class="mb-3 text-3xl font-semibold text-primary sm:text-4xl">Derniers détails</h2>
                <p class="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">{{ detailStepPrompt() }}</p>
                <p class="mt-2 text-sm text-muted-foreground"><span class="text-destructive" aria-hidden="true">*</span> Champ obligatoire</p>
              </div>

              @if (isSelected('entrepreneur')) {
                @if (selectedTypes().length > 1) {
                  <h3 class="mb-4 mt-8 text-lg font-semibold text-primary">Votre projet</h3>
                }
                <div class="mt-8 grid grid-cols-1 [h3+&]:mt-0 gap-5 md:grid-cols-2 md:gap-6">
                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="project-name">Nom du projet<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <input
                      id="project-name"
                      type="text"
                      formControlName="projectName"
                      class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                      placeholder="Nom du projet"
                    >
                    @if (fieldError('projectName')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Indiquez le nom du projet, même provisoire</p>
                    }
                  </div>

                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="project-sector">Secteur<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <app-closed-select inputId="project-sector" kind="sector" formControlName="projectSector" />
                    @if (fieldError('projectSector')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez un secteur</p>
                    }
                  </div>

                  <div class="md:col-span-2">
                    <label class="mb-2 block text-sm font-semibold" for="project-stage">Stade du projet<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <select
                      id="project-stage"
                      formControlName="projectStage"
                      class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                    >
                      <option value="">Choisir le stade</option>
                      @for (stage of projectStages; track stage.value) {
                        <option [value]="stage.value">{{ stage.label }}</option>
                      }
                    </select>
                    @if (fieldError('projectStage')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez le stade du projet</p>
                    }
                  </div>
                </div>
              }

              @if (isSelected('talent')) {
                @if (selectedTypes().length > 1) {
                  <h3 class="mb-4 mt-8 text-lg font-semibold text-primary">Votre profil d'associé</h3>
                }
                <div class="mt-8 grid grid-cols-1 [h3+&]:mt-0 gap-5 md:grid-cols-2 md:gap-6">
                  <!-- Choix rapides obligatoires : ils remplissent la fiche d'associé (2026-12-10d-inscription-fiches.sql). -->
                  @if (isInvestorSignup()) {
                    <div>
                      <label class="mb-2 block text-sm font-semibold" for="talent-involvement">Comment souhaitez-vous vous impliquer ?<span class="text-destructive" aria-hidden="true"> *</span></label>
                      <select id="talent-involvement" formControlName="talentInvolvement" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                        <option value="">Choisir…</option>
                        @for (involvement of associateInvolvements; track involvement.value) {
                          <option [value]="involvement.value">{{ involvement.label }}</option>
                        }
                      </select>
                      @if (fieldError('talentInvolvement')) {
                        <p class="mt-2 text-sm text-destructive" role="alert">Choisissez votre implication</p>
                      }
                      <p class="mt-2 text-sm text-muted-foreground">Aucun montant n’est demandé ni affiché : les conditions se discutent directement avec le porteur</p>
                    </div>
                  } @else {
                    <div>
                      <label class="mb-2 block text-sm font-semibold" for="talent-role">Rôle souhaité dans un projet<span class="text-destructive" aria-hidden="true"> *</span></label>
                      <select id="talent-role" formControlName="talentRole" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                        <option value="">Choisir…</option>
                        @for (role of associateRoles; track role.value) {
                          <option [value]="role.value">{{ role.label }}</option>
                        }
                      </select>
                      @if (fieldError('talentRole')) {
                        <p class="mt-2 text-sm text-destructive" role="alert">Choisissez le rôle souhaité</p>
                      }
                    </div>
                  }

                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="talent-headline">{{ isInvestorSignup() ? 'Votre métier ou parcours' : 'Votre métier' }}<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <input
                      id="talent-headline"
                      type="text"
                      formControlName="talentHeadline"
                      class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                      [placeholder]="isInvestorSignup() ? 'Ancien dirigeant, cadre, investisseur...' : 'Développeur full-stack, sales, product...'"
                    >
                    @if (fieldError('talentHeadline')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Indiquez votre métier</p>
                    }
                  </div>

                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="talent-skill">Compétence clé@if (isSkillOptional()) {&nbsp;<span class="font-normal text-muted-foreground">(facultatif)</span>} @else {<span class="text-destructive" aria-hidden="true"> *</span>}</label>
                    <input
                      id="talent-skill"
                      type="text"
                      formControlName="talentSkill"
                      class="w-full rounded-[10px] border border-input bg-white px-4 py-3 [&::-webkit-calendar-picker-indicator]:opacity-40 outline-none transition-colors focus:border-accent"
                      list="talent-skill-suggestions" autocomplete="off"
                      placeholder="Comptabilité, vente B2B, développement web…"
                    >
                    <datalist id="talent-skill-suggestions">
                      @for (skill of suggestedSkills; track skill) { <option [value]="skill"></option> }
                    </datalist>
                    @if (fieldError('talentSkill')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Indiquez au moins une compétence</p>
                    }
                  </div>

                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="talent-mobility">Mobilité<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <select id="talent-mobility" formControlName="talentMobility" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                      <option value="">Choisir…</option>
                      @for (mobility of associateMobilities; track mobility.value) {
                        <option [value]="mobility.value">{{ mobility.label }}</option>
                      }
                    </select>
                    @if (fieldError('talentMobility')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez votre mobilité</p>
                    }
                  </div>

                  <label class="flex items-center justify-between gap-4 rounded-[10px] border border-input bg-white px-4 py-4 md:col-span-2">
                    <span>
                      <span class="block font-semibold text-primary">Disponible rapidement</span>
                      <span class="text-sm text-muted-foreground">Les entrepreneurs verront si vous êtes joignable tout de suite</span>
                    </span>
                    <input type="checkbox" formControlName="talentAvailability" class="h-5 w-5 accent-accent">
                  </label>
                </div>
              }

              @if (isSelected('buyer')) {
                @if (isSelected('seller')) {
                  <h3 class="mb-4 mt-8 text-lg font-semibold text-primary">Votre recherche de reprise</h3>
                }
                <div class="mt-8 grid grid-cols-1 [h3+&]:mt-0 gap-5 md:grid-cols-2 md:gap-6">
                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="buyer-sector">Type d'entreprise recherchée@if (repriseFieldsRequired()) {<span class="text-destructive" aria-hidden="true"> *</span>}</label>
                    <app-closed-select inputId="buyer-sector" kind="sector" formControlName="maSector" />
                    @if (fieldError('maSector')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez un type d’entreprise</p>
                    }
                  </div>

                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="buyer-budget">Budget indicatif@if (repriseFieldsRequired()) {<span class="text-destructive" aria-hidden="true"> *</span>}</label>
                    <app-closed-select inputId="buyer-budget" kind="budget" formControlName="maBudget" />
                    @if (fieldError('maBudget')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez un budget</p>
                    }
                  </div>

                  <div class="md:col-span-2">
                    <label class="mb-2 block text-sm font-semibold" for="buyer-region">Zone ou région visée</label>
                    <app-closed-select inputId="buyer-region" kind="region" formControlName="maRegion" />
                  </div>
                </div>
              }

              @if (isSelected('seller') && isSelected('buyer')) {
                <!-- Reprendre et céder : la société à céder part dans un brouillon d'annonce, distinct de la recherche -->
                <h3 class="mb-1 mt-8 text-lg font-semibold text-primary">Votre entreprise à céder</h3>
                <p class="mb-4 text-sm text-muted-foreground">Facultatif : ces informations ouvrent un brouillon d’annonce, visible par vous seul</p>
                <div class="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="cession-sector">Secteur de l'entreprise</label>
                    <app-closed-select inputId="cession-sector" kind="sector" formControlName="cessionSector" />
                  </div>
                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="cession-range">Chiffre d'affaires annuel</label>
                    <app-closed-select inputId="cession-range" kind="budget" formControlName="cessionBudget" />
                  </div>
                  <div class="md:col-span-2">
                    <label class="mb-2 block text-sm font-semibold" for="cession-region">Région</label>
                    <app-closed-select inputId="cession-region" kind="region" formControlName="cessionRegion" />
                  </div>
                </div>
              }

              @if (isSelected('pro')) {
                <div class="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="pro-category">Votre métier<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <select
                      id="pro-category"
                      formControlName="proCategory"
                      class="w-full rounded-[10px] border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                      [class]="proServicesTouched() && !detailsForm.controls.proCategory.value ? 'border-destructive' : 'border-input'"
                      [attr.aria-invalid]="proServicesTouched() && !detailsForm.controls.proCategory.value"
                    >
                      <option value="">Choisir…</option>
                      @for (category of proCategories; track category.value) {
                        <option [value]="category.value">{{ category.label }}</option>
                      }
                    </select>
                    @if (proServicesTouched() && !detailsForm.controls.proCategory.value) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez votre métier</p>
                    }
                  </div>

                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="pro-company">Cabinet ou société<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <input
                      id="pro-company"
                      type="text"
                      formControlName="proCompany"
                      class="w-full rounded-[10px] border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                      [class]="proServicesTouched() && !detailsForm.controls.proCompany.value.trim() ? 'border-destructive' : 'border-input'"
                      [attr.aria-invalid]="proServicesTouched() && !detailsForm.controls.proCompany.value.trim()"
                      placeholder="Cabinet Martin & Associés"
                    >
                    @if (proServicesTouched() && !detailsForm.controls.proCompany.value.trim()) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Indiquez votre cabinet ou votre société</p>
                    }
                  </div>

                  <!-- Choix rapides obligatoires : ils remplissent la fiche de l'annuaire (2026-12-10d-inscription-fiches.sql). -->
                  <fieldset class="md:col-span-2">
                    <legend class="mb-2 text-sm font-semibold">Vos domaines d'intervention<span class="text-destructive" aria-hidden="true"> *</span>&nbsp;<span class="font-normal text-muted-foreground">(au moins un)</span></legend>
                    <div class="grid gap-2 sm:grid-cols-2">
                      @for (service of proServiceOptions; track service.value) {
                        <label class="flex cursor-pointer items-center gap-3 rounded-[10px] border bg-white px-4 py-3 text-sm"
                               [class]="proServices().includes(service.value) ? 'border-accent text-primary' : 'border-input'">
                          <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="proServices().includes(service.value)" (change)="toggleProService(service.value)">
                          {{ service.label }}
                        </label>
                      }
                    </div>
                    @if (proServicesMissing()) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez au moins un domaine d'intervention</p>
                    }
                  </fieldset>

                  <fieldset class="md:col-span-2">
                    <legend class="mb-2 text-sm font-semibold">Comment intervenez-vous ?<span class="text-destructive" aria-hidden="true"> *</span>&nbsp;<span class="font-normal text-muted-foreground">(l'un, l'autre ou les deux)</span></legend>
                    <div class="grid grid-cols-2 gap-2">
                      <label class="flex cursor-pointer items-center gap-3 rounded-[10px] border bg-white px-4 py-3 text-sm" [class]="proOnSite() ? 'border-accent text-primary' : 'border-input'">
                        <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="proOnSite()" (change)="proOnSite.set(!proOnSite())">
                        Sur place
                      </label>
                      <label class="flex cursor-pointer items-center gap-3 rounded-[10px] border bg-white px-4 py-3 text-sm" [class]="proRemote() ? 'border-accent text-primary' : 'border-input'">
                        <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="proRemote()" (change)="proRemote.set(!proRemote())">
                        À distance
                      </label>
                    </div>
                    @if (proModesMissing()) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Indiquez si vous intervenez sur place, à distance ou les deux</p>
                    }
                  </fieldset>

                  <p class="text-sm text-muted-foreground md:col-span-2">
                    Après l'inscription, activez votre fiche dans l'annuaire des professionnels depuis la page Tarifs : le premier mois est offert
                  </p>
                </div>
              }

              @if (isSelected('seller') && !isSelected('buyer')) {
                <div class="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="seller-sector">Secteur de l'entreprise@if (repriseFieldsRequired()) {<span class="text-destructive" aria-hidden="true"> *</span>}</label>
                    <app-closed-select inputId="seller-sector" kind="sector" formControlName="maSector" />
                    @if (fieldError('maSector')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez le secteur</p>
                    }
                  </div>

                  <div>
                    <label class="mb-2 block text-sm font-semibold" for="seller-range">Chiffre d'affaires annuel@if (repriseFieldsRequired()) {<span class="text-destructive" aria-hidden="true"> *</span>}</label>
                    <app-closed-select inputId="seller-range" kind="budget" formControlName="maBudget" />
                    @if (fieldError('maBudget')) {
                      <p class="mt-2 text-sm text-destructive" role="alert">Choisissez une tranche de chiffre d’affaires</p>
                    }
                  </div>

                  <div class="md:col-span-2">
                    <label class="mb-2 block text-sm font-semibold" for="seller-region">Région</label>
                    <app-closed-select inputId="seller-region" kind="region" formControlName="maRegion" />
                  </div>
                </div>
              }


              <!-- Affiché après un essai d'envoi seulement : apparu au départ d'un champ, il décalait le bouton sous le clic. -->
              @if ((detailsForm.invalid && detailsSubmitted()) || proServicesMissing() || proModesMissing()) {
                <p class="mt-5 text-sm text-destructive">
                  Complétez les informations demandées pour terminer l'inscription
                </p>
              }

              @if (errorMessage()) {
                <div role="alert" class="mt-5 rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                  {{ errorMessage() }}
                </div>
              }

              <div class="mt-8 flex flex-col gap-3 sm:mt-10 sm:flex-row sm:items-center sm:gap-4">
                <button
                  type="button"
                  (click)="goToStep(2)"
                  class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm"
                >
                  Retour
                </button>
                <button
                  type="button"
                  (click)="submitRegistration()"
                  [disabled]="isSubmitting()"
                  [ngClass]="isSubmitting() ? 'cursor-wait opacity-70' : ''"
                  class="flex-1 rounded-[10px] bg-accent py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]"
                >
                  {{ isSubmitting() ? 'Création du compte...' : 'Créer mon compte' }}
                </button>
              </div>
              <p class="mt-4 text-center text-xs leading-relaxed text-muted-foreground sm:text-left">
                En créant votre compte, vous acceptez les
                <a routerLink="/conditions-generales" target="_blank" class="font-semibold text-accent hover:underline">conditions générales</a>
                et déclarez agir dans un cadre professionnel ou en vue de reprendre ou de créer une entreprise
              </p>
            </div>
          }
        </div>

        <p class="mt-6 text-center text-sm text-muted-foreground animate-fade-in delay-700">
          Vous avez déjà un compte ?
          <a
            routerLink="/connexion"
            [queryParams]="returnUrl() ? { returnUrl: returnUrl() } : null"
            class="font-semibold text-accent hover:underline"
          >Se connecter</a>
        </p>
      </div>
    </div>
    </div>
  `
})
export class InscriptionComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly ma = inject(MaService);
  private readonly navState = inject(NavStateService);
  private readonly route = inject(ActivatedRoute);

  readonly totalSteps = 3;
  readonly currentStep = signal(1);
  // Compte multi-usages : plusieurs choix possibles (« Je propose des services d’accompagnement » est exclusif).
  // ?profil=buyer (depuis une annonce) : choix présélectionné, modifiable à l'étape 1.
  readonly choices = signal<ProfileChoice[]>(
    PROFILE_CHOICES.filter(choice => isChoiceEnabled(choice) && choice === this.route.snapshot.queryParamMap.get('profil'))
  );
  // Types de compte correspondants : « associé investisseur » est un associé.
  readonly selectedTypes = computed<ProfileType[]>(() =>
    [...new Set(this.choices().map(choice => (choice === 'investor' ? 'talent' : choice)))]
  );
  // Associé investisseur : rôle déjà choisi ; la compétence reste demandée s'il se présente aussi comme associé.
  readonly isInvestorSignup = computed(() => this.choices().includes('investor'));
  readonly isSkillOptional = computed(() => this.isInvestorSignup() && !this.choices().includes('talent'));
  readonly returnUrl = signal<string | null>(this.route.snapshot.queryParamMap.get('returnUrl'));
  readonly isPasswordVisible = signal(false);
  // Confirmation : son propre bouton « œil », indépendant de celui du mot de passe.
  readonly isConfirmVisible = signal(false);
  readonly errorMessage = signal('');
  readonly isSubmitting = signal(false);

  constructor() {
    // Choix présélectionné par le lien (?profil=…) : mêmes règles de saisie qu'un clic.
    queueMicrotask(() => this.updateDetailValidators(this.selectedTypes()));
  }

  togglePasswordVisibility(): void {
    this.isPasswordVisible.update((isVisible) => !isVisible);
  }

  readonly basicsForm = this.fb.nonNullable.group({
    displayName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email, registrationEmailValidator()]],
    password: ['', [Validators.required, passwordPolicyValidator]],
    passwordConfirm: ['', Validators.required],
    location: ['', Validators.required],
  }, { validators: passwordsMatchValidator });

  private readonly basicsValues = toSignal(this.basicsForm.valueChanges, { initialValue: this.basicsForm.getRawValue() });
  private readonly passwordConfirmTouched = signal(false);

  // Message affiché une fois la confirmation saisie (ou le formulaire validé), tant que les deux saisies diffèrent.
  readonly passwordMismatch = computed(() => {
    const values = this.basicsValues();
    return (this.passwordConfirmTouched() || !!values.passwordConfirm) && values.password !== values.passwordConfirm;
  });

  readonly detailsForm = this.fb.nonNullable.group({
    projectName: [''],
    projectSector: [''],
    projectStage: [''],
    talentHeadline: [''],
    talentSkill: [''],
    talentAvailability: [true],
    maSector: [''],
    maBudget: [''],
    maRegion: [''],
    cessionSector: [''],
    cessionBudget: [''],
    cessionRegion: [''],
    proCategory: [''],
    proCompany: [''],
    talentRole: [''],
    talentMobility: [''],
    talentInvolvement: [''],
  });

  // « Associé investisseur » se choisit à l'étape 1.
  readonly associateRoles = ASSOCIATE_ROLES.filter(role => role.value !== 'investisseur');
  readonly associateInvolvements = ASSOCIATE_INVOLVEMENTS;
  readonly suggestedSkills = SUGGESTED_SKILLS;
  readonly associateMobilities = ASSOCIATE_MOBILITIES;
  readonly proServiceOptions = PRO_SERVICES;
  readonly proServices = signal<ProService[]>([]);
  readonly proServicesTouched = signal(false);
  readonly detailsSubmitted = signal(false);

  fieldError(name: keyof typeof this.detailsForm.controls): boolean {
    const control = this.detailsForm.controls[name];
    return control.invalid && (control.touched || this.detailsSubmitted());
  }
  readonly proServicesMissing = computed(() => this.proServicesTouched() && this.isSelected('pro') && this.proServices().length === 0);
  readonly proOnSite = signal(false);
  readonly proRemote = signal(false);
  readonly proModesMissing = computed(() => this.proServicesTouched() && this.isSelected('pro') && !this.proOnSite() && !this.proRemote());

  toggleProService(value: ProService): void {
    this.proServices.update(list => list.includes(value) ? list.filter(item => item !== value) : [...list, value]);
  }

  // Choix rapides de l'étape 3 : la fiche d'associé ou de pro part déjà remplie (rien si rien n'est choisi).
  private signupAssociateDetails(): AssociateDetails | undefined {
    const investor = this.isInvestorSignup();
    const role = investor ? 'investisseur' : ASSOCIATE_ROLES.find(option => option.value === this.detailsForm.controls.talentRole.getRawValue())?.value ?? null;
    const mobility = ASSOCIATE_MOBILITIES.find(option => option.value === this.detailsForm.controls.talentMobility.getRawValue())?.value ?? null;
    const involvement = investor ? ASSOCIATE_INVOLVEMENTS.find(option => option.value === this.detailsForm.controls.talentInvolvement.getRawValue())?.value ?? null : null;
    return role || mobility ? { ...EMPTY_ASSOCIATE_DETAILS, role, mobility, involvement } : undefined;
  }

  private signupProDetails(): ProDetails | undefined {
    return { ...EMPTY_PRO_DETAILS, services: this.proServices(), onSite: this.proOnSite(), remote: this.proRemote() };
  }

  readonly proCategories = (Object.keys(PRO_CATEGORY_LABELS) as ProCategory[]).map(value => ({ value, label: PRO_CATEGORY_LABELS[value] }));

  readonly progressPercent = computed(() =>
    Math.round((this.currentStep() / this.totalSteps) * 100)
  );

  // Recherche de reprise obligatoire seulement pour un repreneur ou un cédant seul (voir updateDetailValidators).
  readonly repriseFieldsRequired = computed(() => {
    const types = this.selectedTypes();
    return types.length === 1 && (types[0] === 'buyer' || types[0] === 'seller');
  });
  readonly selectedTypeLabel = computed(() => {
    const types = this.selectedTypes();
    const activeType = types.length === 1 ? types[0] : null;
    switch (activeType) {
      case 'entrepreneur':
        return 'porteur de projet';
      case 'talent':
        return this.isSkillOptional() ? 'associé investisseur' : 'associé';
      case 'buyer':
        return 'acheteur / repreneur';
      case 'seller':
        return 'vendeur M&A';
      case 'pro':
        return 'professionnel';
      default:
        return 'Foundeel';
    }
  });

  readonly detailStepDescription = computed(() => {
    return this.isSelected('entrepreneur')
      ? 'Présentez rapidement votre projet pour que les futurs associés sachent ce que vous construisez'
      : 'Présentez votre expertise pour que les entrepreneurs trouvent le bon profil plus vite';
  });

  readonly detailStepPrompt = computed(() => {
    const types = this.selectedTypes();
    if (types.length > 1) {
      return 'Complétez les informations utiles à chacun de vos choix';
    }

    switch (types[0]) {
      case 'entrepreneur':
        return 'Présentez rapidement votre projet pour que les futurs associés sachent ce que vous construisez';
      case 'talent':
        return this.isSkillOptional()
          ? 'Présentez-vous en quelques mots : les porteurs de projet sauront ce que vous apportez, en plus d’un financement'
          : 'Présentez votre expertise pour que les entrepreneurs trouvent le bon profil plus vite';
      case 'buyer':
        return 'Indiquez ce que vous souhaitez reprendre pour repérer les entreprises qui vous correspondent';
      case 'seller':
        return 'Cadrez votre projet de cession pour préparer une annonce claire et confidentielle';
      case 'pro':
        return 'Présentez votre activité pour apparaître auprès des cédants et des repreneurs';
      default:
        return 'Complétez les informations utiles pour personnaliser votre parcours';
    }
  });

  readonly profileTypes: ProfileOption[] = this.allProfileTypes().filter(type => isChoiceEnabled(type.id));

  private allProfileTypes(): ProfileOption[] {
    return [
    {
      id: 'entrepreneur',
      icon: 'project',
      title: 'Je cherche des associés',
      description: 'Je construis un projet et je veux trouver les bons associés, avec des compétences ou un apport',
    },
    {
      id: 'talent',
      icon: 'talent',
      title: 'Je veux devenir associé',
      description: 'Je veux découvrir des projets et rejoindre une équipe avec mes compétences',
    },
    {
      id: 'investor',
      icon: 'investor',
      title: 'Je veux devenir associé investisseur',
      description: 'J’apporte un financement à un projet et je m’implique à ma manière, sans compétence exigée',
    },
    {
      id: 'buyer',
      icon: 'buyer',
      title: 'Je veux reprendre une entreprise',
      description: 'Je consulte les annonces et je débloque les dossiers qui m’intéressent, 50 € par entreprise',
    },
    {
      id: 'seller',
      icon: 'seller',
      title: 'Je veux céder mon entreprise',
      description: 'Je publie gratuitement une annonce anonyme et j’échange avec les repreneurs',
    },
    {
      id: 'pro',
      icon: 'pro',
      title: 'Je propose des services d’accompagnement',
      description: 'Expert-comptable, avocat, notaire ou cabinet de cession : compte à part, pour être visible et accompagner des cessions',
    },
    ];
  }

  readonly projectStages = PROJECT_STAGES;

  emailErrorMessage(): string {
    const emailControl = this.basicsForm.controls.email;

    if (!emailControl.touched && !emailControl.dirty) {
      return '';
    }

    if (emailControl.hasError('required')) {
      return 'Renseignez votre email.';
    }

    if (emailControl.hasError('email') || emailControl.hasError('invalidEmail')) {
      return EMAIL_POLICY_MESSAGES.invalidEmail;
    }

    if (emailControl.hasError('emailAlias')) {
      return EMAIL_POLICY_MESSAGES.emailAlias;
    }

    if (emailControl.hasError('temporaryEmail')) {
      return EMAIL_POLICY_MESSAGES.temporaryEmail;
    }

    return '';
  }

  isSelected(id: ProfileType): boolean {
    return this.selectedTypes().includes(id);
  }

  isChosen(id: ProfileChoice): boolean {
    return this.choices().includes(id);
  }

  toggleType(id: ProfileChoice): void {
    this.choices.update(types => {
      if (id === 'pro') {
        return types.includes('pro') ? [] : ['pro'];
      }

      const others = types.filter(type => type !== 'pro');
      return others.includes(id) ? others.filter(type => type !== id) : [...others, id];
    });
    this.errorMessage.set('');
    this.updateDetailValidators(this.selectedTypes());
  }

  goToStep(step: number): void {
    if (step === 2 && this.selectedTypes().length === 0) {
      return;
    }

    if (step === 3) {
      this.basicsForm.markAllAsTouched();
      this.passwordConfirmTouched.set(true);

      if (this.basicsForm.invalid) {
        return;
      }
    }

    this.currentStep.set(step);
  }

  async submitRegistration(): Promise<void> {
    const types = this.selectedTypes();

    if (types.length === 0) {
      this.currentStep.set(1);
      return;
    }

    const usages = types.filter((type): type is Exclude<ProfileType, 'pro'> => type !== 'pro').map(type => TYPE_TO_USAGE[type]);
    const profileType: ProfileType = types.includes('pro') ? 'pro' : primaryProfileType(usages);

    this.errorMessage.set('');
    this.detailsForm.markAllAsTouched();
    this.proServicesTouched.set(true);
    this.detailsSubmitted.set(true);

    if (this.detailsForm.invalid || (types.includes('pro') && (this.proServices().length === 0 || (!this.proOnSite() && !this.proRemote())))) {
      return;
    }

    if (this.basicsForm.invalid) {
      this.currentStep.set(2);
      this.basicsForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const result = await this.auth.signUp(
        {
          displayName: this.basicsForm.controls.displayName.getRawValue(),
          email: this.basicsForm.controls.email.getRawValue(),
          password: this.basicsForm.controls.password.getRawValue(),
          location: this.basicsForm.controls.location.getRawValue(),
          profileType,
          usages,
          projectName: this.detailsForm.controls.projectName.getRawValue(),
          projectSector: this.detailsForm.controls.projectSector.getRawValue(),
          projectStage: this.detailsForm.controls.projectStage.getRawValue(),
          talentHeadline: this.detailsForm.controls.talentHeadline.getRawValue(),
          talentSkill: this.detailsForm.controls.talentSkill.getRawValue(),
          talentAvailability: this.detailsForm.controls.talentAvailability.getRawValue(),
          maSector: this.detailsForm.controls.maSector.getRawValue(),
          maBudget: this.detailsForm.controls.maBudget.getRawValue(),
          maRegion: this.detailsForm.controls.maRegion.getRawValue(),
          ...(usages.includes('cession') && usages.includes('reprise') ? {
            cessionSector: this.detailsForm.controls.cessionSector.getRawValue(),
            cessionBudget: this.detailsForm.controls.cessionBudget.getRawValue(),
            cessionRegion: this.detailsForm.controls.cessionRegion.getRawValue(),
          } : {}),
          proCategory: (this.detailsForm.controls.proCategory.getRawValue() || undefined) as ProCategory | undefined,
          proCompany: this.detailsForm.controls.proCompany.getRawValue(),
          associateDetails: types.includes('talent') ? this.signupAssociateDetails() : undefined,
          proDetails: types.includes('pro') ? this.signupProDetails() : undefined,
        },
        this.returnUrl()
      );

      if (!result.success) {
        this.errorMessage.set(result.message ?? 'Création du compte impossible.');
      }
      // Cédant : les informations de la société partent dans un brouillon d'annonce privé (en base :
      // route_signup_ma_fields ; ici, le mode démo).
      const uid = this.auth.currentUser()?.uid;
      if (result.success && uid && usages.includes('cession') && !usages.includes('reprise')) {
        if (await this.ma.createLocalSignupDraft(uid, this.detailsForm.controls.maSector.getRawValue(), this.detailsForm.controls.maRegion.getRawValue(), this.detailsForm.controls.maBudget.getRawValue())) {
          this.navState.markListing();
        }
      }
      if (result.success && uid && usages.includes('cession') && usages.includes('reprise')) {
        const { cessionSector, cessionRegion, cessionBudget } = this.detailsForm.controls;
        if (await this.ma.createLocalSignupDraft(uid, cessionSector.getRawValue(), cessionRegion.getRawValue(), cessionBudget.getRawValue())) {
          this.navState.markListing();
        }
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private updateDetailValidators(types: ProfileType[]): void {
    const {
      projectName,
      projectSector,
      projectStage,
      talentHeadline,
      talentSkill,
      maSector,
      maBudget,
      proCategory,
      proCompany,
      talentRole,
      talentMobility,
      talentInvolvement,
    } = this.detailsForm.controls;

    projectName.clearValidators();
    projectSector.clearValidators();
    projectStage.clearValidators();
    talentHeadline.clearValidators();
    talentSkill.clearValidators();
    maSector.clearValidators();
    maBudget.clearValidators();
    proCategory.clearValidators();
    proCompany.clearValidators();
    talentRole.clearValidators();
    talentMobility.clearValidators();
    talentInvolvement.clearValidators();

    // Projet et compétences : nécessaires pour publier le projet et compléter le profil d'associé.
    // Reprise et cession : secteur et budget demandés seulement si c'est l'unique choix (personnalisation).
    if (types.includes('entrepreneur')) {
      projectName.setValidators([Validators.required]);
      projectSector.setValidators([Validators.required]);
      projectStage.setValidators([Validators.required]);
    }

    if (types.includes('talent')) {
      talentHeadline.setValidators([Validators.required]);
      talentSkill.setValidators(this.isSkillOptional() ? [] : [Validators.required]);
      // Fiche d'associé : rôle souhaité (ou implication, associé investisseur) et mobilité demandés dès l'inscription.
      talentRole.setValidators(this.isInvestorSignup() ? [] : [Validators.required]);
      talentInvolvement.setValidators(this.isInvestorSignup() ? [Validators.required] : []);
      talentMobility.setValidators([Validators.required]);
    }

    if (types.includes('pro')) {
      proCategory.setValidators([Validators.required]);
      proCompany.setValidators([Validators.required, Validators.pattern(/\S/)]);
      // Fiche de l'annuaire : mode d'intervention demandé dès l'inscription (domaines vérifiés à l'envoi).
    }

    if (types.length === 1 && (types[0] === 'buyer' || types[0] === 'seller')) {
      maSector.setValidators([Validators.required]);
      maBudget.setValidators([Validators.required]);
    }

    projectName.updateValueAndValidity({ emitEvent: false });
    projectSector.updateValueAndValidity({ emitEvent: false });
    projectStage.updateValueAndValidity({ emitEvent: false });
    talentHeadline.updateValueAndValidity({ emitEvent: false });
    talentSkill.updateValueAndValidity({ emitEvent: false });
    maSector.updateValueAndValidity({ emitEvent: false });
    maBudget.updateValueAndValidity({ emitEvent: false });
    proCategory.updateValueAndValidity({ emitEvent: false });
    proCompany.updateValueAndValidity({ emitEvent: false });
    talentRole.updateValueAndValidity({ emitEvent: false });
    talentMobility.updateValueAndValidity({ emitEvent: false });
    talentInvolvement.updateValueAndValidity({ emitEvent: false });
  }
}
