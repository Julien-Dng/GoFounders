import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, NgZone, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  EMPTY_PROJECT_DETAILS,
  PROJECT_COMMITMENTS,
  PROJECT_CONTRIBUTIONS,
  PROJECT_EQUITIES,
  PROJECT_REMUNERATIONS,
  PROJECT_ROLES,
  PROJECT_ROLES_MAX,
  PROJECT_ROLE_SKILLS_MAX,
  PROJECT_STAGES,
  PROJECT_STARTS,
  PROJECT_TAGLINE_MAX,
  PROJECT_TEAM_SKILLS_MAX,
  PROJECT_TEXT_MAX,
  PROJECT_WORK_MODES,
  ProjectCommitment,
  ProjectContribution,
  ProjectDetails,
  ProjectEquity,
  ProjectRemuneration,
  ProjectRole,
  ProjectStart,
  isProjectRoleComplete,
  rolesSkills,
} from '../../../core/config/project-details';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, PHOTO_REQUIRED_MESSAGE, UpdateProfilePayload } from '../../../core/services/auth.service';
import { ProjectService } from '../../../core/services/project.service';
import { MaService } from '../../../core/services/ma.service';
import { ProjectAccessRequest, ProjectAccessService } from '../../../core/services/project-access.service';
import { DEFAULT_NDA_OPTIONS, NdaOptions, downloadTextFile, ndaProofDocument } from '../../../core/legal/nda';
import { NdaOptionsComponent } from '../../../shared/components/nda-options/nda-options.component';
import { ProjectAccessStatus } from '../../../core/models/supabase-database.model';
import { INVESTMENT_OPTIONS, InvestmentReadiness, MIN_PRESENTATION_LENGTH, PRO_CATEGORY_LABELS, ProCategory, hasUsage, hasRepriseSearch, isBuyerOnly, isProjectPresented, isSellerOnly, profileTabsFor, repriseSearchProgress, usagesOf } from '../../../core/models/user.model';
import { isEnabled } from '../../../core/config/features';
import { ASSOCIATE_MOBILITIES, ASSOCIATE_ROLES, AssociateMobility, ASSOCIATE_SECTORS, ASSOCIATE_SECTORS_MAX, ASSOCIATE_WANTED_PROJECT_MAX, AssociateDetails, AssociateSector, EMPTY_ASSOCIATE_DETAILS } from '../../../core/config/associate-details';
import { EMPTY_PRO_DETAILS, PRO_CLIENT_TYPES, PRO_COVERAGES, PRO_SERVICES, PRO_TAGLINE_MAX, ProClientType, ProCoverage, ProDetails, ProService } from '../../../core/config/pro-details';
import { TagInputComponent } from '../../../shared/components/tag-input/tag-input.component';
import { ShowcaseTalentComponent } from '../../../shared/components/showcase-talent/showcase-talent.component';
import { SectorIconComponent } from '../../../shared/components/sector-icon/sector-icon.component';
import { ProfileVerificationCardComponent } from '../../../shared/components/profile-verification-card/profile-verification-card.component';

@Component({
  selector: 'app-modifier-profil',
  standalone: true,
  imports: [NgClass, ReactiveFormsModule, RouterLink, ProfileVerificationCardComponent, TagInputComponent, NdaOptionsComponent, ShowcaseTalentComponent, SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Champ invalide après une tentative d'enregistrement : bordure rouge.
  styles: [`
    input.ng-invalid.ng-touched,
    textarea.ng-invalid.ng-touched,
    select.ng-invalid.ng-touched {
      border-color: var(--destructive);
    }
  `],
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-14 pt-20 sm:px-6 sm:pt-24 lg:px-8">
      <div class="mx-auto w-full max-w-6xl">
        <div class="mb-5 sm:mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <a
              [routerLink]="profileLink()"
              class="mb-4 hidden items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-accent sm:inline-flex"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="m15 18-6-6 6-6"/>
              </svg>
              Retour au profil
            </a>
            <h1 class="flex items-center justify-between gap-3 text-2xl font-semibold text-primary sm:text-4xl">{{ heading().title }}
              @if (mode === 'projet') {
                <span class="inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold sm:hidden" [class]="isProjectPublished() ? 'bg-emerald-50 text-emerald-800' : 'bg-white text-muted-foreground ring-1 ring-border'"><span class="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true"></span>{{ isProjectPublished() ? 'Publié' : 'Brouillon' }}</span>
              }
            </h1>
            <p class="mt-2 hidden max-w-2xl text-sm leading-relaxed text-muted-foreground sm:block sm:text-base">{{ heading().subtitle }}</p>
            @if (associatesEnabled && !isPro()) {
              <!-- Une même rubrique « Mon profil » : seuls les onglets qui concernent le membre (objectif choisi ou contenu
                   déjà commencé, voir profileTabsFor) ; l'onglet de la page ouverte reste affiché (accès direct). -->
              @if (visibleTabs().length > 1) {
              <nav class="mt-3 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] sm:mt-5 [&::-webkit-scrollbar]:hidden" aria-label="Mon profil">
                @for (item of visibleTabs(); track item.path) {
                  <a [routerLink]="item.path" [attr.aria-current]="mode === item.mode ? 'page' : null"
                     class="-mb-px flex-1 whitespace-nowrap border-b-2 px-2 py-2.5 text-center text-sm font-semibold transition-colors sm:flex-none sm:px-4"
                     [class]="mode === item.mode ? 'border-accent text-primary' : 'border-transparent text-muted-foreground hover:text-primary'"><span class="sm:hidden">{{ item.short }}</span><span class="hidden sm:inline">{{ item.label }}</span></a>
                }
              </nav>
              }
              @if (discoverActions().length) {
                <!-- Usage pas encore choisi : un accès discret au formulaire, qui ne rend rien public. -->
                <p class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span class="text-muted-foreground">{{ discoverQuestion() }}</span>
                  @for (action of discoverActions(); track action.path) {
                    <a [routerLink]="action.path" class="font-semibold text-accent hover:underline">{{ action.label }}&nbsp;<span aria-hidden="true">→</span></a>
                  }
                </p>
              }
            }
          </div>

          <!-- Cédant seul : aucun pourcentage (rien d'obligatoire dans son profil). Repreneur seul : progression de sa
               recherche (ce qui sert au cédant). Les autres : complétion du profil. -->
          @if (mode === 'profil' && !sellerOnly()) {
          <div class="rounded-2xl border border-border bg-white px-5 py-4">
            @if (buyerOnly()) {
              <div class="text-sm font-semibold text-muted-foreground">Ma recherche de reprise</div>
              <div class="mt-1 text-2xl font-semibold text-accent">{{ searchProgress().done }}/{{ searchProgress().total }}</div>
            } @else {
              <div class="text-sm font-semibold text-muted-foreground">Complétion actuelle</div>
              <div class="mt-1 text-2xl font-semibold text-accent">{{ currentUser()?.profileComplete ?? 0 }}%</div>
            }
          </div>
          }
        </div>

        @if (mode === 'profil' && !sellerOnly() && !buyerOnly()) {

        <div class="mb-6 rounded-lg bg-white shadow-lg ring-1 ring-border p-5 sm:p-6">
          <h2 class="text-2xl text-primary">Un profil complet inspire plus vite confiance</h2>
          <p class="mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Ajoutez une photo nette, une bio concrète et quelques liens utiles. L'objectif n'est pas de faire long, mais de donner assez de signaux pour déclencher une conversation qualifiée
          </p>
        </div>
        }

        @if (returnTo) {
          <!-- Arrivé depuis « Finalisez d'abord… » : on garde la personne à qui écrire en vue -->
          <div class="mx-auto mb-6 flex max-w-3xl flex-col gap-3 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
               [class]="returnReady() ? 'border-green-200 bg-green-50' : 'border-accent/20 bg-accent/5'" role="status">
            <p class="text-sm font-medium" [class]="returnReady() ? 'text-green-800' : 'text-primary'">
              @if (returnReady()) {
                C’est prêt : vous pouvez écrire {{ returnName ? 'à ' + returnName : 'à ce membre' }}
              } @else {
                {{ mode === 'projet' ? 'Présentez votre projet' : 'Complétez votre profil d’associé' }} pour écrire {{ returnName ? 'à ' + returnName : 'à ce membre' }}, puis enregistrez{{ mode === 'projet' ? ' (le brouillon suffit)' : '' }}
              }
            </p>
            <div class="flex flex-shrink-0 flex-wrap items-center gap-3">
              @if (returnReady()) {
                <button type="button" (click)="goWrite()" class="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent/90">Écrire {{ returnName ? 'à ' + returnName : 'maintenant' }}</button>
              }
              <button type="button" (click)="goBack()" class="text-sm font-semibold text-accent hover:underline">{{ returnIsConversation ? 'Revenir à la conversation' : 'Revenir à son profil' }}</button>
            </div>
          </div>
        }

        <div class="grid gap-6" [class]="mode === 'profil' ? 'xl:grid-cols-[340px_minmax(0,1fr)]' : 'mx-auto max-w-3xl'">
          @if (mode === 'profil') {
          <aside class="self-start rounded-3xl bg-white shadow-lg ring-1 ring-border p-6">
            <div class="text-center">
              <div class="mx-auto mb-4 h-32 w-32 overflow-hidden rounded-3xl border border-border bg-primary">
                @if (previewPhoto()) {
                  <img [src]="previewPhoto()" alt="Aperçu de la photo de profil" class="h-full w-full object-cover">
                } @else {
                  <div class="flex h-full w-full items-center justify-center text-4xl font-semibold text-white">
                    {{ initials() }}
                  </div>
                }
              </div>

              <input id="profile-photo-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="sr-only" (change)="onPhotoSelected($event)">

              <label
                for="profile-photo-input"
                class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition-all hover:bg-primary/90"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                  <circle cx="12" cy="13" r="4"/>
                </svg>
                Modifier la photo
              </label>

              @if (previewPhoto()) {
                <button
                  type="button"
                  (click)="removePhoto()"
                  class="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                >
                  Supprimer la photo
                </button>
              }

              @if (photoMessage()) {
                <div class="mt-3 rounded-xl border border-accent/15 bg-accent/5 px-3 py-2 text-sm font-semibold text-accent">
                  {{ photoMessage() }}
                </div>
              }

              @if (photoErrorMessage()) {
                <div class="mt-3 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm font-semibold text-destructive">
                  {{ photoErrorMessage() }}
                </div>
              }
            </div>

          </aside>
          }

          <section class="rounded-3xl bg-white shadow-lg ring-1 ring-border p-6 sm:p-8">
            <div [formGroup]="profileForm" class="space-y-8">
              <p class="-mb-4 text-sm text-muted-foreground"><span class="text-destructive" aria-hidden="true">*</span> Champ obligatoire</p>
              @if (mode === 'associe') {
                <!-- Photo : la même que sur le profil général. -->
                <div class="flex items-center gap-5">
                  <div class="h-24 w-24 flex-shrink-0 overflow-hidden rounded-2xl bg-primary text-2xl font-semibold text-white">
                    @if (previewPhoto()) {
                      <img [src]="previewPhoto()" alt="Votre photo" class="h-full w-full object-cover">
                    } @else {
                      <span class="flex h-full w-full items-center justify-center">{{ initials() }}</span>
                    }
                  </div>
                  <div>
                    <label for="associate-photo-input" class="cursor-pointer font-semibold text-accent hover:underline">{{ previewPhoto() ? 'Modifier la photo' : 'Ajouter une photo' }}</label>
                    <input id="associate-photo-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="sr-only" (change)="onPhotoSelected($event)">
                    <p class="mt-1 text-sm text-muted-foreground">JPG, PNG ou WebP, 5 Mo au plus</p>
                    @if (photoMessage()) { <p class="mt-1 text-sm text-emerald-700">{{ photoMessage() }}</p> }
                    @if (photoErrorMessage()) { <p class="mt-1 text-sm text-destructive">{{ photoErrorMessage() }}</p> }
                  </div>
                </div>
              }
              @if (mode !== 'projet') {
              <div>
                <h2 class="text-xl font-semibold text-primary">{{ mode === 'associe' ? 'Ce que vous proposez' : 'Informations principales' }}</h2>
                <p class="mt-1 text-sm text-muted-foreground">{{ mode === 'associe' ? 'Ce que les porteurs de projet voient en premier' : 'Ce sont les premières informations vues sur votre profil' }}</p>

                <div class="mt-5 grid gap-5 md:grid-cols-2">
                  @if (mode === 'profil') {
                  <div>
                    <label for="profile-name" class="mb-2 block text-sm font-semibold">Nom complet<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <input
                      id="profile-name"
                      aria-required="true"
                      type="text"
                      formControlName="displayName"
                      class="w-full rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent"
                      placeholder="Marie Dupont"
                    >
                  </div>

                  <div>
                    <label for="profile-location" class="mb-2 block text-sm font-semibold">Localisation<span class="text-destructive" aria-hidden="true"> *</span></label>
                    <input
                      id="profile-location"
                      aria-required="true"
                      type="text"
                      formControlName="location"
                      class="w-full rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent"
                      placeholder="Paris, France"
                    >
                  </div>
                  }

                  @if (!(mode === 'profil' && sellerOnly())) {
                  <div [ngClass]="showTeamFields() ? '' : 'md:col-span-2'">
                    <label for="profile-title" class="mb-2 block text-sm font-semibold">{{ mode === 'associe' ? 'Intitulé' : 'Titre du profil' }}@if (mode === 'associe') {&nbsp;<span class="font-normal text-muted-foreground">(obligatoire pour apparaître dans la recherche)</span>}</label>
                    <input
                      id="profile-title"
                      type="text"
                      formControlName="profileTitle"
                      class="w-full rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent"
                      [placeholder]="rolePlaceholder()"
                    >
                  </div>
                  }

                  @if (showTeamFields()) {
                  <div>
                    <label for="profile-availability" class="mb-2 block text-sm font-semibold">Disponibilité</label>
                    <input
                      id="profile-availability"
                      type="text"
                      formControlName="availabilityLabel"
                      class="w-full rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent"
                      placeholder="Disponible 2 jours par semaine"
                    >
                  </div>
                  }
                </div>
              </div>

              <div>
                <label for="profile-bio" class="mb-2 block text-sm font-semibold">{{ mode === 'associe' ? 'Présentation' : 'Bio' }}@if (mode === 'associe') {&nbsp;<span class="font-normal text-muted-foreground">(obligatoire pour apparaître dans la recherche)</span>}</label>
                <textarea
                  id="profile-bio"
                  formControlName="bio"
                  rows="6"
                  maxlength="700"
                  class="w-full resize-none rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent"
                  [placeholder]="showTeamFields() ? 'Présentez votre parcours, ce que vous construisez ou ce que vous pouvez apporter à un projet...' : 'Présentez votre parcours et ce qui vous amène sur GoFounders...'"
                ></textarea>
                <div class="mt-2 flex items-center justify-between text-sm text-muted-foreground">
                  <span>Un texte court, concret et humain fonctionne mieux qu'un CV complet</span>
                  <span>{{ profileForm.controls.bio.getRawValue().length }}/700</span>
                </div>
              </div>

              <!-- Compétences et recherche : pour les associés et les porteurs de projet. Un repreneur ou un cédant seul ne les
                   voit pas sur son profil général (les valeurs déjà enregistrées sont conservées). -->
              @if (showTeamFields()) {
              <div class="grid gap-5 md:grid-cols-2">
                <div>
                  <label for="profile-skills" class="mb-2 block text-sm font-semibold">Compétences@if (mode === 'associe') {&nbsp;<span class="font-normal text-muted-foreground">(obligatoire pour apparaître dans la recherche)</span>}</label>
                  <app-tag-input inputId="profile-skills" formControlName="skills" placeholder="Angular, vente B2B, finance…" />
                  <p class="mt-2 text-sm text-muted-foreground">Appuyez sur Entrée ou tapez une virgule pour ajouter</p>
                </div>

                <div>
                  <label for="profile-looking" class="mb-2 block text-sm font-semibold">Ce que vous recherchez</label>
                  <app-tag-input inputId="profile-looking" formControlName="lookingFor" placeholder="Co-fondateur technique, projet SaaS…" />
                  <p class="mt-2 text-sm text-muted-foreground">Ces tags aident à comprendre rapidement votre objectif</p>
                </div>
              </div>
              }
              }

              @if (mode === 'associe') {
                <!-- Projet souhaité : affiché sur la fiche d'associé, jamais sur la vitrine (2026-12-10c-fiche-associe.sql). -->
                <fieldset class="rounded-2xl border border-border p-5 sm:p-6">
                  <legend class="px-1 font-semibold text-primary">Le projet que vous souhaitez rejoindre</legend>
                  <p class="text-sm text-muted-foreground">Le rôle souhaité et la mobilité sont obligatoires ; le reste apparaît sur votre fiche dès qu'il est renseigné</p>

                  <label for="associate-wanted" class="mb-2 mt-4 block text-sm font-semibold">En quelques mots</label>
                  <textarea id="associate-wanted" rows="3" [maxLength]="associateWantedMax" [value]="associateDetails().wantedProject" (input)="setAssociateWanted($any($event.target).value)"
                            placeholder="Ex. un projet B2B avec un produit déjà lancé, pour construire la stratégie commerciale avec les fondateurs"
                            class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none focus:border-accent"></textarea>
                  <p class="mt-1 text-xs text-muted-foreground">{{ associateDetails().wantedProject.length }} / {{ associateWantedMax }} caractères</p>

                  <div class="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label for="associate-role" class="mb-2 block text-sm font-semibold">Rôle souhaité<span class="text-destructive" aria-hidden="true"> *</span></label>
                      <select id="associate-role" aria-required="true" [value]="associateDetails().role ?? ''" (change)="setAssociateRole($any($event.target).value)" class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none focus:border-accent">
                        <option value="">Choisir…</option>
                        @for (role of associateRoles; track role.value) {
                          <option [value]="role.value">{{ role.label }}</option>
                        }
                      </select>
                    </div>
                    <div>
                      <label for="associate-mobility" class="mb-2 block text-sm font-semibold">Mobilité<span class="text-destructive" aria-hidden="true"> *</span></label>
                      <select id="associate-mobility" aria-required="true" [value]="associateDetails().mobility ?? ''" (change)="setAssociateMobility($any($event.target).value)" class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none focus:border-accent">
                        <option value="">Choisir…</option>
                        @for (mobility of associateMobilities; track mobility.value) {
                          <option [value]="mobility.value">{{ mobility.label }}</option>
                        }
                      </select>
                    </div>
                  </div>

                  <div class="mt-4">
                    <p class="mb-2 text-sm font-semibold" id="associate-sectors-label">Secteurs recherchés <span class="font-normal text-muted-foreground">({{ associateSectorsMax }} au plus)</span></p>
                    <div class="flex flex-wrap gap-2" role="group" aria-labelledby="associate-sectors-label">
                      @for (sector of associateSectors; track sector.value) {
                        <label class="flex cursor-pointer items-center gap-2 rounded-full border bg-white px-4 py-2 text-sm"
                               [class]="associateDetails().sectors.includes(sector.value) ? 'border-accent text-primary' : 'border-border'">
                          <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="associateDetails().sectors.includes(sector.value)"
                                 [disabled]="!associateDetails().sectors.includes(sector.value) && associateDetails().sectors.length >= associateSectorsMax"
                                 (change)="toggleAssociateSector(sector.value)">
                          {{ sector.label }}
                        </label>
                      }
                    </div>
                  </div>
                </fieldset>

                <!-- Profil complété : pour écrire aux porteurs (même sans être visible). Visible : choix explicite (set_associate_offer).
                     Vitrine : option en plus, seulement si le profil est visible (2026-11-17-visibilite-contact.sql). -->
                <div class="rounded-2xl border border-border p-5 sm:p-6" aria-labelledby="associate-complete-title">
                  <h2 id="associate-complete-title" class="font-semibold text-primary">Profil complété {{ associateChecklistDone() ? '✓' : '' }}</h2>
                  <p class="mt-1 text-sm text-muted-foreground">Nécessaire pour écrire aux porteurs de projet et pour apparaître dans la recherche</p>
                  <ul class="mt-3 space-y-1 text-sm">
                    @for (item of associateChecklist(); track item.label) {
                      <li class="flex items-center gap-2" [class]="item.done ? 'text-emerald-700' : 'text-muted-foreground'">
                        <span aria-hidden="true">{{ item.done ? '✓' : '○' }}</span>{{ item.label }}<span class="sr-only">{{ item.done ? ' : fait' : ' : à compléter' }}</span>
                      </li>
                    }
                  </ul>
                </div>

                <!-- Apport : miroir de « projet ouvert à un apport », sans montant (2026-11-25-apport-associe.sql). -->
                <fieldset class="rounded-2xl border border-border p-5 sm:p-6">
                  <legend class="px-1 font-semibold text-primary">Êtes-vous prêt à entrer au capital avec un apport ?</legend>
                  <p class="text-sm text-muted-foreground">Facultatif et sans montant : il se discute avec le porteur. Visible des membres, jamais sur la vitrine publique</p>
                  <div class="mt-3 grid gap-2 sm:grid-cols-2">
                    @for (option of investmentOptions; track option.value) {
                      <label class="flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition-colors"
                             [class]="investment() === option.value ? 'border-accent bg-accent/5 text-primary' : 'border-border hover:border-accent/40'">
                        <input type="radio" name="investment" class="h-4 w-4 accent-accent" [checked]="investment() === option.value" (change)="investment.set(option.value)">
                        {{ option.label }}
                      </label>
                    }
                    <label class="flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition-colors"
                           [class]="investment() === null ? 'border-accent bg-accent/5 text-primary' : 'border-border hover:border-accent/40'">
                      <input type="radio" name="investment" class="h-4 w-4 accent-accent" [checked]="investment() === null" (change)="investment.set(null)">
                      Je préfère ne pas le préciser
                    </label>
                  </div>
                </fieldset>

                <div class="rounded-2xl border border-accent/20 bg-accent/[0.035] p-5 sm:p-6">
                  <label for="associate-offer" class="flex cursor-pointer items-start gap-3">
                    <input id="associate-offer" type="checkbox" class="mt-1 h-4 w-4 accent-accent" [checked]="associateOffer()" (change)="setAssociateOfferDraft($any($event.target).checked)" aria-describedby="associate-offer-help">
                    <span>
                      <span class="block font-semibold text-primary">Rendre mon profil visible</span>
                      <span id="associate-offer-help" class="mt-1 block text-sm leading-relaxed text-muted-foreground">
                        Les membres de GoFounders pourront voir votre profil dans la recherche et les recommandations, et vous écrire.
                        Sans cette case, vous pouvez quand même écrire aux porteurs de projet : seuls ceux à qui vous écrivez voient votre profil
                      </span>
                      <span class="mt-2 block text-sm font-semibold" [ngClass]="previewPhoto() ? 'text-emerald-700' : 'text-amber-700'">
                        {{ previewPhoto() ? 'Photo ajoutée' : 'Photo obligatoire pour apparaître dans la recherche : ajoutez-la en haut de la page' }}
                      </span>
                    </span>
                  </label>
                  <!-- Vitrine publique : un seul accord, intitulé, compétences, disponibilité et photo (obligatoire pour les associés). -->
                  <label for="associate-vitrine" class="mt-4 flex items-start gap-3 border-t border-accent/15 pt-4" [class]="associateOffer() && previewPhoto() ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'">
                    <input id="associate-vitrine" type="checkbox" class="mt-1 h-4 w-4 accent-accent" [checked]="associateOffer() && !!previewPhoto() && associateVitrine()" [disabled]="!associateOffer() || !previewPhoto()" (change)="setAssociateVitrine($any($event.target).checked)" aria-describedby="associate-vitrine-help">
                    <span>
                      <span class="block font-semibold text-primary">Apparaître sur la vitrine publique, avec ma photo</span>
                      <span id="associate-vitrine-help" class="mt-1 block text-sm leading-relaxed text-muted-foreground">
                        Les visiteurs de la page <a routerLink="/associes" class="relative z-10 font-semibold text-accent hover:underline">Trouver un associé</a>, même sans compte,
                        voient votre photo, votre intitulé, vos compétences et votre disponibilité, jamais votre nom ni votre ville. Votre photo permet de vous reconnaître.
                        Retirable à tout moment{{ !associateOffer() ? '. Disponible quand votre profil est visible' : !previewPhoto() ? '. Ajoutez d’abord une photo en haut de la page' : '' }}
                      </span>
                    </span>
                  </label>
                  @if (associateOffer() && previewPhoto() && associateVitrine()) {
                    <div class="mt-4 ml-7">
                      <p class="text-sm font-semibold text-primary">Aperçu de votre carte sur la vitrine</p>
                      <div class="mt-2 max-w-sm rounded-2xl bg-white p-5 shadow-md ring-1 ring-border" aria-label="Aperçu de la carte publique">
                        <app-showcase-talent [title]="vitrinePreview().title" [availability]="vitrinePreview().availability" [skills]="vitrinePreview().skills" [photo]="vitrinePreview().photo" />
                      </div>
                    </div>
                  }
                </div>
              }

              @if (mode === 'profil' && !isPro() && associatesEnabled && (tabFlags().projet || tabFlags().associe)) {
                <!-- Mêmes règles que les onglets : seulement les rubriques qui concernent le membre. -->
                <div class="grid gap-3" [ngClass]="tabFlags().projet && tabFlags().associe ? 'sm:grid-cols-2' : ''">
                  @if (tabFlags().projet) {
                    <a routerLink="/mon-projet" class="group rounded-2xl border border-border p-4 transition-colors hover:border-accent">
                      <span class="block font-semibold text-primary group-hover:text-accent">Mon projet&nbsp;<span aria-hidden="true">→</span></span>
                      <span class="mt-1 block text-sm text-muted-foreground">Présenter votre projet et trouver des associés</span>
                    </a>
                  }
                  @if (tabFlags().associe) {
                    <a routerLink="/profil/associe" class="group rounded-2xl border border-border p-4 transition-colors hover:border-accent">
                      <span class="block font-semibold text-primary group-hover:text-accent">Mon profil d'associé&nbsp;<span aria-hidden="true">→</span></span>
                      <span class="mt-1 block text-sm text-muted-foreground">Proposer vos compétences aux porteurs de projet</span>
                    </a>
                  }
                </div>
              }

              @if (mode === 'profil' && isPro()) {
                <div class="rounded-2xl border border-accent/20 bg-accent/[0.035] p-5 sm:p-6">
                  <h2 class="text-xl font-semibold text-primary">Votre fiche professionnelle</h2>
                  <p class="mt-1 text-sm text-muted-foreground">
                    Votre métier, votre intitulé, votre localisation, votre présentation et votre site apparaissent dans l'annuaire
                    quand votre fiche est active
                  </p>
                  <label for="pro-category" class="mb-2 mt-4 block text-sm font-semibold">Métier</label>
                  <select id="pro-category" [value]="proCategory()" (change)="proCategory.set($any($event.target).value)" class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none focus:border-accent sm:max-w-sm">
                    <option value="">Non renseigné</option>
                    @for (category of proCategories; track category.value) {
                      <option [value]="category.value">{{ category.label }}</option>
                    }
                  </select>

                  <label for="pro-tagline" class="mb-2 mt-5 block text-sm font-semibold">Accroche <span class="font-normal text-muted-foreground">(facultative)</span></label>
                  <input id="pro-tagline" type="text" [maxLength]="proTaglineMax" [value]="proDetails().tagline" (input)="setProTagline($any($event.target).value)" placeholder="Ex. Conseil en cession et reprise de TPE et PME" class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none focus:border-accent">
                  <p class="mt-1 text-xs text-muted-foreground">{{ proDetails().tagline.length }} / {{ proTaglineMax }} caractères</p>

                  <fieldset class="mt-5">
                    <legend class="mb-2 text-sm font-semibold">Domaines d'intervention<span class="text-destructive" aria-hidden="true"> *</span>&nbsp;<span class="font-normal text-muted-foreground">(au moins un)</span></legend>
                    <div class="grid gap-2 sm:grid-cols-2">
                      @for (service of proServices; track service.value) {
                        <label class="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-white px-4 py-3 text-sm" [class.border-accent]="proDetails().services.includes(service.value)">
                          <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="proDetails().services.includes(service.value)" (change)="toggleProService(service.value)">
                          {{ service.label }}
                        </label>
                      }
                    </div>
                  </fieldset>

                  <fieldset class="mt-5">
                    <legend class="mb-2 text-sm font-semibold">Pour quels projets ?</legend>
                    <div class="flex flex-wrap gap-2">
                      @for (client of proClientTypes; track client.value) {
                        <label class="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-sm" [class.border-accent]="proDetails().clientTypes.includes(client.value)">
                          <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="proDetails().clientTypes.includes(client.value)" (change)="toggleProClientType(client.value)">
                          {{ client.label }}
                        </label>
                      }
                    </div>
                  </fieldset>

                  <fieldset class="mt-5">
                    <legend class="mb-2 text-sm font-semibold">Zone d'intervention</legend>
                    <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                      <label class="flex cursor-pointer items-center gap-2 text-sm">
                        <input type="radio" name="pro-coverage" class="h-4 w-4 accent-accent" [checked]="!proDetails().coverage" (change)="setProCoverage(null)">
                        Non précisée
                      </label>
                      @for (coverage of proCoverages; track coverage.value) {
                        <label class="flex cursor-pointer items-center gap-2 text-sm">
                          <input type="radio" name="pro-coverage" class="h-4 w-4 accent-accent" [checked]="proDetails().coverage === coverage.value" (change)="setProCoverage(coverage.value)">
                          {{ coverage.label }}
                        </label>
                      }
                    </div>
                  </fieldset>

                  <fieldset class="mt-5">
                    <legend class="mb-2 text-sm font-semibold">Comment intervenez-vous ?<span class="text-destructive" aria-hidden="true"> *</span>&nbsp;<span class="font-normal text-muted-foreground">(l'un, l'autre ou les deux)</span></legend>
                    <div class="flex flex-wrap gap-2">
                      <label class="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-sm" [class.border-accent]="proDetails().onSite">
                        <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="proDetails().onSite" (change)="toggleProOnSite()">
                        Sur place
                      </label>
                      <label class="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-sm" [class.border-accent]="proDetails().remote">
                        <input type="checkbox" class="h-4 w-4 accent-accent" [checked]="proDetails().remote" (change)="toggleProRemote()">
                        À distance
                      </label>
                    </div>
                  </fieldset>

                  <a routerLink="/tarifs" fragment="pros" class="mt-5 block text-sm font-semibold text-accent hover:underline">Gérer ma fiche annuaire</a>
                </div>
              }

              @if (mode === 'profil' && sellerOnly()) {
                <!-- Cédant : la société se décrit dans l'annonce (elle fait foi), pas dans le profil. -->
                <div class="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 class="text-lg font-semibold text-primary">Votre entreprise à céder</h2>
                    <p class="mt-1 text-sm text-muted-foreground">Ses informations se gèrent dans votre annonce, relue avant publication. Vos coordonnées pour les repreneurs restent dans le dossier</p>
                  </div>
                  <a routerLink="/ma/mes-annonces" class="flex-shrink-0 rounded-lg bg-accent px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-accent/90">Voir mes annonces</a>
                </div>
              }

              @if (mode === 'profil' && showRepriseBlock()) {
                <div class="rounded-2xl border border-[#D97706]/30 bg-[#D97706]/[0.04] p-5 sm:p-6" [formGroup]="maForm">
                  <div class="text-sm font-semibold text-amber-700">Marketplace M&A</div>
                  <h2 class="mt-1 text-xl font-semibold text-primary">Ma recherche de reprise</h2>
                  <p class="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">Ce que vous souhaitez reprendre, présenté au cédant quand vous débloquez son dossier. Votre propre entreprise à céder se décrit dans une annonce</p>

                  @if (maToConfirm()) {
                    <!-- Compte qui avait les deux objectifs : rien n'est déduit, la personne choisit. -->
                    <fieldset class="mt-4 rounded-xl border border-amber-300 bg-white p-4">
                      <legend class="px-1 text-sm font-semibold text-primary">Ces informations concernent-elles votre recherche de reprise ou votre entreprise à céder ?</legend>
                      <label class="mt-2 flex cursor-pointer items-center gap-3 text-sm"><input type="radio" name="ma-purpose" class="h-4 w-4 accent-accent" [checked]="maChoice() === 'reprise'" (change)="maChoice.set('reprise')"> Ma recherche de reprise</label>
                      <label class="mt-2 flex cursor-pointer items-center gap-3 text-sm"><input type="radio" name="ma-purpose" class="h-4 w-4 accent-accent" [checked]="maChoice() === 'cession'" (change)="maChoice.set('cession')"> Mon entreprise à céder (elles seront placées dans un brouillon d'annonce)</label>
                    </fieldset>
                  }

                  @if (!maToConfirm() || maChoice() === 'reprise') {
                  <div class="mt-6 grid gap-5 md:grid-cols-2">
                    <div>
                      <label for="ma-sector" class="mb-2 block text-sm font-semibold">Type d'entreprise recherchée</label>
                      <input
                        id="ma-sector"
                        type="text"
                        formControlName="sector"
                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                        placeholder="SaaS, commerce, services B2B..."
                      >
                    </div>

                    <div>
                      <label for="ma-budget" class="mb-2 block text-sm font-semibold">Budget indicatif</label>
                      <input
                        id="ma-budget"
                        type="text"
                        formControlName="budget"
                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                        placeholder="Ex. 150 k€ - 500 k€"
                      >
                    </div>

                    <div class="md:col-span-2">
                      <label for="ma-region" class="mb-2 block text-sm font-semibold">Zone ou région visée</label>
                      <input
                        id="ma-region"
                        type="text"
                        formControlName="region"
                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                        placeholder="Toute la France, Île-de-France, Auvergne-Rhône-Alpes..."
                      >
                    </div>
                  </div>
                  }
                  @if (buyerOnly()) {
                    <ul class="mt-4 grid gap-1.5 text-sm sm:grid-cols-2" aria-label="Ce qui aide le cédant">
                      @for (item of searchProgress().items; track item.label) {
                        <li class="flex items-center gap-2" [class]="item.done ? 'text-emerald-700' : 'text-muted-foreground'"><span aria-hidden="true">{{ item.done ? '✓' : '○' }}</span>{{ item.label }}</li>
                      }
                    </ul>
                  }
                </div>
              }

              @if (mode === 'projet') {
                <div class="rounded-2xl border border-accent/20 bg-accent/[0.035] p-5 sm:p-6" [formGroup]="projectForm">
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div class="text-sm font-semibold text-accent">{{ isProjectPublished() ? 'Publié : visible des membres' : 'Brouillon : non visible dans la recherche' }}</div>
                      <h2 class="mt-1 text-xl font-semibold text-primary">Présentation du projet</h2>
                      <p class="mt-1 hidden max-w-2xl text-sm leading-relaxed text-muted-foreground sm:block">
                        Un titre, une présentation d'au moins 50 caractères et un rôle avec une compétence suffisent pour écrire aux associés,
                        même en brouillon. Publié, votre projet apparaît dans la recherche et les recommandations
                      </p>
                      <p class="mt-3 flex max-w-2xl items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm leading-relaxed text-foreground/80">
                        <svg class="mt-0.5 flex-shrink-0 text-emerald-600" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                        </svg>
                        <span>
                          <strong>Votre idée reste protégée</strong> En brouillon, seuls les associés à qui vous écrivez lisent sa présentation.
                          Les détails sensibles vont dans la partie confidentielle : vous choisissez qui y accède, et pouvez exiger un engagement de confidentialité (NDA)
                        </span>
                      </p>
                    </div>

                    <span class="hidden flex-shrink-0 items-center rounded-full px-3 py-1 text-sm font-semibold sm:inline-flex"
                          [class]="isProjectPublished() ? 'bg-emerald-50 text-emerald-800' : 'bg-secondary text-muted-foreground'">
                      {{ isProjectPublished() ? 'Publié' : 'Brouillon' }}
                    </span>
                  </div>

                  @if (isProjectLoading()) {
                    <div class="mt-5 rounded-xl border border-border bg-white px-4 py-3 text-sm text-muted-foreground">
                      Chargement de votre annonce...
                    </div>
                  } @else {
                    <div class="mt-6 grid gap-5 md:grid-cols-2">
                      <div class="md:col-span-2">
                        <h3 class="text-base font-semibold text-primary">Le projet en quelques mots</h3>
                      </div>
                      <div>
                        <label for="project-name" class="mb-2 block text-sm font-semibold">Nom du projet<span class="text-destructive" aria-hidden="true"> *</span> <span class="font-normal text-muted-foreground">(un nom provisoire suffit)</span></label>
                        <input id="project-name" aria-required="true" type="text" formControlName="name" maxlength="120"
                               class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                               placeholder="Nom de votre projet">
                      </div>

                      <div>
                        <label for="project-sector" class="mb-2 block text-sm font-semibold">Secteur<span class="text-destructive" aria-hidden="true"> *</span></label>
                        <input id="project-sector" aria-required="true" type="text" formControlName="sector"
                               class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                               placeholder="Santé, commerce, logiciel…">
                      </div>

                      <div class="md:col-span-2 flex items-center gap-4">
                        <app-sector-icon class="!h-16 !w-16 ring-1 ring-border" [sector]="projectForm.controls.sector.value" [logo]="projectLogo()" />
                        <div class="min-w-0">
                          <p class="text-sm font-semibold">Logo <span class="font-normal text-muted-foreground">(facultatif)</span></p>
                          <p class="mt-0.5 text-xs text-muted-foreground">Sans logo, le pictogramme du secteur s’affiche. PNG, JPEG ou WebP, 2 Mo au plus</p>
                          <div class="mt-2 flex flex-wrap items-center gap-3">
                            <input id="project-logo-input" type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" (change)="onLogoSelected($event)">
                            <label for="project-logo-input" class="cursor-pointer rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-accent">
                              {{ projectLogo() ? 'Changer le logo' : 'Ajouter un logo' }}
                            </label>
                            @if (projectLogo()) {
                              <button type="button" (click)="removeLogo()" class="text-xs font-semibold text-muted-foreground underline-offset-2 hover:text-destructive hover:underline">Retirer</button>
                            }
                          </div>
                          @if (logoError()) {
                            <p class="mt-1 text-xs text-destructive" role="alert">{{ logoError() }}</p>
                          }
                        </div>
                      </div>

                      <div class="md:col-span-2">
                        <label for="project-tagline" class="mb-2 block text-sm font-semibold">
                          Accroche <span class="font-normal text-muted-foreground">(une phrase, affichée sur les cartes)</span>
                        </label>
                        <input id="project-tagline" type="text" formControlName="tagline" [attr.maxlength]="taglineMax"
                               class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                               placeholder="Les exercices de rééducation suivis entre deux séances">
                        <div class="mt-2 text-right text-sm text-muted-foreground">{{ projectForm.controls.tagline.getRawValue().length }}/{{ taglineMax }}</div>
                      </div>

                      <div class="md:col-span-2">
                        <label for="project-description" class="mb-2 block text-sm font-semibold">
                          Présentation du projet<span class="text-destructive" aria-hidden="true"> *</span>
                          <span class="font-normal text-muted-foreground">(au moins 50 caractères pour publier ou écrire à un associé)</span>
                        </label>
                        <textarea id="project-description" formControlName="description" rows="5" maxlength="900"
                                  class="w-full resize-none rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                                  placeholder="Le problème, pour qui, et votre solution."></textarea>
                        <div class="mt-2 text-right text-sm text-muted-foreground">{{ projectForm.controls.description.getRawValue().length }}/900</div>
                      </div>

                      <div class="md:col-span-2 border-t border-border pt-5">
                        <h3 class="text-base font-semibold text-primary">Où en êtes-vous</h3>
                      </div>
                      <div>
                        <label for="project-stage" class="mb-2 block text-sm font-semibold">Stade du projet<span class="text-destructive" aria-hidden="true"> *</span></label>
                        <select id="project-stage" formControlName="stage"
                                class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                          @for (stage of projectStages; track stage.value) {
                            <option [value]="stage.value">{{ stage.label }}</option>
                          }
                        </select>
                      </div>
                      <div class="hidden md:block"></div>

                      <div>
                        <label for="project-built" class="mb-2 block text-sm font-semibold">Ce qui existe déjà</label>
                        <textarea id="project-built" formControlName="alreadyBuilt" rows="3" [attr.maxlength]="textMax"
                                  class="w-full resize-none rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                                  placeholder="Prototype testé avec dix clients, étude de marché…"></textarea>
                      </div>
                      <div>
                        <label for="project-to-build" class="mb-2 block text-sm font-semibold">Ce qui reste à construire</label>
                        <textarea id="project-to-build" formControlName="toBuild" rows="3" [attr.maxlength]="textMax"
                                  class="w-full resize-none rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                                  placeholder="Version publique, premiers clients payants…"></textarea>
                      </div>

                      <fieldset class="md:col-span-2">
                        <legend class="mb-2 block text-sm font-semibold">
                          Premiers résultats <span class="font-normal text-muted-foreground">(facultatif, laissez vide ce que vous n'avez pas)</span>
                        </legend>
                        <div class="grid gap-3 sm:grid-cols-3">
                          <label class="block text-sm text-muted-foreground">Utilisateurs
                            <input type="number" min="0" inputmode="numeric" formControlName="tractionUsers"
                                   class="mt-1 w-full rounded-xl border border-border bg-white px-4 py-3 text-foreground outline-none transition-colors focus:border-accent">
                          </label>
                          <label class="block text-sm text-muted-foreground">Clients payants
                            <input type="number" min="0" inputmode="numeric" formControlName="tractionCustomers"
                                   class="mt-1 w-full rounded-xl border border-border bg-white px-4 py-3 text-foreground outline-none transition-colors focus:border-accent">
                          </label>
                          <label class="block text-sm text-muted-foreground">Revenus mensuels (€)
                            <input type="number" min="0" inputmode="numeric" formControlName="tractionRevenue"
                                   class="mt-1 w-full rounded-xl border border-border bg-white px-4 py-3 text-foreground outline-none transition-colors focus:border-accent">
                          </label>
                        </div>
                      </fieldset>

                      <div class="md:col-span-2 border-t border-border pt-5">
                        <h3 class="text-base font-semibold text-primary">Les associés recherchés<span class="text-destructive" aria-hidden="true"> *</span></h3>
                        <p class="mt-1 text-sm text-muted-foreground">
                          Un à {{ rolesMax }} rôles. Pour publier, chaque rôle indique une compétence, le temps attendu, la rémunération et la place au capital
                          (« À discuter » accepté)
                        </p>
                      </div>

                      <div class="md:col-span-2 space-y-4" formArrayName="roles">
                        @for (group of projectForm.controls.roles.controls; track group; let i = $index) {
                          <div class="rounded-2xl border border-border bg-white p-4 sm:p-5" [formGroupName]="i">
                            <div class="flex items-center justify-between gap-3">
                              <div class="text-sm font-semibold text-primary">Rôle {{ i + 1 }}</div>
                              @if (projectForm.controls.roles.length > 1) {
                                <button type="button" (click)="removeRole(i)" class="text-sm font-semibold text-muted-foreground hover:text-destructive"
                                        [attr.aria-label]="'Retirer le rôle ' + (i + 1)">Retirer</button>
                              }
                            </div>
                            <div class="mt-3 grid gap-4 md:grid-cols-2">
                              <div>
                                <label [for]="'role-' + i" class="mb-2 block text-sm font-semibold">Rôle<span class="text-destructive" aria-hidden="true"> *</span></label>
                                <select [id]="'role-' + i" formControlName="role" aria-required="true"
                                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                                  <option value="">Choisir</option>
                                  @for (option of projectRoles; track option) {
                                    <option [value]="option">{{ option }}</option>
                                  }
                                </select>
                              </div>
                              <div>
                                <label [for]="'role-skills-' + i" class="mb-2 block text-sm font-semibold">
                                  Compétences<span class="text-destructive" aria-hidden="true"> *</span>
                                  <span class="font-normal text-muted-foreground">({{ roleSkillsMax }} au plus)</span>
                                </label>
                                <app-tag-input [inputId]="'role-skills-' + i" formControlName="skills" [max]="roleSkillsMax" placeholder="React, vente B2B…" />
                              </div>
                              <div class="md:col-span-2">
                                <label [for]="'role-resp-' + i" class="mb-2 block text-sm font-semibold">Ce qu'il ou elle prendra en charge</label>
                                <textarea [id]="'role-resp-' + i" formControlName="responsibilities" rows="2" [attr.maxlength]="textMax"
                                          class="w-full resize-none rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                                          placeholder="Construire la plateforme, recruter les premiers développeurs…"></textarea>
                              </div>
                              <div>
                                <label [for]="'role-commit-' + i" class="mb-2 block text-sm font-semibold">Temps attendu<span class="text-destructive" aria-hidden="true"> *</span></label>
                                <select [id]="'role-commit-' + i" formControlName="commitment"
                                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                                  <option value="">Choisir</option>
                                  @for (option of projectCommitments; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                                </select>
                              </div>
                              <div>
                                <label [for]="'role-start-' + i" class="mb-2 block text-sm font-semibold">Démarrage</label>
                                <select [id]="'role-start-' + i" formControlName="start"
                                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                                  <option value="">Choisir</option>
                                  @for (option of projectStarts; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                                </select>
                              </div>
                              <div>
                                <label [for]="'role-rem-' + i" class="mb-2 block text-sm font-semibold">Rémunération<span class="text-destructive" aria-hidden="true"> *</span></label>
                                <select [id]="'role-rem-' + i" formControlName="remuneration"
                                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                                  <option value="">Choisir</option>
                                  @for (option of projectRemunerations; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                                </select>
                              </div>
                              <div>
                                <label [for]="'role-equity-' + i" class="mb-2 block text-sm font-semibold">Place au capital<span class="text-destructive" aria-hidden="true"> *</span></label>
                                <select [id]="'role-equity-' + i" formControlName="equity"
                                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                                  <option value="">Choisir</option>
                                  @for (option of projectEquities; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                                </select>
                              </div>
                              <div class="md:col-span-2">
                                <label [for]="'role-contrib-' + i" class="mb-2 block text-sm font-semibold">Apport financier de l'associé</label>
                                <select [id]="'role-contrib-' + i" formControlName="contribution" [attr.aria-describedby]="'role-contrib-help-' + i"
                                        class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent md:max-w-sm">
                                  <option value="">Choisir</option>
                                  @for (option of projectContributions; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                                </select>
                                <p [id]="'role-contrib-help-' + i" class="mt-2 text-sm leading-relaxed text-muted-foreground">
                                  Sans montant : les conditions se discutent en privé, avec l'aide d'un professionnel. GoFounders ne propose pas d'investissement
                                </p>
                              </div>
                            </div>
                          </div>
                        }
                        @if (projectForm.controls.roles.length < rolesMax) {
                          <button type="button" (click)="addRole()"
                                  class="w-full rounded-xl border border-dashed border-accent/40 bg-white px-4 py-3 text-sm font-semibold text-accent hover:bg-accent/5">
                            + Ajouter un autre rôle
                          </button>
                        }
                      </div>

                      <div class="md:col-span-2 border-t border-border pt-5">
                        <h3 class="text-base font-semibold text-primary">Où travailler</h3>
                      </div>
                      <div>
                        <label for="project-location" class="mb-2 block text-sm font-semibold">Ville</label>
                        <input id="project-location" type="text" formControlName="location"
                               class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                               placeholder="Lyon">
                      </div>
                      <div>
                        <label for="project-work-mode" class="mb-2 block text-sm font-semibold">Mode de travail</label>
                        <select id="project-work-mode" formControlName="workMode"
                                class="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent">
                          <option value="">Choisir</option>
                          @for (option of projectWorkModes; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                        </select>
                      </div>

                      <div class="md:col-span-2 border-t border-border pt-5">
                        <h3 class="text-base font-semibold text-primary">L'équipe <span class="text-sm font-normal text-muted-foreground">(facultatif)</span></h3>
                        <p class="mt-1 text-sm text-muted-foreground">Seul pour l'instant ? C'est fréquent au stade de l'idée : votre nom, votre photo et votre intitulé viennent de votre profil</p>
                      </div>
                      <div class="md:col-span-2">
                        <label for="project-team" class="mb-2 block text-sm font-semibold">Qui porte le projet aujourd'hui</label>
                        <textarea id="project-team" formControlName="team" rows="3" [attr.maxlength]="textMax"
                                  class="w-full resize-none rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                                  placeholder="Votre parcours, et celui des autres membres s'il y en a."></textarea>
                      </div>
                      <div>
                        <label for="project-team-skills" class="mb-2 block text-sm font-semibold">
                          Compétences déjà dans l'équipe <span class="font-normal text-muted-foreground">({{ teamSkillsMax }} au plus)</span>
                        </label>
                        <app-tag-input inputId="project-team-skills" formControlName="teamSkills" [max]="teamSkillsMax" placeholder="Produit, vente…" />
                      </div>
                      <div>
                        <label for="project-motivation" class="mb-2 block text-sm font-semibold">Pourquoi ce projet</label>
                        <textarea id="project-motivation" formControlName="motivation" rows="3" [attr.maxlength]="textMax"
                                  class="w-full resize-none rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                                  placeholder="Ce qui vous a donné envie de vous lancer."></textarea>
                      </div>

                      <div class="md:col-span-2">
                        <label for="project-vitrine" class="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-white px-4 py-3">
                          <input id="project-vitrine" type="checkbox" formControlName="publicListing" class="mt-1 h-4 w-4 accent-accent" aria-describedby="project-vitrine-help">
                          <span>
                            <span class="block font-semibold text-primary">Autoriser un aperçu anonyme sur la vitrine publique</span>
                            <span id="project-vitrine-help" class="mt-1 block text-sm leading-relaxed text-muted-foreground">
                              Les visiteurs voient le secteur, le stade, les profils recherchés et le logo s’il y en a un, jamais votre nom, celui du projet ni sa présentation{{ isProjectPublished() ? '' : '. S’applique une fois le projet publié' }}
                            </span>
                          </span>
                        </label>
                      </div>

                      <div class="md:col-span-2 rounded-2xl border border-primary/15 bg-white p-4 sm:p-5">
                        <button type="button" (click)="confidentialOpen.set(!confidentialOpen())" [attr.aria-expanded]="confidentialOpen()" class="flex w-full items-center gap-2 text-left sm:pointer-events-none">
                          <svg class="text-primary" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <rect x="3" y="11" width="18" height="11" rx="2"/>
                            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                          </svg>
                          <h3 class="flex-1 text-base font-semibold text-primary">Partie confidentielle</h3>
                          <svg class="transition-transform sm:hidden" [class.rotate-180]="confidentialOpen()" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                        </button>
                        <!-- Téléphones : repliée par défaut. -->
                        <div [ngClass]="confidentialOpen() ? '' : 'max-sm:hidden'">
                        <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
                          Invisible dans la recherche. Un associé doit vous demander l'accès, et vous acceptez ou refusez chaque demande
                        </p>

                        <div class="mt-4 rounded-xl bg-secondary/70 px-4 py-3 text-sm leading-relaxed text-foreground/80">
                          <div class="mb-1 font-semibold text-foreground">Ce qu'il vaut mieux réserver à cette partie (ou au premier rendez-vous)</div>
                          <ul class="list-disc space-y-0.5 pl-4">
                            <li>le fonctionnement détaillé du produit, l'algorithme, le code ;</li>
                            <li>les noms de clients, partenaires et pilotes, et les prix négociés ;</li>
                            <li>les chiffres financiers et la stratégie de lancement</li>
                          </ul>
                          <div class="mt-1">Dans la partie publique, décrivez le problème, le stade du projet et les profils recherchés.</div>
                        </div>

                        <label for="project-confidential" class="mb-2 mt-4 block text-sm font-semibold">
                          Détails confidentiels <span class="font-normal text-muted-foreground">(facultatif)</span>
                        </label>
                        <textarea
                          id="project-confidential"
                          formControlName="confidentialDetails"
                          rows="5"
                          maxlength="3000"
                          class="w-full resize-y rounded-xl border border-border bg-white px-4 py-3 outline-none transition-colors focus:border-accent"
                          placeholder="Ce que seuls les associés que vous acceptez pourront lire."
                        ></textarea>
                        <div class="mt-2 text-right text-sm text-muted-foreground">{{ projectForm.controls.confidentialDetails.getRawValue().length }}/3000</div>

                        <label for="project-nda-required" class="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-primary/20 bg-primary/[0.03] px-4 py-3">
                          <input
                            id="project-nda-required"
                            type="checkbox"
                            formControlName="ndaRequired"
                            aria-describedby="project-nda-required-help"
                            class="mt-0.5 h-4 w-4 flex-shrink-0 accent-accent"
                          >
                          <span>
                            <span class="flex flex-wrap items-center gap-2 text-sm font-semibold">
                              Exiger un engagement de confidentialité (NDA)
                              <span class="rounded-full bg-primary px-2 py-0.5 text-sm font-semibold text-white">Recommandé</span>
                            </span>
                            <span id="project-nda-required-help" class="mt-1 block text-sm leading-relaxed text-muted-foreground">
                              Avant de vous envoyer sa demande, l'associé doit accepter un engagement de confidentialité type. GoFounders conserve la preuve
                              (nom, date, version du texte) et vous pouvez la télécharger. GoFounders n'assure pas de conseil juridique : pour un accord sur mesure,
                              faites appel à nos experts juridiques partenaires.
                            </span>
                          </span>
                        </label>

                        @if (projectForm.controls.ndaRequired.value) {
                          <div class="mt-3">
                            <app-nda-options context="projet" [options]="projectForm.controls.ndaOptions.value" (optionsChange)="setNdaOptions($event)" />
                          </div>
                        }
                        </div>
                      </div>
                    </div>
                  }
                </div>

                @if (projectId()) {
                  <div id="demandes-acces" class="rounded-2xl bg-white shadow-lg ring-1 ring-border p-5 sm:p-6">
                    <h2 class="text-xl font-semibold text-primary">Demandes d'accès à la partie confidentielle</h2>
                    <p class="mt-1 text-sm text-muted-foreground">Acceptez les associés avec qui vous voulez aller plus loin. Vous pouvez retirer un accès à tout moment</p>

                    @if (accessRequests().length === 0) {
                      <p class="mt-4 rounded-xl bg-secondary/60 px-4 py-3 text-sm text-muted-foreground">Aucune demande pour l'instant</p>
                    } @else {
                      <ul class="mt-4 divide-y divide-border">
                        @for (request of accessRequests(); track request.id) {
                          <li class="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <div class="min-w-0">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="font-semibold">{{ request.requesterName }}</span>
                                <span class="rounded-full px-2.5 py-0.5 text-sm font-semibold" [ngClass]="accessStatusClass(request.status)">{{ accessStatusLabel(request.status) }}</span>
                              </div>
                              <div class="mt-1 text-sm text-muted-foreground">
                                Demande du {{ formatDate(request.createdAt) }}
                                @if (request.ndaAcceptedAt) {
                                  · NDA accepté le {{ formatDate(request.ndaAcceptedAt) }} (version {{ request.ndaVersion }})
                                } @else {
                                  · Sans NDA
                                }
                              </div>
                            </div>
                            <div class="flex flex-wrap gap-2">
                              @if (request.ndaAcceptedAt) {
                                <button type="button" (click)="downloadNdaProof(request)" class="rounded-lg border border-border px-3 py-2 text-sm font-semibold transition-colors hover:border-accent">
                                  Télécharger la preuve
                                </button>
                              }
                              @if (request.status !== 'approved') {
                                <button type="button" (click)="decideAccess(request, true)" class="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary/90">
                                  Accepter
                                </button>
                              }
                              @if (request.status === 'pending') {
                                <button type="button" (click)="decideAccess(request, false)" class="rounded-lg border border-border px-3 py-2 text-sm font-semibold transition-colors hover:border-destructive hover:text-destructive">
                                  Refuser
                                </button>
                              }
                              @if (request.status === 'approved') {
                                <button type="button" (click)="decideAccess(request, false)" class="rounded-lg border border-border px-3 py-2 text-sm font-semibold transition-colors hover:border-destructive hover:text-destructive">
                                  Retirer l'accès
                                </button>
                              }
                            </div>
                          </li>
                        }
                      </ul>
                    }
                  </div>
                }
              }

              @if (mode === 'associe') {
              <div>
                <label for="profile-github" class="mb-2 block text-sm font-semibold">GitHub <span class="font-normal text-muted-foreground">(facultatif)</span></label>
                <input id="profile-github" type="text" formControlName="githubUrl" class="w-full rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent md:w-1/2" placeholder="github.com/votreprofil">
              </div>
              }

              @if (mode === 'profil') {
              <div>
                <h2 class="text-xl font-semibold text-primary">Liens professionnels</h2>
                <p class="mt-1 text-sm text-muted-foreground">Facultatifs : seulement ceux qui inspirent confiance</p>

                <div class="mt-5 grid gap-5 md:grid-cols-2">
                                    <div>
                    <label for="profile-linkedin" class="mb-2 block text-sm font-semibold">LinkedIn</label>
                    <input
                      id="profile-linkedin"
                      type="text"
                      formControlName="linkedinUrl"
                      class="w-full rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent"
                      placeholder="linkedin.com/in/vous"
                    >
                  </div>

                  <div>
                    <label for="profile-website" class="mb-2 block text-sm font-semibold">Site / portfolio</label>
                    <input
                      id="profile-website"
                      type="text"
                      formControlName="websiteUrl"
                      class="w-full rounded-xl border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent"
                      placeholder="votresite.fr"
                    >
                  </div>
                </div>
              </div>
              }

              @if (errorMessage()) {
                <div class="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive" role="alert">
                  {{ errorMessage() }}
                </div>
              }

              @if (successMessage()) {
                <div class="flex flex-col gap-3 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700 sm:flex-row sm:items-center sm:justify-between">
                  <span>{{ successMessage() }}</span>
                  @if (returnReady()) {
                    <button type="button" (click)="goWrite()" class="flex-shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent/90">Écrire {{ returnName ? 'à ' + returnName : 'maintenant' }}</button>
                  }
                </div>
              }

              <!-- Téléphones : les deux boutons d'enregistrement côte à côte. -->
              <div class="grid grid-cols-2 gap-3 border-t border-border pt-6 sm:flex sm:items-center sm:justify-between">
                <a
                  [routerLink]="profileLink()"
                  class="inline-flex items-center justify-center rounded-xl border border-border px-5 py-3 text-sm font-semibold transition-colors hover:border-accent hover:text-accent"
                  [ngClass]="mode === 'projet' ? 'max-sm:order-3 max-sm:col-span-2' : 'max-sm:order-2'"
                >
                  Voir mon profil
                </a>

                @if (mode === 'projet') {
                  <div class="contents sm:flex sm:flex-row sm:gap-3">
                    <button type="button" (click)="saveProjectAs(false)" [disabled]="isSaving()"
                            class="inline-flex items-center justify-center rounded-xl border border-primary px-6 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-white disabled:opacity-60">
                      {{ isProjectPublished() ? 'Repasser en brouillon' : 'Enregistrer le brouillon' }}
                    </button>
                    <button type="button" (click)="saveProjectAs(true)" [disabled]="isSaving()"
                            class="inline-flex items-center justify-center rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent/90 disabled:opacity-60">
                      {{ isSaving() ? 'Enregistrement...' : isProjectPublished() ? 'Enregistrer et garder publié' : 'Publier mon projet' }}
                    </button>
                  </div>
                } @else {
                <button
                  type="button"
                  (click)="saveProfile()"
                  [disabled]="isSaving()"
                  [ngClass]="isSaving() ? 'cursor-wait opacity-70' : ''"
                  class="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary/90 max-sm:order-1"
                >
                  @if (isSaving()) {
                    Enregistrement...
                  } @else {
                    {{ heading().save }}
                  }
                </button>
                }
              </div>
            </div>
          </section>

          @if (mode === 'profil') {
            <app-profile-verification-card class="block xl:col-start-2" />
          }
        </div>
      </div>
    </div>
  `
})
export class ModifierComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly projects = inject(ProjectService);
  private readonly maService = inject(MaService);
  private readonly projectAccess = inject(ProjectAccessService);
  readonly accessRequests = signal<ProjectAccessRequest[]>([]);
  private readonly zone = inject(NgZone);

  readonly currentUser = this.auth.currentUser;
  readonly initials = this.auth.initials;
  // Logo du projet : URL enregistrée, ou data URL en attente d'envoi.
  readonly projectLogo = signal('');
  readonly logoError = signal('');
  readonly previewPhoto = signal(this.currentUser()?.photoURL ?? '');
  readonly photoMessage = signal('');
  readonly photoErrorMessage = signal('');
  readonly isSaving = signal(false);
  readonly isProjectLoading = signal(false);
  readonly projectId = signal<string | null>(null);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  // Trois pages, un même formulaire : le profil général (/profil/modifier), « Mon projet » (/mon-projet) et
  // « Mon profil d'associé » (/profil/associe). Chaque bouton mène à sa vraie destination.
  readonly associatesEnabled = isEnabled('associates');
  readonly profileTabs = [
    { path: '/profil/modifier', mode: 'profil', label: 'Profil général', short: 'Général' },
    { path: '/profil/associe', mode: 'associe', label: 'Profil d’associé', short: 'Associé' },
    { path: '/mon-projet', mode: 'projet', label: 'Mon projet', short: 'Projet' },
  ] as const;

  // Onglets selon les objectifs et les contenus déjà créés (profileTabsFor). Un projet existant, même en brouillon,
  // garde l'onglet « Mon projet » ; il est cherché pour toutes les pages de la rubrique.
  readonly ownsProject = signal(false);
  readonly tabFlags = computed(() => profileTabsFor(this.currentUser(), this.ownsProject()));
  readonly visibleTabs = computed(() => {
    const flags = this.tabFlags();
    return this.profileTabs.filter(item => item.mode === 'profil' || item.mode === this.mode || flags[item.mode]);
  });
  readonly discoverActions = computed(() => {
    const shown = new Set<string>(this.visibleTabs().map(item => item.mode));
    return [
      ...(shown.has('associe') ? [] : [{ path: '/profil/associe', label: 'Créer mon profil d’associé' }]),
      ...(shown.has('projet') ? [] : [{ path: '/mon-projet', label: 'Présenter mon projet' }]),
    ];
  });
  readonly discoverQuestion = computed(() => {
    const paths = this.discoverActions().map(action => action.path);
    return paths.length > 1
      ? 'Vous cherchez aussi un associé ou un projet ?'
      : paths[0] === '/mon-projet' ? 'Vous cherchez aussi des associés ?' : 'Vous voulez aussi rejoindre un projet ?';
  });
  // Profil général d'un repreneur ou d'un cédant seul : sans disponibilité, compétences ni recherche d'associé.
  readonly showTeamFields = computed(() => {
    if (this.mode !== 'profil' || this.isPro() || !this.associatesEnabled) {
      return true;
    }
    const flags = this.tabFlags();
    return flags.associe || flags.projet;
  });
  // Onglet de la page ouverte devenu masqué (objectif retiré, aucun contenu) : retour sur « Profil général ».
  private tabWasShown = false;
  private readonly hiddenTabEffect = effect(() => {
    if (this.mode === 'profil' || this.isPro()) {
      return;
    }
    const shown = this.tabFlags()[this.mode];
    if (shown) {
      this.tabWasShown = true;
    } else if (this.tabWasShown) {
      void this.router.navigateByUrl('/profil/modifier');
    }
  });

  // « Enregistrer le brouillon » / « Publier mon projet » : le statut suit le bouton choisi.
  async saveProjectAs(publish: boolean): Promise<void> {
    this.projectForm.controls.isActive.setValue(publish);
    await this.saveProfile();
  }
  readonly mode: 'profil' | 'projet' | 'associe' = inject(ActivatedRoute).snapshot.data['mode'] ?? 'profil';

  // Retour vers la personne à qui l'on voulait écrire (fenêtre « Finalisez d'abord… ») : fiche ou conversation.
  private readonly router = inject(Router);
  private readonly returnQuery = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly returnTo = safeReturnUrl(this.returnQuery.get('retour'));
  readonly returnName = (this.returnQuery.get('pour') ?? '').trim().slice(0, 80) || null;
  readonly returnIsConversation = !!this.returnTo?.startsWith('/messages');
  readonly returnReady = signal(false);

  goBack(): void {
    if (this.returnTo) {
      void this.router.navigateByUrl(this.returnTo);
    }
  }

  // Depuis une fiche : la conversation s'ouvre directement.
  goWrite(): void {
    const profileId = this.returnTo?.match(/^\/profil\/([\w-]+)$/)?.[1];
    void this.router.navigateByUrl(profileId ? `/messages?conversation=${profileId}` : this.returnTo ?? '/messages');
  }
  readonly heading = computed(() => {
    switch (this.mode) {
      case 'projet':
        return { title: 'Mon projet', subtitle: 'Présentez votre projet et les compétences qui vous manquent. Une fois publié, il est visible des associés', save: 'Enregistrer mon projet' };
      case 'associe':
        return { title: "Mon profil d'associé", subtitle: 'Présentez ce que vous pouvez apporter à un projet, puis choisissez si votre profil apparaît dans la recherche', save: 'Enregistrer' };
      default:
        return {
          title: 'Mon profil',
          // Cédant seul : rien n'est réclamé, son annonce compte d'abord.
          subtitle: this.sellerOnly()
            ? 'Votre nom suffit : photo, présentation et liens sont facultatifs. Les informations sur votre entreprise sont dans votre annonce'
            : 'Ajoutez une bio, une photo et vos liens professionnels pour rendre votre profil plus crédible',
          save: 'Enregistrer les modifications',
        };
    }
  });
  // Case « Rendre mon profil visible » : décochée tant que le membre ne l'a pas choisie. Vitrine : option en plus.
  readonly associateOffer = signal(!!this.auth.currentUser()?.associateOfferedAt);
  readonly associateVitrine = signal(false);
  // Vitrine publique : un seul accord pour la carte et la photo (décoché par défaut).
  private vitrineTouched = false;
  setAssociateVitrine(checked: boolean): void {
    this.vitrineTouched = true;
    this.associateVitrine.set(checked);
  }
  readonly investmentOptions = INVESTMENT_OPTIONS;
  readonly investment = signal<InvestmentReadiness | null>(this.auth.currentUser()?.investmentReadiness ?? null);
  readonly associateRoles = ASSOCIATE_ROLES;
  readonly associateSectors = ASSOCIATE_SECTORS;
  readonly associateMobilities = ASSOCIATE_MOBILITIES;
  readonly associateWantedMax = ASSOCIATE_WANTED_PROJECT_MAX;
  readonly associateSectorsMax = ASSOCIATE_SECTORS_MAX;
  readonly associateDetails = signal<AssociateDetails>(this.auth.currentUser()?.associateDetails ?? EMPTY_ASSOCIATE_DETAILS);

  setAssociateWanted(value: string): void {
    this.associateDetails.update(details => ({ ...details, wantedProject: value.slice(0, ASSOCIATE_WANTED_PROJECT_MAX) }));
  }

  setAssociateRole(value: string): void {
    this.associateDetails.update(details => ({ ...details, role: ASSOCIATE_ROLES.find(option => option.value === value)?.value ?? null }));
  }

  setAssociateMobility(value: string): void {
    this.associateDetails.update(details => ({ ...details, mobility: ASSOCIATE_MOBILITIES.find(option => option.value === value)?.value ?? null }));
  }

  toggleAssociateSector(value: AssociateSector): void {
    this.associateDetails.update(details => ({
      ...details,
      sectors: details.sectors.includes(value)
        ? details.sectors.filter(item => item !== value)
        : details.sectors.length < ASSOCIATE_SECTORS_MAX ? [...details.sectors, value] : details.sectors,
    }));
  }
  private savedVitrine = false;
  private savedPublicPhoto = false;

  setAssociateOfferDraft(checked: boolean): void {
    this.associateOffer.set(checked);
    if (!checked) {
      this.associateVitrine.set(false);
    }
  }
  readonly isPro = computed(() => this.currentUser()?.profileType === 'pro');
  readonly proCategory = signal<ProCategory | ''>(this.auth.currentUser()?.proCategory ?? '');
  readonly proServices = PRO_SERVICES;
  readonly proClientTypes = PRO_CLIENT_TYPES;
  readonly proCoverages = PRO_COVERAGES;
  readonly proTaglineMax = PRO_TAGLINE_MAX;
  readonly proDetails = signal<ProDetails>(this.auth.currentUser()?.proDetails ?? EMPTY_PRO_DETAILS);

  setProTagline(value: string): void {
    this.proDetails.update(details => ({ ...details, tagline: value.slice(0, PRO_TAGLINE_MAX) }));
  }

  toggleProService(value: ProService): void {
    this.proDetails.update(details => ({
      ...details,
      services: details.services.includes(value) ? details.services.filter(item => item !== value) : [...details.services, value]
    }));
  }

  toggleProClientType(value: ProClientType): void {
    this.proDetails.update(details => ({
      ...details,
      clientTypes: details.clientTypes.includes(value) ? details.clientTypes.filter(item => item !== value) : [...details.clientTypes, value]
    }));
  }

  setProCoverage(value: ProCoverage | null): void {
    this.proDetails.update(details => ({ ...details, coverage: value }));
  }

  toggleProRemote(): void {
    this.proDetails.update(details => ({ ...details, remote: !details.remote }));
  }

  toggleProOnSite(): void {
    this.proDetails.update(details => ({ ...details, onSite: !details.onSite }));
  }
  readonly proCategories = (Object.keys(PRO_CATEGORY_LABELS) as ProCategory[]).map(value => ({ value, label: PRO_CATEGORY_LABELS[value] }));
  // Cédant seul / repreneur seul (user.model.ts) : profil général simplifié.
  readonly sellerOnly = computed(() => isSellerOnly(this.currentUser(), this.ownsProject()));
  readonly buyerOnly = computed(() => isBuyerOnly(this.currentUser(), this.ownsProject()));
  readonly searchProgress = computed(() => repriseSearchProgress(this.currentUser()));
  // « Ma recherche de reprise » : objectif « Reprendre », recherche déjà renseignée, ou valeurs à confirmer.
  readonly maToConfirm = computed(() => this.currentUser()?.maFieldsPurpose === 'a_confirmer');
  readonly showRepriseBlock = computed(() => {
    const user = this.currentUser();
    return !!user && user.profileType !== 'pro' && (hasUsage(user, 'reprise') || this.maToConfirm() || (user.maFieldsPurpose === 'reprise' && hasRepriseSearch(user)));
  });
  readonly maChoice = signal<'reprise' | 'cession' | null>(null);
  readonly profileLink = computed(() => {
    const userId = this.currentUser()?.uid;
    return userId ? ['/profil', userId] : ['/dashboard'];
  });
  readonly rolePlaceholder = computed(() => {
    const user = this.currentUser();
    switch (user?.profileType === 'pro' ? 'pro' : this.mode === 'associe' ? 'associe' : usagesOf(user)[0]) {
      case 'associe':
        return 'Développeur full-stack, CTO freelance, Growth marketer...';
      case 'reprise':
        return 'Repreneur actif, entrepreneur en acquisition...';
      case 'cession':
        return 'Dirigeant cédant, fondateur SaaS...';
      case 'pro':
        return 'Cabinet de cession, expert-comptable spécialisé transmission...';
      default:
        return 'Fondateur SaaS, porteur de projet, CEO...';
    }
  });

  readonly profileForm = this.fb.nonNullable.group({
    displayName: [this.currentUser()?.displayName ?? '', [Validators.required, Validators.maxLength(80)]],
    location: [this.currentUser()?.location ?? '', [Validators.required, Validators.maxLength(80)]],
    profileTitle: [this.currentUser()?.profileTitle ?? '', Validators.maxLength(90)],
    availabilityLabel: [this.currentUser()?.availabilityLabel ?? '', Validators.maxLength(90)],
    bio: [this.currentUser()?.bio ?? '', Validators.maxLength(700)],
    skills: [(this.currentUser()?.skills ?? []).join(', '), Validators.maxLength(240)],
    lookingFor: [(this.currentUser()?.lookingFor ?? []).join(', '), Validators.maxLength(240)],
    githubUrl: [this.currentUser()?.githubUrl ?? '', Validators.maxLength(160)],
    linkedinUrl: [this.currentUser()?.linkedinUrl ?? '', Validators.maxLength(160)],
    websiteUrl: [this.currentUser()?.websiteUrl ?? '', Validators.maxLength(160)],
  });

  // Profil complété (règle de Supabase), suivi en direct pendant la saisie.
  private readonly profileValues = toSignal(this.profileForm.valueChanges, { initialValue: this.profileForm.getRawValue() });
  // Ce que verront les visiteurs de /associes, tel que le membre l'a saisi.
  readonly vitrinePreview = computed(() => {
    const value = this.profileValues();
    return {
      title: value.profileTitle?.trim() || null,
      availability: value.availabilityLabel?.trim() || null,
      skills: this.splitTags(value.skills ?? ''),
      photo: this.previewPhoto() || null,
    };
  });
  readonly associateChecklist = computed(() => {
    const value = this.profileValues();
    return [
      { label: 'Un intitulé', done: !!value.profileTitle?.trim() },
      { label: 'Au moins une compétence', done: this.splitTags(value.skills ?? '').length > 0 },
      { label: `Une présentation d'au moins ${MIN_PRESENTATION_LENGTH} caractères (${(value.bio ?? '').trim().length}/${MIN_PRESENTATION_LENGTH})`, done: (value.bio ?? '').trim().length >= MIN_PRESENTATION_LENGTH },
    ];
  });
  readonly associateChecklistDone = computed(() => this.associateChecklist().every(item => item.done));

  // Recherche de reprise (facultative). Valeurs marquées « cession » : elles décrivent la société (transférée dans
  // une annonce), le formulaire de recherche part donc vide.
  private readonly maInitial = this.currentUser()?.maFieldsPurpose === 'cession' ? null : this.currentUser();
  readonly maForm = this.fb.nonNullable.group({
    sector: [this.maInitial?.maSector ?? '', Validators.maxLength(80)],
    budget: [this.maInitial?.maBudget ?? '', Validators.maxLength(80)],
    region: [this.maInitial?.maRegion ?? '', Validators.maxLength(100)],
  });

  readonly projectForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    sector: ['', [Validators.required, Validators.maxLength(80)]],
    stage: ['mvp', Validators.required],
    tagline: ['', Validators.maxLength(PROJECT_TAGLINE_MAX)],
    location: ['', Validators.maxLength(100)],
    // Obligatoire uniquement quand l'annonce est publiée (voir syncDescriptionRequirement).
    description: ['', [Validators.required, Validators.maxLength(900)]],
    alreadyBuilt: ['', Validators.maxLength(PROJECT_TEXT_MAX)],
    toBuild: ['', Validators.maxLength(PROJECT_TEXT_MAX)],
    tractionUsers: ['', Validators.min(0)],
    tractionCustomers: ['', Validators.min(0)],
    tractionRevenue: ['', Validators.min(0)],
    roles: this.fb.nonNullable.array([this.roleGroup()]),
    workMode: [''],
    team: ['', Validators.maxLength(PROJECT_TEXT_MAX)],
    teamSkills: [''],
    motivation: ['', Validators.maxLength(PROJECT_TEXT_MAX)],
    isActive: [false],
    confidentialDetails: ['', Validators.maxLength(3000)],
    ndaRequired: [false],
    ndaOptions: [DEFAULT_NDA_OPTIONS as NdaOptions],
    publicListing: [false],
  });

  // Une annonce publiée doit avoir une présentation ; un brouillon peut rester incomplet.
  private readonly syncDescriptionRequirement = this.projectForm.controls.isActive.valueChanges
    .pipe(takeUntilDestroyed())
    .subscribe(isActive => {
      // Publier exige le même minimum que Supabase (enforce_project_minimum) ; un brouillon peut rester incomplet.
      const description = this.projectForm.controls.description;
      description.setValidators(isActive ? [Validators.required, Validators.minLength(MIN_PRESENTATION_LENGTH), Validators.maxLength(900)] : [Validators.maxLength(900)]);
      description.updateValueAndValidity();
    });

  // Téléphones : partie confidentielle repliée tant qu'on ne l'ouvre pas.
  readonly confidentialOpen = signal(false);
  readonly isProjectPublished = toSignal(this.projectForm.controls.isActive.valueChanges, { initialValue: false });

  readonly projectStages = PROJECT_STAGES;
  readonly projectRoles = PROJECT_ROLES;
  readonly projectCommitments = PROJECT_COMMITMENTS;
  readonly projectStarts = PROJECT_STARTS;
  readonly projectRemunerations = PROJECT_REMUNERATIONS;
  readonly projectEquities = PROJECT_EQUITIES;
  readonly projectContributions = PROJECT_CONTRIBUTIONS;
  readonly projectWorkModes = PROJECT_WORK_MODES;
  readonly rolesMax = PROJECT_ROLES_MAX;
  readonly roleSkillsMax = PROJECT_ROLE_SKILLS_MAX;
  readonly teamSkillsMax = PROJECT_TEAM_SKILLS_MAX;
  readonly taglineMax = PROJECT_TAGLINE_MAX;
  readonly textMax = PROJECT_TEXT_MAX;

  private roleGroup(role: ProjectRole | null = null) {
    return this.fb.nonNullable.group({
      role: [role?.role ?? ''],
      skills: [(role?.skills ?? []).join(', ')],
      responsibilities: [role?.responsibilities ?? '', Validators.maxLength(PROJECT_TEXT_MAX)],
      commitment: [role?.commitment ?? ''],
      start: [role?.start ?? ''],
      remuneration: [role?.remuneration ?? ''],
      equity: [role?.equity ?? ''],
      contribution: [role?.contribution ?? ''],
    });
  }

  addRole(): void {
    if (this.projectForm.controls.roles.length < PROJECT_ROLES_MAX) {
      this.projectForm.controls.roles.push(this.roleGroup());
      this.projectForm.markAsDirty();
    }
  }

  removeRole(index: number): void {
    if (this.projectForm.controls.roles.length > 1) {
      this.projectForm.controls.roles.removeAt(index);
      this.projectForm.markAsDirty();
    }
  }

  // Rôles renseignés (ceux sans intitulé sont ignorés), au format de project_details.
  private projectRolesValue(): ProjectRole[] {
    return this.projectForm.controls.roles.getRawValue()
      .filter(role => role.role)
      .map(role => ({
        role: role.role,
        skills: this.splitTags(role.skills).slice(0, PROJECT_ROLE_SKILLS_MAX),
        responsibilities: role.responsibilities.trim(),
        commitment: (role.commitment || null) as ProjectCommitment | null,
        start: (role.start || null) as ProjectStart | null,
        remuneration: (role.remuneration || null) as ProjectRemuneration | null,
        equity: (role.equity || null) as ProjectEquity | null,
        contribution: (role.contribution || null) as ProjectContribution | null,
      }));
  }

  private projectDetailsValue(): ProjectDetails {
    const value = this.projectForm.getRawValue();
    const amount = (raw: string | number): number | null => {
      const text = String(raw ?? '').trim();
      const parsed = Number(text);
      return text !== '' && Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
    };
    return {
      tagline: value.tagline.trim(),
      alreadyBuilt: value.alreadyBuilt.trim(),
      toBuild: value.toBuild.trim(),
      traction: { users: amount(value.tractionUsers), customers: amount(value.tractionCustomers), monthlyRevenue: amount(value.tractionRevenue) },
      workMode: (value.workMode || null) as AssociateMobility | null,
      team: value.team.trim(),
      teamSkills: this.splitTags(value.teamSkills).slice(0, PROJECT_TEAM_SKILLS_MAX),
      motivation: value.motivation.trim(),
      roles: this.projectRolesValue(),
    };
  }

  // Ce qui manque pour publier dans les rôles (même règle que Supabase).
  private missingRoleLabels(): string[] {
    const roles = this.projectRolesValue();
    if (roles.length === 0) {
      return ['au moins un rôle recherché'];
    }
    return roles
      .filter(role => !isProjectRoleComplete(role))
      .map(role => `${role.role} : compétence, temps attendu, rémunération et place au capital`);
  }

  ngOnInit(): void {
    // « Mon profil d'associé » : l'intitulé créé à l'inscription pour la reprise ou la cession (« Recherche M&A - … »)
    // ne décrit pas ce que la personne apporte à un projet. Le champ reste vide, sans rien enregistrer tant qu'on ne valide pas.
    if (this.mode === 'associe' && /^(Recherche|Cession) M&A - /.test(this.profileForm.controls.profileTitle.value)) {
      this.profileForm.controls.profileTitle.setValue('');
    }
    void this.loadProject();
    if (this.mode === 'associe') {
      // Un accord donné avant que la photo n'en fasse partie reste tel quel tant que la case n'est pas touchée.
      void Promise.all([this.auth.getPublicListing(), this.auth.getPublicPhoto()]).then(([listing, photo]) => {
        this.savedVitrine = !!listing && this.associateOffer();
        this.savedPublicPhoto = !!photo;
        this.associateVitrine.set(this.savedVitrine && this.savedPublicPhoto);
      });
    }
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.logoError.set('');

    if (!file) {
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.logoError.set('Choisissez une image PNG, JPEG ou WebP.');
      return;
    }
    if (file.size > 2_000_000) {
      this.logoError.set('Logo trop lourd : 2 Mo au plus.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        this.zone.run(() => {
          this.projectLogo.set(dataUrl);
          this.projectForm.markAsDirty();
        });
      }
    };
    reader.onerror = () => this.zone.run(() => this.logoError.set("Impossible de lire l'image sélectionnée."));
    reader.readAsDataURL(file);
  }

  removeLogo(): void {
    this.projectLogo.set('');
    this.logoError.set('');
    this.projectForm.markAsDirty();
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.photoMessage.set('');
    this.photoErrorMessage.set('');

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.photoErrorMessage.set('Choisissez une image valide.');
      input.value = '';
      return;
    }

    if (file.size > 5_000_000) {
      this.photoErrorMessage.set('Photo trop lourde. Essayez une image de moins de 5 Mo.');
      input.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.zone.run(() => {
          this.previewPhoto.set(reader.result as string);
          this.photoMessage.set('Photo prête à être enregistrée.');
          this.errorMessage.set('');
          this.successMessage.set('');
        });
      }
    };

    reader.onerror = () => {
      this.zone.run(() => {
        this.photoErrorMessage.set("Impossible de lire l'image sélectionnée.");
      });
    };

    reader.readAsDataURL(file);
    input.value = '';
  }

  removePhoto(): void {
    this.previewPhoto.set('');
    this.photoMessage.set('Photo supprimée. Enregistrez pour confirmer.');
    this.photoErrorMessage.set('');
    this.successMessage.set('');
  }

  async saveProfile(): Promise<void> {
    this.errorMessage.set('');
    this.successMessage.set('');

    if (this.mode === 'projet') {
      await this.saveProjectPage();
      return;
    }

    this.profileForm.markAllAsTouched();
    // Recherche de reprise : validée sauf si un compte « à confirmer » indique que les valeurs concernent sa cession.
    const confirmCession = this.mode === 'profil' && this.maToConfirm() && this.maChoice() === 'cession';
    if (this.mode === 'profil' && this.maToConfirm() && !this.maChoice()) {
      this.errorMessage.set('Indiquez si les informations M&A concernent votre recherche de reprise ou votre entreprise à céder.');
      return;
    }
    const checkMa = this.mode === 'profil' && this.showRepriseBlock() && !confirmCession;
    if (checkMa) {
      this.maForm.markAllAsTouched();
    }

    if (this.profileForm.invalid || (checkMa && this.maForm.invalid)) {
      this.errorMessage.set(`À compléter ou raccourcir : ${this.invalidFieldLabels().join(', ')}.`);
      return;
    }

    // Fiches : informations demandées dès l'inscription, qui restent obligatoires.
    if (this.mode === 'associe' && (!this.associateDetails().role || !this.associateDetails().mobility)) {
      this.errorMessage.set('Indiquez le rôle souhaité et votre mobilité, dans « Le projet que vous souhaitez rejoindre ».');
      return;
    }
    if (this.mode === 'profil' && this.isPro() && this.proDetails().services.length === 0) {
      this.errorMessage.set('Choisissez au moins un domaine d’intervention pour votre fiche professionnelle.');
      return;
    }
    if (this.mode === 'profil' && this.isPro() && !this.proDetails().onSite && !this.proDetails().remote) {
      this.errorMessage.set('Indiquez si vous intervenez sur place, à distance ou les deux, pour votre fiche professionnelle.');
      return;
    }

    const value = this.profileForm.getRawValue();
    const skills = this.splitTags(value.skills);
    if (this.mode === 'associe' && this.associateOffer() && !this.associateChecklistDone()) {
      this.errorMessage.set(`Pour rendre votre profil visible, complétez-le : un intitulé, au moins une compétence et une présentation d'au moins ${MIN_PRESENTATION_LENGTH} caractères.`);
      return;
    }
    // Profil d'associé visible : la photo ne se supprime pas sans d'abord le masquer.
    if (this.mode === 'profil' && !this.previewPhoto() && !!this.currentUser()?.associateOfferedAt) {
      this.errorMessage.set('Votre profil d’associé est visible dans la recherche, ce qui demande une photo. Pour la supprimer, décochez d’abord « Rendre mon profil visible » dans Mon profil d’associé.');
      return;
    }

    const maValue = this.maForm.getRawValue();
    const payload: UpdateProfilePayload = {
      displayName: value.displayName,
      location: value.location,
      profileTitle: value.profileTitle,
      availabilityLabel: value.availabilityLabel,
      ...(this.mode === 'associe' ? { investmentReadiness: this.investment(), associateStarted: true, associateDetails: { ...this.associateDetails(), wantedProject: this.associateDetails().wantedProject.trim() } } : {}),
      ...(checkMa ? { maSector: maValue.sector, maBudget: maValue.budget, maRegion: maValue.region, maFieldsPurpose: 'reprise' as const } : {}),
      ...(this.mode === 'profil' && this.isPro() ? { proCategory: this.proCategory(), proDetails: { ...this.proDetails(), tagline: this.proDetails().tagline.trim() } } : {}),
      bio: value.bio,
      skills,
      lookingFor: this.splitTags(value.lookingFor),
      githubUrl: this.normalizeUrl(value.githubUrl),
      linkedinUrl: this.normalizeUrl(value.linkedinUrl),
      websiteUrl: this.normalizeUrl(value.websiteUrl),
      photoURL: this.previewPhoto(),
    };

    this.isSaving.set(true);

    try {
      const result = await this.auth.updateProfile(payload);

      if (!result.success) {
        this.errorMessage.set(result.message ?? 'Impossible de sauvegarder le profil.');
        return;
      }

      if (this.mode === 'associe') {
        const wasOffered = !!this.currentUser()?.associateOfferedAt;
        if (this.associateOffer() !== wasOffered) {
          if (this.associateOffer() && !this.previewPhoto()) {
            this.errorMessage.set(PHOTO_REQUIRED_MESSAGE);
            return;
          }
          const offerResult = await this.auth.setAssociateOffer(this.associateOffer());
          if (!offerResult.success) {
            this.errorMessage.set(offerResult.message ?? 'Impossible d’enregistrer ce choix pour le moment.');
            return;
          }
        }
        // Case touchée : vitrine et photo ensemble. Sinon l'accord enregistré reste tel quel (retiré si le profil n'est plus proposé).
        const vitrine = this.vitrineTouched
          ? this.associateOffer() && !!this.previewPhoto() && this.associateVitrine()
          : this.associateOffer() && this.savedVitrine;
        if (vitrine !== this.savedVitrine) {
          const vitrineResult = await this.auth.setPublicListing(vitrine);
          if (!vitrineResult.success) {
            this.errorMessage.set(vitrineResult.message ?? 'Impossible d’enregistrer l’aperçu sur la vitrine pour le moment.');
            return;
          }
          this.savedVitrine = vitrine;
        }
        const publicPhoto = this.vitrineTouched ? vitrine : vitrine && this.savedPublicPhoto && !!this.previewPhoto();
        if (publicPhoto !== this.savedPublicPhoto) {
          const photoResult = await this.auth.setPublicPhoto(publicPhoto);
          if (!photoResult.success) {
            this.errorMessage.set(photoResult.message ?? 'Impossible d’enregistrer le choix pour votre photo pour le moment.');
            return;
          }
          this.savedPublicPhoto = publicPhoto;
        }
        this.returnReady.set(this.associateChecklistDone());
        this.successMessage.set(this.associateOffer()
          ? (this.previewPhoto()
            ? 'Profil d’associé enregistré et visible des membres.'
            : 'Profil d’associé enregistré. Ajoutez une photo de vous : sans elle, votre profil n’apparaît pas dans la recherche.')
          : this.associateChecklistDone()
            ? 'Profil d’associé enregistré. Il n’apparaît pas dans la recherche, mais vous pouvez écrire aux porteurs de projet.'
            : 'Profil d’associé enregistré. Complétez-le pour pouvoir écrire aux porteurs de projet.');
        return;
      }

      if (confirmCession) {
        const confirmed = await this.auth.confirmMaFieldsPurpose('cession');
        const user = this.currentUser();
        if (confirmed.success && user && !confirmed.draftId) {
          // Mode démo : le brouillon est créé ici (en base, confirm_ma_fields_purpose s'en charge).
          this.maService.createLocalSignupDraft(user.uid, user.maSector ?? '', user.maRegion ?? '', user.maBudget ?? '');
        }
        if (confirmed.success) {
          this.maForm.reset({ sector: '', budget: '', region: '' });
        }
        this.successMessage.set(confirmed.success ? 'Profil mis à jour. Les informations de votre entreprise sont dans un brouillon d’annonce (« Mes annonces »).' : confirmed.message ?? '');
        this.maChoice.set(null);
        return;
      }

      this.successMessage.set('Profil mis à jour. Vous pouvez ouvrir votre profil pour vérifier le rendu.');
      this.photoMessage.set('');
      this.photoErrorMessage.set('');
    } finally {
      this.isSaving.set(false);
    }
  }

  // « Mon projet » : seul le projet est enregistré. Le publier ajoute l'objectif « Trouver des associés ».
  private async saveProjectPage(): Promise<void> {
    this.projectForm.markAllAsTouched();
    if (this.projectForm.invalid) {
      this.errorMessage.set(`À compléter ou raccourcir : ${this.invalidFieldLabels().join(', ')}.`);
      return;
    }
    const missingRoles = this.projectForm.controls.isActive.value ? this.missingRoleLabels() : [];
    if (missingRoles.length) {
      this.errorMessage.set(`Pour publier, à compléter : ${missingRoles.join(' ; ')}. Vous pouvez aussi enregistrer un brouillon.`);
      return;
    }

    this.isSaving.set(true);
    try {
      if (!(await this.saveProject())) {
        return;
      }
      this.ownsProject.set(true);
      const published = this.projectForm.controls.isActive.value;
      if (published) {
        await this.auth.noteActionUsage('projet');
      }
      const value = this.projectForm.getRawValue();
      const presented = isProjectPresented({ name: value.name, description: value.description, skillsNeeded: rolesSkills(this.projectRolesValue()) });
      this.returnReady.set(presented);
      this.successMessage.set(published
        ? 'Projet publié : il est visible des membres dans la recherche.'
        : presented
          ? 'Brouillon enregistré : il n’apparaît pas dans la recherche, mais vous pouvez déjà écrire aux associés.'
          : 'Brouillon enregistré. Complétez la présentation pour pouvoir écrire aux associés.');
    } finally {
      this.isSaving.set(false);
    }
  }

  async decideAccess(request: ProjectAccessRequest, approve: boolean): Promise<void> {
    const success = await this.projectAccess.decide(request.id, approve);

    if (!success) {
      this.errorMessage.set("La décision n'a pas pu être enregistrée. Réessayez dans un instant.");
      return;
    }

    this.accessRequests.set(await this.projectAccess.listForProject(request.projectId));
  }

  setNdaOptions(options: NdaOptions): void {
    this.projectForm.controls.ndaOptions.setValue(options);
    this.projectForm.controls.ndaOptions.markAsDirty();
  }

  downloadNdaProof(request: ProjectAccessRequest): void {
    if (!request.ndaAcceptedAt || !request.ndaVersion) {
      return;
    }

    const content = ndaProofDocument(
      { ownerName: request.ownerName, associateName: request.requesterName, projectName: request.projectName },
      { version: request.ndaVersion, acceptedAt: request.ndaAcceptedAt, ip: request.ndaIp, userAgent: request.ndaUserAgent, options: request.ndaOptions }
    );
    downloadTextFile(`NDA-${this.slug(request.projectName)}-${this.slug(request.requesterName)}.txt`, content);
  }

  accessStatusLabel(status: ProjectAccessStatus): string {
    return status === 'approved' ? 'Accès accordé' : status === 'refused' ? 'Refusée' : 'En attente';
  }

  accessStatusClass(status: ProjectAccessStatus): string {
    return status === 'approved'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'refused'
        ? 'bg-secondary text-muted-foreground'
        : 'bg-amber-100 text-amber-700';
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  private slug(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'document';
  }

  private async loadProject(): Promise<void> {
    await this.auth.ensureSessionReady();

    const ownerId = this.currentUser()?.uid;

    if (!ownerId) {
      return;
    }

    if (this.mode !== 'projet') {
      if (this.associatesEnabled && !this.isPro()) {
        this.ownsProject.set(!!(await this.projects.getOwnedProject(ownerId)));
      }
      return;
    }

    this.isProjectLoading.set(true);

    try {
      const project = await this.projects.getOwnedProject(ownerId);
      this.projectId.set(project?.id ?? null);
      this.ownsProject.set(!!project);
      this.accessRequests.set(project ? await this.projectAccess.listForProject(project.id) : []);
      const details = project?.details ?? EMPTY_PROJECT_DETAILS;
      const roles = details.roles.length ? details.roles : [null];
      this.projectForm.controls.roles.clear();
      roles.forEach(role => this.projectForm.controls.roles.push(this.roleGroup(role)));
      const count = (value: number | null) => (value === null ? '' : String(value));
      this.projectForm.patchValue({
        // Sans projet enregistré, le titre du profil ne sert de nom que s'il ne décrit pas le profil d'associé (métier).
        name: project?.name ?? (hasUsage(this.currentUser(), 'associe') ? '' : this.currentUser()?.profileTitle ?? ''),
        sector: project?.sector ?? '',
        stage: project?.stage ?? 'mvp',
        location: project?.location ?? this.currentUser()?.location ?? '',
        description: project?.description ?? '',
        tagline: details.tagline,
        alreadyBuilt: details.alreadyBuilt,
        toBuild: details.toBuild,
        tractionUsers: count(details.traction.users),
        tractionCustomers: count(details.traction.customers),
        tractionRevenue: count(details.traction.monthlyRevenue),
        workMode: details.workMode ?? '',
        team: details.team,
        teamSkills: details.teamSkills.join(', '),
        motivation: details.motivation,
        isActive: project?.isActive ?? false,
        confidentialDetails: project?.confidentialDetails ?? '',
        ndaRequired: project?.ndaRequired ?? false,
        ndaOptions: project?.ndaOptions ?? DEFAULT_NDA_OPTIONS,
        publicListing: project?.publicListing ?? false,
      });
      this.projectLogo.set(project?.logoUrl ?? '');
    } finally {
      this.isProjectLoading.set(false);
    }
  }

  private async saveProject(): Promise<boolean> {
    const ownerId = this.currentUser()?.uid;

    if (!ownerId) {
      this.errorMessage.set("Impossible d'identifier le propriétaire de l'annonce.");
      return false;
    }

    const value = this.projectForm.getRawValue();
    let logoUrl: string | null = this.projectLogo() || null;
    if (logoUrl?.startsWith('data:')) {
      logoUrl = await this.projects.uploadLogo(ownerId, logoUrl);
      if (!logoUrl) {
        this.errorMessage.set("Le logo n'a pas pu être envoyé. Réessayez ou retirez-le.");
        return false;
      }
      this.projectLogo.set(logoUrl);
    }

    const result = await this.projects.saveOwnedProject(ownerId, this.projectId(), {
      logoUrl,
      name: value.name,
      sector: value.sector,
      stage: value.stage,
      location: value.location,
      description: value.description,
      isActive: value.isActive,
      details: this.projectDetailsValue(),
      confidentialDetails: value.confidentialDetails,
      ndaRequired: value.ndaRequired,
      ndaOptions: value.ndaOptions,
      publicListing: value.publicListing,
    });

    if (!result.success) {
      this.errorMessage.set(result.message ?? "Le profil a été enregistré, mais pas l'annonce de projet.");
      return false;
    }

    this.projectId.set(result.project?.id ?? this.projectId());
    if (!logoUrl) {
      void this.projects.removeLogoFiles(ownerId);
    }
    return true;
  }

  // Libellés des champs invalides, dans l'ordre du formulaire.
  private invalidFieldLabels(): string[] {
    const labels: string[] = [];
    const collect = (controls: Record<string, { invalid: boolean }>, names: Record<string, string>) => {
      for (const [name, label] of Object.entries(names)) {
        if (controls[name]?.invalid) {
          labels.push(label);
        }
      }
    };

    if (this.mode !== 'projet') collect(this.profileForm.controls, {
      displayName: 'Nom complet',
      location: 'Localisation',
      profileTitle: 'Titre du profil (90 caractères max.)',
      availabilityLabel: 'Disponibilité (90 caractères max.)',
      bio: 'Bio (700 caractères max.)',
      skills: 'Compétences (240 caractères max.)',
      lookingFor: 'Ce que vous recherchez (240 caractères max.)',
      githubUrl: 'GitHub',
      linkedinUrl: 'LinkedIn',
      websiteUrl: 'Site / portfolio',
    });

    if (this.mode === 'projet') {
      collect(this.projectForm.controls, {
        name: 'Nom du projet',
        sector: 'Secteur',
        stage: 'Stade du projet',
        tagline: `Accroche (${PROJECT_TAGLINE_MAX} caractères max.)`,
        location: 'Ville',
        alreadyBuilt: `Ce qui existe déjà (${PROJECT_TEXT_MAX} caractères max.)`,
        toBuild: `Ce qui reste à construire (${PROJECT_TEXT_MAX} caractères max.)`,
        tractionUsers: 'Utilisateurs',
        tractionCustomers: 'Clients payants',
        tractionRevenue: 'Revenus mensuels',
        team: `Équipe (${PROJECT_TEXT_MAX} caractères max.)`,
        motivation: `Pourquoi ce projet (${PROJECT_TEXT_MAX} caractères max.)`,
        description: this.projectForm.controls.description.hasError('maxlength')
          ? 'Présentation du projet (900 caractères max.)'
          : 'Présentation du projet (au moins 50 caractères pour publier ; décochez « Publié dans la recherche » pour enregistrer un brouillon)',
      });
      if (this.projectForm.controls.roles.invalid) {
        labels.push(`Ce que l'associé prendra en charge (${PROJECT_TEXT_MAX} caractères max.)`);
      }
    }

    if (this.mode === 'profil' && this.showRepriseBlock() && !(this.maToConfirm() && this.maChoice() === 'cession')) {
      collect(this.maForm.controls, { sector: 'Secteur M&A', budget: 'Budget / ordre de grandeur', region: 'Région' });
    }

    return labels;
  }

  private splitTags(value: string): string[] {
    return value
      .split(',')
      .map(item => item.trim())
      .filter(Boolean)
      .slice(0, 12);
  }

  private normalizeUrl(value: string): string {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
      return '';
    }

    if (/^https?:\/\//i.test(trimmedValue)) {
      return trimmedValue;
    }

    return `https://${trimmedValue}`;
  }
}

// Seules les pages d'où l'on peut écrire sont acceptées (pas d'adresse extérieure).
function safeReturnUrl(value: string | null): string | null {
  return value && /^\/(profil\/[\w-]+|messages(\?conversation=[\w-]+)?)$/.test(value) && value !== '/profil/modifier' && value !== '/profil/associe'
    ? value
    : null;
}
