import { MaService } from '../../core/services/ma.service';
import { MaListing } from '../../core/models/ma-listing.model';
import { SellerListingState, sellerListingState } from '../../core/ma/listing-state';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { MarketplaceProfile } from '../../core/data/mock-platform.data';
import { associateInvolvementLabel, associateMobilityLabel, associateRoleLabel, associateSectorLabels, isInvestorAssociate } from '../../core/config/associate-details';
import {
  EMPTY_PROJECT_ROLE,
  PROJECT_COMMITMENTS,
  PROJECT_STAGES,
  ProjectRole,
  labelIn,
  projectPlaceLabel,
  projectProgressItems,
  roleConditionRows,
  INVESTOR_PROJECT_ROLE,
} from '../../core/config/project-details';
import { SectorIconComponent } from '../../shared/components/sector-icon/sector-icon.component';
import { PRO_CLIENT_TYPES, PRO_COVERAGES, PRO_SERVICES, proModesLabel } from '../../core/config/pro-details';
import { bringsSkillOrContribution, investmentBadge, isActiveUntil, INVESTMENT_OPTIONS, PROFILE_TYPE_LABELS, USAGE_SHORT_LABELS, isBuyerOnly, isAutoMaTitle, isSellerOnly, usagesOf, shortDisplayName, canSeeMatchReasons, hasUsage, hasRepriseSearch, isAssociateProfileComplete, isProjectPresented, offersAssociateProfile, profileTabsFor } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { MatchingService } from '../../core/services/matching.service';
import { StatsService } from '../../core/services/stats.service';
import { EditableProject, ProjectService } from '../../core/services/project.service';
import { ProjectAccessRequest, ProjectAccessService } from '../../core/services/project-access.service';
import { DEFAULT_NDA_OPTIONS, NDA_VERSION, downloadTextFile, ndaArticles, ndaProofDocument } from '../../core/legal/nda';
import { SupabaseService } from '../../core/services/supabase.service';
import { FavoriteButtonComponent } from '../../shared/components/favorite-button/favorite-button.component';
import { ContactGateKind, ContactGateModalComponent } from '../../shared/components/contact-gate-modal/contact-gate-modal.component';
import { QuotaLimitModalComponent } from '../../shared/components/quota-limit-modal/quota-limit-modal.component';
import { MessagingService } from '../../core/services/messaging.service';

@Component({
  selector: 'app-profil',
  standalone: true,
  imports: [NgClass, NgTemplateOutlet, RouterLink, FavoriteButtonComponent, QuotaLimitModalComponent, ContactGateModalComponent, SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isUnavailable()) {
      <div class="flex min-h-screen items-center justify-center bg-secondary px-4 pt-20">
        <div class="max-w-md rounded-[1.125rem] bg-white ring-1 ring-border p-8 text-center" role="alert">
          <h1 class="mb-3 text-2xl font-semibold text-primary">Ce profil n'est pas accessible</h1>
          <p class="mb-6 text-sm leading-relaxed text-muted-foreground">
            Il n'existe pas, ou il n'est plus visible : son auteur l'a peut-être retiré de la recherche ou passé en brouillon
          </p>
          <a routerLink="/dashboard" class="inline-block rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">Retour au tableau de bord</a>
        </div>
      </div>
    } @else {
      <div class="min-h-screen bg-secondary pt-24 sm:pt-28">
        <div class="relative z-10 mx-auto max-w-[78rem] px-4 sm:px-6 lg:px-8" [ngClass]="contactBar() ? 'pb-28 lg:pb-12' : 'pb-12'">
          @if (memberProfile()) {
            <div class="mx-auto max-w-3xl">
              <a routerLink="/messages" [queryParams]="{ conversation: memberProfile()!.id }" class="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">
                <span aria-hidden="true">←</span> Retour à la conversation
              </a>
            </div>
          } @else if (!isOwnProfile()) {
            <a routerLink="/recherche" class="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">
              <span aria-hidden="true">←</span> Retour aux résultats
            </a>
          }
          @if (publicAssociate(); as associate) {
            <!-- Fiche d'un associé : en-tête, ce qu'il apporte, le projet qu'il souhaite rejoindre, contact et repères pratiques. -->
            <header class="relative rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-7">
              <div class="flex flex-col gap-5 pr-12 sm:flex-row sm:items-center sm:gap-7">
                <div class="relative h-28 w-28 flex-shrink-0 sm:h-36 sm:w-36">
                  @if (associate.photoURL) {
                    <img [src]="associate.photoURL" [alt]="'Photo de ' + associate.displayName" class="h-full w-full rounded-2xl object-cover object-[50%_25%]">
                  } @else {
                    <span class="flex h-full w-full items-center justify-center rounded-2xl bg-primary text-4xl font-semibold text-white" aria-hidden="true">{{ associate.initials }}</span>
                  }
                  @if (isVerified()) {
                    <span class="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full bg-primary" title="Profil vérifié par Foundeel">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Profil vérifié"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    </span>
                  }
                </div>
                <div class="min-w-0 flex-1">
                  <h1 class="text-2xl font-bold text-primary sm:text-4xl">{{ associate.displayName }}</h1>
                  <p class="mt-1 text-lg text-foreground/85 sm:text-xl">{{ associateSubtitle() }}</p>
                  <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-foreground/80">
                    <span class="inline-flex items-center gap-1.5"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>{{ associate.location }}</span>
                    @if (remoteLabel()) {
                      <span aria-hidden="true">·</span><span>{{ remoteLabel() }}</span>
                    }
                  </p>
                  @if (associate.availabilityLabel) {
                    <p class="mt-2 inline-flex items-center gap-2 font-semibold" [class]="associate.availableNow ? 'text-emerald-700' : 'text-amber-700'">
                      <span class="h-2.5 w-2.5 rounded-full" [class]="associate.availableNow ? 'bg-emerald-500' : 'bg-amber-500'" aria-hidden="true"></span>
                      {{ associate.availabilityLabel }}
                    </p>
                  }
                  @if (compatibilityScore()) {
                    <p class="mt-2 text-sm font-semibold text-accent">
                      <span class="compatibility-score-shine">{{ compatibilityScore() }}% compatible</span>
                      @if (canSeeReasons()) {
                        <span class="font-medium text-muted-foreground"> · {{ compatibilityReasons() }}</span>
                      }
                    </p>
                  }
                </div>
              </div>
              @if (favoriteTarget(); as target) {
                <app-favorite-button class="absolute right-4 top-4 sm:right-6 sm:top-6" [listingId]="target.id" [kind]="target.kind" [label]="associate.displayName" />
              }
            </header>

            <ng-container [ngTemplateOutlet]="associateBody" [ngTemplateOutletContext]="{ $implicit: associate }" />
          } @else if (isProjectProfile()) {
            @if (publicProfile(); as project) {
            <!-- Fiche d'un projet (maquettes de décembre 2026) : le projet, où il en est, l'équipe et la partie confidentielle à gauche ;
                 à droite le rôle recherché (carte unique) ou les rôles ouverts (accordéon). Rien n'est affiché qui n'a pas été renseigné. -->
            <header class="relative rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-7">
              <div class="flex items-start gap-4 pr-12">
                <app-sector-icon [sector]="project.sector" [logo]="project.logoUrl" />
                <div class="min-w-0">
                  <h1 class="flex items-center gap-2 text-2xl font-bold text-primary sm:text-4xl">
                    {{ project.displayName }}
                    @if (isVerified()) {
                      <svg class="flex-shrink-0" width="24" height="24" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Porteur de projet vérifié"><title>Porteur de projet vérifié par Foundeel</title><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>
                    }
                  </h1>
                  @if (projectDetails()?.tagline) {
                    <p class="mt-1 text-lg text-foreground/85">{{ projectDetails()?.tagline }}</p>
                  }
                  @if (projectMeta()) {
                    <p class="mt-2 text-sm font-semibold text-muted-foreground">{{ projectMeta() }}</p>
                  }
                  @if (project.featured || project.ndaRequired) {
                    <ul class="mt-3 flex flex-wrap gap-1.5" aria-label="Particularités du projet">
                      @if (project.featured) {
                        <li class="inline-flex items-center rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-white">En vedette</li>
                      }
                      @if (project.ndaRequired) {
                        <li class="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs font-semibold text-foreground/85"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>NDA</li>
                      }
                    </ul>
                  }
                @if (compatibilityScore()) {
                  <p class="mt-3 text-sm font-semibold text-accent">
                    <span class="compatibility-score-shine">{{ compatibilityScore() }}% compatible</span>
                    @if (canSeeReasons()) {
                      <span class="font-medium text-muted-foreground"> · {{ compatibilityReasons() }}</span>
                    }
                  </p>
                }
                </div>
              </div>
              @if (favoriteTarget(); as target) {
                <app-favorite-button class="absolute right-4 top-4 sm:right-6 sm:top-6" [listingId]="target.id" [kind]="target.kind" [label]="project.displayName" />
              }
            </header>

            <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
              <div class="space-y-6">
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="project-about">
                  <h2 id="project-about" class="text-xl font-bold text-primary sm:text-2xl">Le projet</h2>
                  <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ project.about || project.bio || 'Le porteur n’a pas encore décrit son projet' }}</p>
                  @if (projectProgressList().length > 0) {
                    <div class="mt-6 border-t border-border pt-6">
                      <h3 class="text-lg font-bold text-primary">Où nous en sommes</h3>
                      <ul class="mt-3 space-y-2">
                        @for (item of projectProgressList(); track item) {
                          <li class="flex items-start gap-2.5 leading-relaxed text-foreground/85">
                            <span class="mt-2.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-accent" aria-hidden="true"></span>{{ item }}
                          </li>
                        }
                      </ul>
                    </div>
                  } @else {
                  @if (projectProgress(); as progress) {
                    <div class="mt-6 border-t border-border pt-6">
                      <h3 id="progress-title" class="mb-4 text-lg font-bold text-primary">Avancement</h3>
                      <ol class="flex items-start" aria-labelledby="progress-title">
                        @for (step of progress; track step.label; let last = $last) {
                          <li class="flex flex-1 items-start" [class.flex-none]="last">
                            <span class="flex w-20 flex-col items-center text-center sm:w-24">
                              <span class="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold"
                                    [class]="step.state === 'done' ? 'bg-accent text-white' : step.state === 'current' ? 'bg-white text-accent ring-2 ring-accent' : 'bg-white text-muted-foreground ring-1 ring-border'">
                                {{ step.state === 'done' ? '✓' : '' }}
                              </span>
                              <span class="mt-2 text-sm" [class]="step.state === 'current' ? 'font-semibold text-accent' : 'text-muted-foreground'">{{ step.label }}<span class="sr-only">{{ step.state === 'done' ? ' : franchie' : step.state === 'current' ? ' : étape actuelle' : ' : à venir' }}</span></span>
                            </span>
                            @if (!last) {
                              <span class="mt-4 h-0.5 flex-1" [class]="step.state === 'done' ? 'bg-accent' : 'bg-border'" aria-hidden="true"></span>
                            }
                          </li>
                        }
                      </ol>
                    </div>
                  }
                  }
                </section>

                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="project-team">
                  <h2 id="project-team" class="text-xl font-bold text-primary sm:text-2xl">{{ hasProjectTeam() ? 'L’équipe' : 'Le porteur du projet' }}</h2>
                  @if (projectOwnerShort()) {
                    <div class="mt-4 flex items-start gap-4">
                      <span class="relative flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary font-semibold text-white" aria-hidden="true">
                        {{ projectOwnerInitials() }}
                        @if (project.photoURL) {
                          <img [src]="project.photoURL" alt="" class="absolute inset-0 h-full w-full object-cover">
                        }
                      </span>
                      <div class="min-w-0">
                        <p class="text-lg font-semibold text-primary">{{ projectOwnerShort() }}</p>
                        <p class="text-sm text-muted-foreground">Porteur du projet</p>
                        @if (project.experienceSummary) {
                          <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ project.experienceSummary }}</p>
                        }
                      </div>
                    </div>
                  }
                  @if (projectDetails()?.team) {
                    <p class="mt-4 whitespace-pre-line leading-relaxed text-foreground/85">{{ projectDetails()?.team }}</p>
                  }
                  @if (projectDetails()?.teamSkills?.length) {
                    <h3 class="mt-5 text-sm font-semibold text-accent">Déjà dans l'équipe</h3>
                    <ul class="mt-2 flex flex-wrap gap-2">
                      @for (skill of projectDetails()?.teamSkills; track skill) {
                        <li class="rounded-lg bg-secondary px-3 py-1.5 text-sm font-medium text-foreground">{{ skill }}</li>
                      }
                    </ul>
                  }
                  @if (projectDetails()?.motivation) {
                    <h3 class="mt-5 text-sm font-semibold text-accent">Pourquoi ce projet</h3>
                    <p class="mt-1 whitespace-pre-line leading-relaxed text-foreground/85">{{ projectDetails()?.motivation }}</p>
                  }
                </section>

                <section class="rounded-2xl border border-primary/15 bg-white p-6 sm:p-7" aria-live="polite" aria-labelledby="project-confidential">
                  <div class="mb-1 flex flex-wrap items-center gap-2">
                    <svg class="text-primary" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="3" y="11" width="18" height="11" rx="2"/>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    </svg>
                    <h2 id="project-confidential" class="text-xl font-bold text-primary sm:text-2xl">Pour aller plus loin</h2>
                    @if (publicProfile()?.ndaRequired) {
                      <span class="rounded-full bg-primary px-2.5 py-0.5 text-sm font-semibold text-white">NDA requis</span>
                    }
                  </div>
                  <p class="mb-4 text-sm text-muted-foreground">Présentation détaillée partagée sur autorisation du porteur</p>
                    @switch (accessState()) {
                      @case ('approved') {
                        @if (publicProfile()?.ndaRequired && !myRequest()?.ndaAcceptedAt) {
                          <p class="mb-4 text-sm leading-relaxed text-foreground/80">
                            Le porteur de ce projet vous ouvre sa partie confidentielle. Acceptez d’abord son engagement de confidentialité pour la lire
                          </p>
                          <button type="button" (click)="startAccessRequest()" [disabled]="isRequestingAccess()" class="flex w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-70 text-sm">
                            Lire l'engagement et accéder au projet
                          </button>
                        } @else if (confidentialDetails()) {
                          <p class="whitespace-pre-line text-sm leading-relaxed text-foreground/85">{{ confidentialDetails() }}</p>
                        } @else {
                          <p class="text-sm text-muted-foreground">Le porteur n'a pas encore rempli cette partie</p>
                        }
                        @if (myRequest()?.ndaAcceptedAt) {
                          <button type="button" (click)="downloadMyNda()" class="mt-4 text-sm font-semibold text-accent hover:underline">
                            Télécharger mon engagement de confidentialité
                          </button>
                        }
                      }
                      @case ('pending') {
                        <p class="text-sm leading-relaxed text-foreground/80">
                          Demande envoyée le {{ formatDate(myRequest()!.createdAt) }}. Le porteur de projet vous répondra depuis son espace
                        </p>
                      }
                      @default {
                        @if (!publicProfile()?.hasConfidential) {
                          <p class="text-sm text-muted-foreground">Le porteur n'a pas encore ajouté de partie confidentielle à ce projet</p>
                        } @else {
                          <!-- La demande se fait dans la conversation avec le porteur (engagement compris s'il est exigé). -->
                          <p class="text-sm leading-relaxed text-foreground/80">
                            @if (accessState() === 'refused') {
                              Le porteur n'a pas donné suite à votre précédente demande. Vous pouvez la renouveler dans votre conversation avec lui
                            } @else if (publicProfile()?.ndaRequired) {
                              Détails confidentiels : demandez-les au porteur dans la conversation, après avoir accepté son engagement de confidentialité
                            } @else {
                              Détails confidentiels : demandez-les au porteur dans la conversation
                            }
                          </p>
                          @if (!isOwnProfile()) {
                            <button type="button" (click)="openConversation()" class="mt-2 text-sm font-semibold text-accent hover:underline">
                              Échanger sur le projet <span aria-hidden="true">→</span>
                            </button>
                          }
                        }
                      }
                    }

                    @if (accessMessage()) {
                      <p class="mt-3 text-sm text-destructive" role="alert">{{ accessMessage() }}</p>
                    }
                </section>
              </div>

              <div class="space-y-4">
                @if (projectRolesView().length > 1) {
                  <aside class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="project-roles">
                    <h2 id="project-roles" class="text-xl font-bold text-primary">Les associés recherchés</h2>
                    <p class="mt-1 text-sm font-semibold text-accent">{{ projectRolesView().length }} rôles ouverts</p>
                    <ul class="mt-4 space-y-3">
                      @for (role of projectRolesView(); track i; let i = $index) {
                        <li class="rounded-xl border" [class]="openRole() === i ? 'border-accent/40 bg-accent/[0.03]' : 'border-border'">
                          <button type="button" (click)="toggleRole(i)" [attr.aria-expanded]="openRole() === i" [attr.aria-controls]="'project-role-' + i"
                                  class="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left">
                            <span class="min-w-0">
                              <span class="block font-semibold text-primary">{{ role.role }}</span>
                              @if (role.skills.length) {
                                <span class="mt-0.5 block text-sm text-muted-foreground">{{ role.skills.join(' · ') }}</span>
                              }
                              @if (openRole() !== i && roleCommitment(role)) {
                                <span class="mt-0.5 block text-sm text-foreground/75">{{ roleCommitment(role) }}</span>
                              }
                            </span>
                            <svg class="mt-1 flex-shrink-0 text-muted-foreground transition-transform" [class.rotate-180]="openRole() === i" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                          </button>
                          @if (openRole() === i) {
                            <div [id]="'project-role-' + i" class="border-t border-border px-4 pb-4 pt-3">
                              @if (role.responsibilities) {
                                <p class="text-sm leading-relaxed text-foreground/85">{{ role.responsibilities }}</p>
                              }
                              <dl class="mt-4 divide-y divide-border rounded-xl border border-border">
                            @for (row of roleRows(role); track row.label) {
                              <div class="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
                                <dt class="text-muted-foreground">{{ row.label }}</dt>
                                <dd class="text-right font-semibold text-primary">{{ row.value }}</dd>
                              </div>
                            }
                          </dl>
                              <button type="button" (click)="openConversation()" class="mt-4 flex w-full items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                                Échanger sur ce rôle
                              </button>
                            </div>
                          }
                        </li>
                      }
                    </ul>
                  </aside>
                } @else {
                  @for (role of projectRolesView(); track role.role) {
                    <aside class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="project-role">
                      <span class="inline-flex rounded-full bg-accent/10 px-2.5 py-0.5 text-sm font-semibold uppercase tracking-wide text-accent">Associé recherché</span>
                      <h2 id="project-role" class="mt-3 text-xl font-bold text-primary sm:text-2xl">{{ role.role }}</h2>
                      @if (role.skills.length) {
                        <ul class="mt-3 flex flex-wrap gap-2" aria-label="Compétences recherchées">
                          @for (skill of role.skills; track skill) {
                            <li class="rounded-lg bg-secondary px-3 py-1.5 text-sm font-medium text-foreground">{{ skill }}</li>
                          }
                        </ul>
                      }
                      @if (role.responsibilities) {
                        <p class="mt-4 leading-relaxed text-foreground/85">{{ role.responsibilities }}</p>
                      }
                      @if (roleRows(role).length) {
                        <dl class="mt-4 divide-y divide-border rounded-xl border border-border">
                            @for (row of roleRows(role); track row.label) {
                              <div class="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
                                <dt class="text-muted-foreground">{{ row.label }}</dt>
                                <dd class="text-right font-semibold text-primary">{{ row.value }}</dd>
                              </div>
                            }
                          </dl>
                      }
                      <button type="button" (click)="openConversation()" class="mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                        Échanger sur le projet
                      </button>
                      <p class="mt-2 text-center text-sm text-muted-foreground">{{ role.role === investorRole ? 'Présentez-vous' : 'Présentez vos compétences' }}{{ projectOwnerFirst() ? ' à ' + projectOwnerFirst() : ' au porteur' }}</p>
                    </aside>
                  }
                }

                @if (matchReasons().length > 0) {
                  <div class="rounded-2xl border border-accent/15 bg-accent/5 p-5">
                    <div class="mb-3 text-sm font-semibold text-accent">Pourquoi ça matche</div>
                    <ul class="space-y-2">
                      @for (reason of matchReasons(); track reason) {
                        <li class="flex items-start gap-2 text-sm font-semibold text-primary">
                          <span class="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" aria-hidden="true"></span>{{ reason }}
                        </li>
                      }
                    </ul>
                  </div>
                }


                @if (project.openToEquity) {
                  <div class="rounded-2xl border border-accent/20 bg-accent/[0.04] p-5">
                    <h3 class="mb-1 font-semibold">Apport financier</h3>
                    <p class="text-sm leading-relaxed text-muted-foreground">
                      Foundeel ne propose pas d'investissement. Les conditions d'entrée au capital se négocient directement entre les parties,
                      avec l'aide d'un professionnel (avocat, expert-comptable)
                    </p>
                  </div>
                }

                <div class="text-right">
                  <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="inline-flex items-center gap-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-destructive hover:underline">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
                    Signaler ce projet
                  </a>
                </div>
              </div>
            </div>
            }
          } @else if (memberProfile()) {
            @if (memberProfile(); as member) {
            <!-- Membre sans profil d'associé ni projet (cédant, repreneur) : visible de ses interlocuteurs seulement.
                 Seulement ce qu'il a renseigné : nom, photo, intitulé, localisation, présentation. -->
            <header class="mx-auto max-w-3xl rounded-[1.125rem] bg-white p-5 ring-1 ring-border sm:p-7">
              <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
                <div class="relative h-24 w-24 flex-shrink-0 sm:h-28 sm:w-28">
                  @if (member.photoURL) {
                    <img [src]="member.photoURL" [alt]="'Photo de ' + member.displayName" class="h-full w-full rounded-2xl object-cover object-[50%_25%]">
                  } @else {
                    <span class="flex h-full w-full items-center justify-center rounded-2xl bg-[#EAF0FF] text-3xl font-semibold text-accent" aria-hidden="true">{{ member.initials }}</span>
                  }
                  @if (isVerified()) {
                    <span class="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full bg-primary" title="Profil vérifié par Foundeel">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Profil vérifié"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    </span>
                  }
                </div>
                <div class="min-w-0 flex-1">
                  <h1 class="text-2xl font-semibold tracking-tight text-primary sm:text-3xl">{{ member.displayName }}</h1>
                  @if (memberTitle()) {
                    <p class="mt-1 text-lg text-foreground/85">{{ memberTitle() }}</p>
                  }
                  @if (member.location) {
                    <p class="mt-2 inline-flex items-center gap-1.5 text-base text-foreground/80"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>{{ member.location }}</p>
                  }
                </div>
                <a routerLink="/messages" [queryParams]="{ conversation: member.id }" class="flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                  Écrire un message
                </a>
              </div>
              @if (member.bio) {
                <div class="mt-6 border-t border-border pt-5">
                  <h2 class="text-lg font-semibold text-primary">Présentation</h2>
                  <p class="mt-2 whitespace-pre-line text-base leading-relaxed text-foreground/85">{{ member.bio }}</p>
                </div>
              }
            </header>
            <div class="mx-auto mt-4 max-w-3xl text-right">
              <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="inline-flex items-center gap-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-destructive hover:underline">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
                Signaler ce profil
              </a>
            </div>
            }
          } @else if (isOwnProfile()) {
            <!-- Mon profil : en-tête compact, puis une carte par rubrique (présentation, recherche de reprise, cession),
                 et l'aperçu de la fiche d'associé. Une rubrique vide devient une invitation, visible par soi seul. -->
            <h1 class="mb-5 text-2xl font-bold text-primary sm:text-4xl">Mon profil</h1>
            <header class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7 !py-5">
              <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                <div class="flex min-w-0 flex-1 items-center gap-4 sm:gap-6">
                  <div class="relative h-16 w-16 flex-shrink-0 sm:h-20 sm:w-20">
                    @if (profilePhotoUrl()) {
                      <img [src]="profilePhotoUrl()" [alt]="'Photo de ' + profileName()" class="h-full w-full rounded-full object-cover object-[50%_25%]">
                    } @else {
                      <span class="flex h-full w-full items-center justify-center rounded-full bg-accent/10 text-xl font-bold text-primary sm:text-2xl" aria-hidden="true">{{ profileInitials() }}</span>
                    }
                    @if (isVerified()) {
                      <span class="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary" title="Profil vérifié par Foundeel">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Profil vérifié"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                      </span>
                    }
                  </div>
                  <div class="hidden h-14 w-px bg-border sm:block" aria-hidden="true"></div>
                  <div class="min-w-0">
                    <p class="truncate text-xl font-bold text-primary sm:text-2xl">{{ profileName() }}</p>
                    @if (ownTitle()) {
                      <p class="mt-0.5 text-foreground/85">{{ ownTitle() }}</p>
                    }
                    @if (currentUser()?.location || ownRoles()) {
                      <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                        @if (currentUser()?.location) {
                          <span class="inline-flex items-center gap-1.5 text-foreground/80">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>{{ currentUser()?.location }}
                          </span>
                          @if (ownRoles()) {<span class="text-border" aria-hidden="true">●</span>}
                        }
                        @if (ownRoles()) {<span>{{ ownRoles() }}</span>}
                      </p>
                    }
                  </div>
                </div>
                <a routerLink="/profil/modifier" class="inline-flex items-center justify-center whitespace-nowrap rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm">Modifier mon profil</a>
              </div>
            </header>

            <div class="mt-5 grid gap-5 md:grid-cols-2">
              <section class="flex flex-col rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="own-about">
                <h2 id="own-about" class="text-xl font-bold text-primary">À propos</h2>
                @if (currentUser()?.bio?.trim()) {
                  <p class="mt-3 whitespace-pre-line leading-relaxed text-foreground/85">{{ currentUser()?.bio }}</p>
                } @else {
                  <p class="mt-3 text-muted-foreground">{{ currentUser()?.profileType === 'pro' ? 'Quelques mots sur votre parcours et votre cabinet' : 'Quelques mots sur votre parcours et votre projet' }}</p>
                  <a routerLink="/profil/modifier" class="mt-4 inline-flex items-center gap-1.5 font-semibold text-accent hover:underline">Ajouter une présentation <span aria-hidden="true">→</span></a>
                }
                @if (socialLinks().length > 0) {
                  <ul class="mt-auto space-y-2 pt-5">
                    @for (link of socialLinks(); track link.label) {
                      <li>
                        <a [href]="link.url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 font-semibold text-accent hover:underline">
                          @if (link.label === 'LinkedIn') {
                            <span class="flex h-6 w-6 items-center justify-center rounded bg-[#0A66C2] text-xs font-bold text-white" aria-hidden="true">in</span>
                          }
                          Voir mon {{ link.label === 'Site / portfolio' ? 'site' : 'profil ' + link.label }}
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
                        </a>
                      </li>
                    }
                  </ul>
                }
              </section>

              @if (currentUser()?.profileType === 'pro') {
                <!-- Compte pro : aperçu de sa fiche d'annuaire, rien d'affiché qui n'a pas été renseigné. -->
                <section class="flex flex-col rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="own-pro">
                  <div class="flex items-start justify-between gap-3">
                    <h2 id="own-pro" class="text-xl font-bold text-primary">Ma fiche dans l’annuaire</h2>
                    <span class="flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold" [class]="proListed() ? 'bg-emerald-50 text-emerald-700' : 'bg-secondary text-muted-foreground'">{{ proListed() ? 'Visible' : 'À activer' }}</span>
                  </div>
                  @if (ownProRows().length > 0) {
                    <dl class="mt-3 divide-y divide-border">
                      @for (row of ownProRows(); track row.label) {
                        <div class="grid grid-cols-[9rem_1fr] gap-3 py-3 sm:grid-cols-[11rem_1fr]">
                          <dt class="text-sm text-muted-foreground">{{ row.label }}</dt>
                          <dd class="text-sm font-medium text-primary">{{ row.value }}</dd>
                        </div>
                      }
                    </dl>
                  } @else {
                    <p class="mt-3 text-muted-foreground">Votre accroche, vos domaines d’intervention et les projets que vous accompagnez</p>
                  }
                  <div class="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-5">
                    <a routerLink="/profil/modifier" class="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline">Compléter ma fiche <span aria-hidden="true">→</span></a>
                    @if (proListed()) {
                      <a [routerLink]="['/pros', currentUser()?.uid]" class="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline">Voir ma fiche</a>
                    } @else {
                      <a routerLink="/abonnement" class="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline">Apparaître dans l’annuaire</a>
                    }
                  </div>
                </section>
              }

              @if (ownRepriseRows(); as rows) {
                <section class="flex flex-col rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="own-reprise">
                  <div class="flex items-start justify-between gap-3">
                    <h2 id="own-reprise" class="text-xl font-bold text-primary">Ma recherche de reprise</h2>
                    @if (rows.length > 0) {
                      <a routerLink="/profil/modifier" class="rounded-lg p-1 text-primary transition-colors hover:bg-secondary" aria-label="Modifier ma recherche de reprise">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                      </a>
                    }
                  </div>
                  @if (rows.length > 0) {
                    <dl class="mt-3 divide-y divide-border">
                      @for (row of rows; track row.label) {
                        <div class="grid grid-cols-[9rem_1fr] gap-3 py-3 sm:grid-cols-[11rem_1fr]">
                          <dt class="text-muted-foreground">{{ row.label }}</dt>
                          <dd class="text-foreground">{{ row.value }}</dd>
                        </div>
                      }
                    </dl>
                  } @else {
                    <p class="mt-3 text-muted-foreground">Précisez le secteur, le budget et la zone recherchés</p>
                    <a routerLink="/profil/modifier" class="mt-4 inline-flex self-start rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Définir ma recherche</a>
                  }
                </section>
              }

              @if (ownSeller()) {
                <section class="flex flex-col rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="own-cession">
                  <h2 id="own-cession" class="text-xl font-semibold text-primary">Ma cession</h2>
                  @if (ownListings().length > 0) {
                    <ul class="mt-3 divide-y divide-border border-b border-border">
                      @for (item of ownListings(); track item.listing.id) {
                        <li class="flex flex-wrap items-center justify-between gap-3 py-3">
                          <div class="min-w-0">
                            <p class="font-semibold text-foreground">{{ item.listing.title || item.listing.sector }}</p>
                            @if (item.listing.title && item.listing.title !== item.listing.sector && item.listing.title !== item.listing.sector + ', ' + item.listing.region) {
                              <p class="text-sm text-muted-foreground">{{ item.listing.sector }}@if (item.listing.region) {<span aria-hidden="true"> · </span>{{ item.listing.region }}}</p>
                            }
                          </div>
                          <span class="rounded-full px-3 py-1 text-sm font-semibold" [class]="item.state.css">{{ item.state.label }}</span>
                        </li>
                      }
                    </ul>
                    <a routerLink="/ma/mes-annonces" class="mt-4 inline-flex items-center gap-1.5 font-semibold text-accent hover:underline">Gérer mes annonces <span aria-hidden="true">→</span></a>
                  } @else {
                    <p class="mt-3 text-muted-foreground">Déposez votre annonce : elle reste anonyme et la publication est gratuite</p>
                    <a routerLink="/ma/deposer" class="mt-4 inline-flex self-start rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Déposer une annonce</a>
                  }
                </section>
              }
            </div>

            @if (ownProfileTabs().associe) {
              @if (associateView(); as associate) {
                <section class="mt-8" aria-labelledby="own-associe">
                  <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 id="own-associe" class="text-xl font-bold text-primary">Mon profil d’associé</h2>
                    <a routerLink="/profil/associe" class="font-semibold text-accent hover:underline">Modifier <span aria-hidden="true">→</span></a>
                  </div>
                  <p class="mb-4 rounded-xl border border-accent/20 bg-accent/5 px-4 py-3 text-sm font-semibold text-accent">
                    Aperçu : c’est ainsi que les porteurs de projet voient votre fiche d’associé
                  </p>
                  <ng-container [ngTemplateOutlet]="associateBody" [ngTemplateOutletContext]="{ $implicit: associate }" />
                </section>
              }
            }

            @if (ownInvitations()) {
              <p class="mt-5 text-sm text-muted-foreground">Ces invitations sont visibles uniquement par vous</p>
            }
          }
        </div>
      </div>
    }

    <!-- Corps de la fiche d'associé : fiche d'un autre membre, ou aperçu de la mienne (onglet « Profil d'associé »). -->
    <ng-template #associateBody let-associate>
            <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
              <div class="space-y-6">
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="associate-brings">
                  <h2 id="associate-brings" class="text-xl font-bold text-primary sm:text-2xl">Ce que je peux apporter</h2>
                  <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ associate.about || associate.bio || (isOwnProfile() ? 'Pas encore de présentation : ajoutez-la dans Mon profil d’associé' : 'Cet associé n’a pas encore rédigé sa présentation') }}</p>
                  @if (associate.skills.length > 0) {
                    <div class="mt-6 border-t border-border pt-6">
                      <h3 class="text-lg font-bold text-primary">Compétences</h3>
                      <ul class="mt-3 flex flex-wrap gap-2">
                        @for (skill of associate.skills; track skill) {
                          <li class="rounded-lg bg-secondary px-4 py-2 font-medium text-foreground">{{ skill }}</li>
                        }
                      </ul>
                    </div>
                  }
                  @if (investorBadge()) {
                    <!-- Associé investisseur : son apport, sans montant, à la place des compétences exigées des autres. -->
                    <div class="mt-6 border-t border-border pt-6">
                      <h3 class="text-lg font-bold text-primary">Apport financier</h3>
                      <p class="mt-3 inline-flex rounded-lg bg-secondary px-4 py-2 font-medium text-foreground">{{ investorBadge() }}</p>
                      <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
                        Foundeel ne propose pas d'investissement et ne reçoit aucun fonds. Les conditions se négocient directement entre les parties, avec l'aide d'un professionnel (avocat, expert-comptable)
                      </p>
                    </div>
                  }
                </section>

                @if (wantedRows().length > 0 || associate.associateDetails?.wantedProject) {
                  <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="associate-wanted">
                    <h2 id="associate-wanted" class="text-xl font-bold text-primary sm:text-2xl">Le projet que je souhaite rejoindre</h2>
                    @if (associate.associateDetails?.wantedProject) {
                      <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ associate.associateDetails?.wantedProject }}</p>
                    }
                    @if (wantedRows().length > 0) {
                      <dl class="divide-y divide-border" [ngClass]="associate.associateDetails?.wantedProject ? 'mt-5 border-t border-border' : 'mt-2'">
                        @for (row of wantedRows(); track row.label) {
                          <div class="grid grid-cols-[1.75rem_1fr] items-start gap-x-3 gap-y-1 py-4 sm:grid-cols-[1.75rem_11rem_1fr]">
                            <span class="mt-0.5 text-foreground/70" aria-hidden="true">
                              @switch (row.icon) {
                                @case ('sectors') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 10 5-10 5L2 7z"/><path d="m2 12 10 5 10-5M2 17l10 5 10-5"/></svg> }
                                @case ('role') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg> }
                                @default { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg> }
                              }
                            </span>
                            <dt class="font-semibold text-foreground">{{ row.label }}</dt>
                            <dd class="col-start-2 text-foreground/80 sm:col-start-3">{{ row.value }}</dd>
                          </div>
                        }
                      </dl>
                    }
                  </section>
                }
              </div>

              <div class="space-y-4">
                <aside class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-7" aria-labelledby="associate-contact">
                  @if (isOwnProfile()) {
                    <h2 id="associate-contact" class="text-xl font-bold text-primary sm:text-2xl">Votre fiche</h2>
                    @if (ownInSearch()) {
                      <p class="mt-2 inline-flex items-center gap-2 font-semibold text-emerald-700"><span class="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true"></span>Visible dans la recherche</p>
                    } @else {
                      <p class="mt-2 text-muted-foreground">{{ ownHiddenReason() }}</p>
                    }
                    <a routerLink="/profil/associe" class="mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      Modifier ma fiche d’associé
                    </a>
                    <a routerLink="/profil/modifier" class="mt-3 block text-center text-sm font-semibold text-accent hover:underline">Modifier mon profil général</a>
                  } @else {
                    <h2 id="associate-contact" class="text-xl font-bold text-primary sm:text-2xl">Construisons la suite ensemble</h2>
                    <p class="mt-2 text-muted-foreground">Votre projet correspond à son profil ? Présentez-lui votre idée</p>
                    <button type="button" (click)="openConversation()" class="mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                      Envoyer un message
                    </button>
                  }

                  @if (practicalRows().length > 0) {
                    <div class="mt-6 border-t border-border pt-5">
                      <h3 class="text-lg font-bold text-primary">En pratique</h3>
                      <dl class="mt-2 divide-y divide-border">
                        @for (row of practicalRows(); track row.label) {
                          <div class="grid grid-cols-[1.75rem_1fr] items-start gap-x-3 py-3.5 sm:grid-cols-[1.75rem_8.75rem_1fr]">
                            <span class="mt-0.5 text-foreground/70" aria-hidden="true">
                              @switch (row.icon) {
                                @case ('calendar') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg> }
                                @case ('pin') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg> }
                                @case ('laptop') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg> }
                                @default { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M16.71 13.88l.7.71-2.82 2.82"/></svg> }
                              }
                            </span>
                            <dt class="font-semibold text-foreground">{{ row.label }}</dt>
                            <dd class="col-start-2 text-foreground/80 sm:col-start-3">{{ row.value }}</dd>
                          </div>
                        }
                      </dl>
                    </div>
                  }
                </aside>

                @if (matchReasons().length > 0) {
                  <div class="rounded-2xl border border-accent/15 bg-accent/5 p-5">
                    <div class="mb-3 text-sm font-semibold text-accent">Pourquoi ça matche</div>
                    <ul class="space-y-2">
                      @for (reason of matchReasons(); track reason) {
                        <li class="flex items-start gap-2 text-sm font-semibold text-primary">
                          <span class="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" aria-hidden="true"></span>{{ reason }}
                        </li>
                      }
                    </ul>
                  </div>
                }

                @if (canInvite()) {
                  <div class="rounded-2xl border border-primary/15 bg-white p-6" aria-live="polite">
                    <h3 class="mb-3 text-lg font-semibold">Votre projet</h3>
                    @if (invited()) {
                      <p class="text-sm leading-relaxed text-emerald-800">
                        La partie confidentielle de votre projet est ouverte à cet associé{{ myProjectNda() ? ', après acceptation de l’engagement de confidentialité' : '' }}
                      </p>
                      <a routerLink="/mon-projet" class="mt-3 inline-block text-sm font-semibold text-accent hover:underline">Gérer les accès à mon projet</a>
                    } @else {
                      <p class="mb-4 text-sm leading-relaxed text-foreground/80">
                        Ce profil vous intéresse ? Ouvrez-lui la partie confidentielle de votre projet{{ myProjectNda() ? ' : il devra d’abord accepter votre engagement de confidentialité' : '' }}. Il en est prévenu, et vous pouvez retirer l’accès à tout moment.
                      </p>
                      <button type="button" (click)="inviteToProject()" [disabled]="inviting()" class="w-full rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-70 text-sm">
                        {{ inviting() ? 'Envoi…' : 'Ouvrir mon projet à cet associé' }}
                      </button>
                    }
                    @if (inviteMessage()) {
                      <p class="mt-3 text-sm text-destructive" role="alert">{{ inviteMessage() }}</p>
                    }
                  </div>
                }

                @if (!isOwnProfile()) {
                  <div class="text-right">
                    <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="inline-flex items-center gap-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-destructive hover:underline">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
                      Signaler ce profil
                    </a>
                  </div>
                }
              </div>
            </div>
    </ng-template>

    <dialog
      #ndaDialog
      class="m-auto w-[calc(100%_-_2rem)] max-w-2xl rounded-2xl border-0 bg-white p-0 shadow-2xl backdrop:bg-black/40"
      aria-labelledby="nda-title"
      (close)="ndaModalOpen.set(false)"
      (click)="onNdaDialogClick($event)"
    >
      @if (ndaModalOpen()) {
        <div class="flex max-h-[85vh] flex-col">
          <div class="border-b border-border px-6 py-5">
            <h2 id="nda-title" class="text-xl font-semibold text-primary">Engagement de confidentialité</h2>
            <p class="mt-1 text-sm text-muted-foreground">
              Le porteur de « {{ publicProfile()?.displayName }} » demande cet engagement avant de partager les détails de son projet
            </p>
          </div>
          <div class="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-foreground/85">
            @for (article of ndaText(); track article.title) {
              <section>
                <h3 class="mb-1 font-semibold text-foreground">{{ article.title }}</h3>
                @for (paragraph of article.paragraphs; track $index) {
                  <p class="mb-2">{{ paragraph }}</p>
                }
              </section>
            }
          </div>
          <div class="border-t border-border px-6 py-5">
            <label class="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" [checked]="ndaChecked()" (change)="ndaChecked.set(!ndaChecked())" class="mt-0.5 h-4 w-4 flex-shrink-0 accent-accent">
              <span>J'ai lu et j'accepte cet engagement de confidentialité (version {{ ndaVersion }})</span>
            </label>
            <p class="mt-2 text-sm text-muted-foreground">
              Votre acceptation est enregistrée comme preuve (nom, date, version du texte, adresse IP). Foundeel n'est pas partie à cet engagement et n'assure pas de conseil juridique
            </p>
            <div class="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" (click)="closeNdaModal()" class="rounded-lg border border-border px-4 py-2 text-sm font-semibold transition-colors hover:border-accent">
                Annuler
              </button>
              <button type="button" (click)="submitAccessRequest(true)" [disabled]="!ndaChecked() || isRequestingAccess()" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50">
                Accepter et envoyer ma demande
              </button>
            </div>
          </div>
        </div>
      }
    </dialog>
    <!-- Mobile : l'action principale reste à portée de pouce, comme sur les fiches d'annonce et de pro. -->
    @if (contactBar(); as bar) {
      <div class="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-border bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <div class="min-w-0">
          <p class="truncate font-semibold text-primary">{{ bar.name }}</p>
          @if (bar.detail) {
            <p class="truncate text-sm text-muted-foreground">{{ bar.detail }}</p>
          }
        </div>
        <button type="button" (click)="openConversation()" class="flex flex-shrink-0 items-center gap-2 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          {{ bar.label }}
        </button>
      </div>
    }
    @if (quotaModalOpen()) {
      <app-quota-limit-modal (closed)="quotaModalOpen.set(false)" />
    }
    @if (gateModal(); as kind) {
      <app-contact-gate-modal [kind]="kind" [returnTo]="'/profil/' + profileId()" [returnName]="publicProfile()?.displayName ?? null" (closed)="gateModal.set(null)" />
    }
  `
  ,
  styles: [`
    .compatibility-score-shine {
      position: relative;
      display: inline-block;
      overflow: hidden;
      isolation: isolate;
    }

    .compatibility-score-shine::after {
      content: '';
      position: absolute;
      inset: -20% auto -20% -45%;
      width: 42%;
      transform: skewX(-20deg);
      background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.95), transparent);
      animation: compatibility-shine 2.8s ease-in-out infinite;
      mix-blend-mode: overlay;
    }

    @keyframes compatibility-shine {
      0%, 42% {
        left: -45%;
      }

      78%, 100% {
        left: 115%;
      }
    }
  `]
})
export class ProfilComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly stats = inject(StatsService);
  private readonly maService = inject(MaService);
  private readonly auth = inject(AuthService);
  private readonly matchingService = inject(MatchingService);
  private readonly projectService = inject(ProjectService);
  private readonly projectAccess = inject(ProjectAccessService);
  private readonly supabase = inject(SupabaseService);
  private readonly messaging = inject(MessagingService);
  private readonly router = inject(Router);
  readonly quotaModalOpen = signal(false);
  readonly gateModal = signal<ContactGateKind | null>(null);

  // Écrire à un associé compte comme nouveau contact pour un porteur en FREE : au-delà de la limite du mois,
  // la fenêtre des offres s'affiche au lieu d'ouvrir la conversation.
  async openConversation(): Promise<void> {
    const id = this.profileId();
    if (!id) {
      return;
    }
    // Projet à finaliser (vers un associé) ou profil d'associé à compléter (vers un porteur) : fenêtre explicative.
    const gate = this.contactGate();
    if (gate) {
      this.gateModal.set(gate.kind);
      return;
    }
    if (this.publicProfile()?.profileType === 'talent' && !(await this.messaging.canOpenNewContact(id))) {
      this.quotaModalOpen.set(true);
      return;
    }
    await this.router.navigate(['/messages'], { queryParams: { conversation: id } });
  }

  // Partie confidentielle d'un projet (voir 2026-10-19-projets-confidentiels-nda.sql).
  readonly ndaVersion = NDA_VERSION;
  readonly myRequest = signal<ProjectAccessRequest | null>(null);
  readonly confidentialDetails = signal<string | null>(null);
  readonly ndaModalOpen = signal(false);
  // <dialog> natif (showModal) : affiché au-dessus de toute la page, Échap et focus gérés par le navigateur.
  @ViewChild('ndaDialog') private readonly ndaDialog?: ElementRef<HTMLDialogElement>;
  readonly ndaChecked = signal(false);
  readonly isRequestingAccess = signal(false);
  readonly accessMessage = signal('');

  readonly loadedPublicProfile = signal<MarketplaceProfile | undefined>(undefined);
  // Profil absent ou masqué par Supabase (rôle non complémentaire, voir 2026-10-12-profils-par-role.sql).
  readonly isUnavailable = signal(false);
  readonly ownProject = signal<EditableProject | null>(null);
  // Porteur de projet qui consulte un associé : invitation à la partie confidentielle de son projet.
  readonly myProject = signal<EditableProject | null>(null);
  readonly myProjectNda = computed(() => this.myProject()?.ndaRequired === true);
  readonly invited = signal(false);
  readonly inviting = signal(false);
  readonly inviteMessage = signal('');

  private readonly routeId = toSignal(
    this.route.params.pipe(map((params: Record<string, string>) => params['id'] ?? '')),
    { initialValue: '' }
  );

  readonly profileId = computed(() => this.routeId());
  readonly currentUser = this.auth.currentUser;
  readonly proListed = computed(() => isActiveUntil(this.currentUser()?.proDirectoryUntil));
  readonly ownProRows = computed(() => {
    const user = this.currentUser();
    const details = user?.profileType === 'pro' ? user.proDetails : undefined;
    if (!details) {
      return [];
    }
    const rows: { label: string; value: string }[] = [];
    const labelOf = <T extends string>(list: ReadonlyArray<{ value: T; label: string }>, values: T[]) => values.map(value => list.find(item => item.value === value)?.label ?? value).join(', ');
    if (details.tagline.trim()) rows.push({ label: 'Accroche', value: details.tagline.trim() });
    if (details.services.length) rows.push({ label: 'Domaines', value: labelOf(PRO_SERVICES, details.services) });
    if (details.clientTypes.length) rows.push({ label: 'Projets', value: labelOf(PRO_CLIENT_TYPES, details.clientTypes) });
    if (details.coverage) rows.push({ label: 'Zone', value: PRO_COVERAGES.find(item => item.value === details.coverage)?.label ?? details.coverage });
    if (details.onSite || details.remote) rows.push({ label: 'Intervention', value: proModesLabel(details) });
    return rows;
  });
  readonly isOwnProfile = computed(() => {
    const uid = this.currentUser()?.uid ?? '';
    return uid !== '' && uid === this.routeId();
  });

  readonly publicProfile = computed(() => this.loadedPublicProfile());
  readonly profileName = computed(() => {
    if (this.isOwnProfile()) {
      return this.currentUser()?.displayName?.trim() || 'Mon profil';
    }

    return this.publicProfile()?.displayName?.trim() || 'Profil introuvable';
  });
  readonly profileInitials = computed(() =>
    this.isOwnProfile() ? this.auth.initials() : (this.publicProfile()?.initials ?? 'GF')
  );
  readonly profilePhotoUrl = computed(() =>
    this.isOwnProfile() ? (this.currentUser()?.photoURL ?? '') : (this.publicProfile()?.photoURL ?? '')
  );
  // Score calculé par core/matching/compatibility.ts ; absent entre deux profils non complémentaires.
  readonly compatibilityScore = computed(() => {
    const profile = this.publicProfile();
    return profile?.matchReasons ? profile.match : null;
  });
  readonly canSeeReasons = computed(() => canSeeMatchReasons(this.auth.plan()));
  readonly compatibilityReasons = computed(() => {
    const reasons = this.publicProfile()?.matchReasons ?? [];
    return reasons.length > 0 ? reasons.join(' · ') : 'Peu de critères en commun pour le moment';
  });
  // Seulement pour un porteur dont le projet a une partie confidentielle : sinon il n'y a rien à ouvrir.
  readonly canInvite = computed(() =>
    !this.isOwnProfile()
    && hasUsage(this.currentUser(), 'projet')
    && this.publicProfile()?.profileType === 'talent'
    && !!this.myProject()?.confidentialDetails?.trim()
  );
  // Ce qu'il manque pour écrire à ce membre (règles de 2026-11-17-visibilite-contact.sql, vérifiées aussi par Supabase).
  readonly contactGate = computed<{ kind: ContactGateKind } | null>(() => {
    const profile = this.publicProfile();
    if (this.isOwnProfile() || !profile) {
      return null;
    }
    if (profile.profileType === 'talent' && !isProjectPresented(this.myProject())) {
      return { kind: 'projet' };
    }
    if (profile.profileType === 'entrepreneur' && !isAssociateProfileComplete(this.currentUser())) {
      return { kind: 'associe' };
    }
    return null;
  });
  // Favori : associé (son profil) ou projet (identifiant du projet ; en mode démo, celui de la fiche).
  readonly favoriteTarget = computed<{ kind: 'associate' | 'project'; id: string } | null>(() => {
    const profile = this.publicProfile();
    if (this.isOwnProfile() || !profile) {
      return null;
    }
    if (profile.profileType === 'talent') {
      return { kind: 'associate', id: profile.id };
    }
    const projectId = profile.projectId ?? (this.supabase.isConfigured ? null : profile.id);
    return profile.profileType === 'entrepreneur' && projectId ? { kind: 'project', id: projectId } : null;
  });
  // Frise d'avancement d'un projet d'après son stade, quand le porteur n'a pas décrit où il en est.
  readonly projectProgress = computed<Array<{ label: string; state: 'done' | 'current' | 'todo' }> | null>(() => {
    const profile = this.isOwnProfile() ? null : this.publicProfile();
    if (profile?.profileType !== 'entrepreneur') {
      return null;
    }
    const stage = (profile.stage ?? '').toLowerCase();
    const legacy: Record<string, number> = { mvp: 1, 'en croissance': 2, 'établi': 3 };
    const index = PROJECT_STAGES.findIndex(option => option.value === stage || option.label.toLowerCase() === stage);
    const position = index >= 0 ? index : legacy[stage] ?? -1;
    if (position < 0) {
      return null;
    }
    return PROJECT_STAGES.map((option, step) => ({
      label: option.label,
      state: step < position ? 'done' as const : step === position ? 'current' as const : 'todo' as const,
    }));
  });
  // Fiche projet : détails renseignés par le porteur (2026-12-16-fiche-projet.sql), absents pour un ancien projet.
  readonly projectDetails = computed(() => (this.isProjectProfile() ? this.publicProfile()?.projectDetails ?? null : null));
  // « Santé numérique · Prototype · Lyon et à distance »
  readonly projectMeta = computed(() => {
    const project = this.isProjectProfile() ? this.publicProfile() : null;
    if (!project) {
      return '';
    }
    const place = projectPlaceLabel(project.location ?? '', this.projectDetails()?.workMode ?? null);
    return [project.sector, project.stage, place].filter(Boolean).join(' · ');
  });
  readonly projectProgressList = computed(() => {
    const details = this.projectDetails();
    return details ? projectProgressItems(details) : [];
  });
  readonly hasProjectTeam = computed(() => !!this.projectDetails()?.team || (this.projectDetails()?.teamSkills.length ?? 0) > 0);
  // Rôles recherchés ; un ancien projet sans rôles détaillés garde ses profils et compétences recherchés en un seul bloc.
  readonly projectRolesView = computed<ProjectRole[]>(() => {
    const project = this.isProjectProfile() ? this.publicProfile() : null;
    if (!project) {
      return [];
    }
    const roles = this.projectDetails()?.roles ?? [];
    if (roles.length > 0) {
      return roles;
    }
    return [{ ...EMPTY_PROJECT_ROLE, role: project.lookingFor.join(' · ') || 'Associé', skills: this.projectSkills() }];
  });
  readonly openRole = signal(0);
  toggleRole(index: number): void {
    this.openRole.set(this.openRole() === index ? -1 : index);
  }
  roleRows(role: ProjectRole): Array<{ label: string; value: string }> {
    return roleConditionRows(role);
  }
  roleCommitment(role: ProjectRole): string {
    return labelIn(PROJECT_COMMITMENTS, role.commitment);
  }
  // Fiche d'un associé vue par un autre membre : une seule page (présentation, compétences, recherche, disponibilité).
  // Mon profil : aperçu de ma fiche d'associé quand j'en ai une (onglet « Profil d'associé »), sinon page générale.
  readonly ownProfileTabs = computed(() => profileTabsFor(this.currentUser(), this.ownProject() !== null));
  private readonly ownPreview = computed<MarketplaceProfile | null>(() => {
    const user = this.currentUser();
    if (!this.isOwnProfile() || !user || !this.ownProfileTabs().associe) {
      return null;
    }
    return {
      id: user.uid,
      profileType: 'talent',
      displayName: user.displayName?.trim() || 'Mon profil',
      title: user.profileTitle?.trim() ?? '',
      location: user.location ?? '',
      stage: '',
      sector: '',
      bio: user.bio ?? '',
      skills: user.skills ?? [],
      match: 0,
      initials: this.auth.initials(),
      photoURL: user.photoURL,
      availableNow: (user.availabilityLabel ?? '').toLowerCase().includes('disponible'),
      availabilityLabel: user.availabilityLabel ?? '',
      lookingFor: user.lookingFor ?? [],
      about: user.bio ?? '',
      projectSummary: '',
      experienceSummary: '',
      quickInfo: [],
      verified: Boolean(user.profileVerifiedAt),
      investmentReadiness: user.investmentReadiness ?? undefined,
      associateDetails: user.associateDetails,
    };
  });
  // Fiche d'associé : celle d'un autre membre, ou l'aperçu de la mienne.
  readonly associateView = computed<MarketplaceProfile | null>(() => {
    if (this.isOwnProfile()) {
      return this.ownPreview();
    }
    const profile = this.publicProfile();
    return profile?.profileType === 'talent' ? profile : null;
  });
  // Apparaître dans la recherche : profil proposé, compétences et photo (2026-12-10-photo-associes.sql).
  readonly ownInSearch = computed(() => offersAssociateProfile(this.currentUser()) && !!this.currentUser()?.photoURL);
  readonly ownHiddenReason = computed(() => {
    const user = this.currentUser();
    if (!user?.associateOfferedAt) {
      return 'Votre profil n’apparaît pas dans la recherche : cochez « Proposer mon profil aux porteurs de projet »';
    }
    if (!bringsSkillOrContribution(user)) {
      return 'Votre profil n’apparaît pas dans la recherche : ajoutez au moins une compétence';
    }
    return 'Votre profil n’apparaît pas dans la recherche : ajoutez une photo';
  });
  // Mon profil : rôles affichés sous le nom (« Repreneur · Cédant »), d'après les objectifs.
  readonly ownRoles = computed(() => usagesOf(this.currentUser()).map(usage => USAGE_SHORT_LABELS[usage]).join(' · '));
  readonly ownSeller = computed(() => hasUsage(this.currentUser(), 'cession') || this.ownListings().length > 0);
  // Au moins une carte vide (invitation à compléter) : la mention « visibles uniquement par vous » s'affiche.
  readonly ownInvitations = computed(() =>
    !this.currentUser()?.bio?.trim()
    || this.ownRepriseRows()?.length === 0
    || (this.ownSeller() && this.ownListings().length === 0)
  );
  readonly ownListings = signal<Array<{ listing: MaListing; state: SellerListingState }>>([]);
  // Recherche de reprise (texte libre de l'inscription ou de Mon profil) ; absente si les valeurs décrivent une société à céder.
  readonly ownRepriseRows = computed<Array<{ label: string; value: string }> | null>(() => {
    const user = this.currentUser();
    if (!user || user.maFieldsPurpose === 'cession' || user.maFieldsPurpose === 'a_confirmer'
      || !(hasUsage(user, 'reprise') || hasRepriseSearch(user))) {
      return null;
    }
    return [
      { label: 'Secteur', value: user.maSector?.trim() ?? '' },
      { label: 'Budget de reprise', value: user.maBudget?.trim() ?? '' },
      { label: 'Zone recherchée', value: user.maRegion?.trim() ?? '' },
    ].filter(row => row.value !== '');
  });
  // Repreneur ou cédant seul : pas d'intitulé (celui créé à l'inscription, « Recherche M&A - … », n'apporte rien).
  readonly ownTitle = computed(() => {
    const user = this.currentUser();
    const title = user?.profileTitle?.trim() ?? '';
    return isBuyerOnly(user, this.ownProject() !== null) || isSellerOnly(user, this.ownProject() !== null) || isAutoMaTitle(title) ? '' : title;
  });
  readonly publicAssociate = computed(() => this.isOwnProfile() ? null : this.associateView());
  private readonly associateDetailsOf = computed(() => this.associateView()?.associateDetails ?? null);
  // Intitulé, suivi du rôle souhaité quand il apporte une information.
  readonly associateSubtitle = computed(() => {
    const title = this.associateView()?.title ?? '';
    const role = associateRoleLabel(this.associateDetailsOf()?.role);
    return role && !title.toLowerCase().includes(role.toLowerCase()) ? `${title} · ${role}` : title;
  });
  readonly remoteLabel = computed(() => {
    const mobility = this.associateDetailsOf()?.mobility;
    return mobility === 'distance' || mobility === 'mixte' ? 'Ouvert au travail à distance' : '';
  });
  readonly wantedRows = computed(() => {
    const details = this.associateDetailsOf();
    const sectors = associateSectorLabels(details?.sectors);
    const role = associateRoleLabel(details?.role);
    const lookingFor = this.associateView()?.lookingFor ?? [];
    return [
      ...(sectors.length > 0 ? [{ icon: 'sectors', label: 'Secteurs recherchés', value: sectors.join(' · ') }] : []),
      ...(role ? [{ icon: 'role', label: 'Rôle souhaité', value: role }] : []),
      ...(isInvestorAssociate(details) && details?.involvement ? [{ icon: 'role', label: 'Implication souhaitée', value: associateInvolvementLabel(details.involvement) }] : []),
      ...(lookingFor.length > 0 ? [{ icon: 'search', label: 'Ce que je recherche', value: lookingFor.join(' · ') }] : []),
    ];
  });
  readonly investorRole = INVESTOR_PROJECT_ROLE;
  readonly investorBadge = computed(() => isInvestorAssociate(this.associateDetailsOf()) ? investmentBadge(this.associateView()?.investmentReadiness ?? 'discuss') : null);
  readonly practicalRows = computed(() => {
    const profile = this.associateView();
    if (!profile) {
      return [];
    }
    const mobility = associateMobilityLabel(profile.associateDetails?.mobility);
    const investment = INVESTMENT_OPTIONS.find(option => option.value === profile.investmentReadiness)?.badge ?? '';
    return [
      ...(profile.availabilityLabel ? [{ icon: 'calendar', label: 'Disponibilité', value: profile.availabilityLabel }] : []),
      ...(profile.location ? [{ icon: 'pin', label: 'Localisation', value: profile.location }] : []),
      ...(mobility ? [{ icon: 'laptop', label: 'Mobilité', value: mobility }] : []),
      ...(investment && !this.investorBadge() ? [{ icon: 'coins', label: 'Apport financier', value: investment }] : []),
    ];
  });
  // Fiche projet : porteur en « Prénom N. » (nom du porteur, sinon l'intitulé « Fondateur · Nom »).
  private readonly projectOwnerName = computed(() => {
    const project = this.isProjectProfile() ? this.publicProfile() : null;
    return project ? (project.ownerName ?? project.title.split('·')[1]?.trim() ?? '') : '';
  });
  readonly projectOwnerShort = computed(() => this.projectOwnerName() ? shortDisplayName(this.projectOwnerName()) : '');
  readonly projectOwnerFirst = computed(() => this.projectOwnerName().split(/\s+/)[0] ?? '');
  readonly projectOwnerInitials = computed(() =>
    this.projectOwnerName().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join(''));
  // Compétences recherchées, sans répéter les profils recherchés.
  readonly projectSkills = computed(() => {
    const project = this.isProjectProfile() ? this.publicProfile() : null;
    const wanted = new Set((project?.lookingFor ?? []).map(item => item.toLowerCase()));
    return (project?.skills ?? []).filter(skill => !wanted.has(skill.toLowerCase()));
  });
  readonly isProjectProfile = computed(() => !this.isOwnProfile() && this.publicProfile()?.profileType === 'entrepreneur');
  // Barre de contact fixée en bas sur mobile : fiche d'un associé ou d'un projet d'un autre membre.
  readonly contactBar = computed<{ name: string; detail: string; label: string } | null>(() => {
    if (this.isUnavailable()) {
      return null;
    }
    const associate = this.publicAssociate();
    if (associate) {
      return { name: associate.displayName, detail: this.associateSubtitle(), label: 'Envoyer un message' };
    }
    const project = this.isProjectProfile() ? this.publicProfile() : null;
    if (!project) {
      return null;
    }
    const roles = this.projectRolesView();
    const detail = roles.length > 1 ? `${roles.length} rôles ouverts` : (roles[0]?.role ? `Recherche : ${roles[0].role}` : '');
    return { name: project.displayName, detail, label: 'Échanger sur le projet' };
  });
  // Cédant, repreneur ou pro hors annuaire (ni associé, ni projet) : fiche simple, pour ses interlocuteurs.
  readonly memberProfile = computed(() => {
    const profile = this.isOwnProfile() ? null : this.publicProfile();
    return profile && profile.profileType !== 'talent' && profile.profileType !== 'entrepreneur' ? profile : null;
  });
  // Intitulé renseigné seulement (le site met sinon le type de compte, qui n'apprend rien).
  readonly memberTitle = computed(() => {
    const title = this.memberProfile()?.title?.trim() ?? '';
    return Object.values(PROFILE_TYPE_LABELS).includes(title) || isAutoMaTitle(title) ? '' : title;
  });
  readonly accessState = computed(() => this.myRequest()?.status ?? 'none');
  private readonly ndaParties = computed(() => ({
    ownerName: this.publicProfile()?.ownerName ?? 'le porteur de projet',
    associateName: this.currentUser()?.displayName ?? 'l’associé',
    projectName: this.publicProfile()?.displayName ?? 'le projet',
  }));
  readonly ndaOptions = computed(() => this.publicProfile()?.ndaOptions ?? DEFAULT_NDA_OPTIONS);
  readonly ndaText = computed(() => ndaArticles(this.ndaParties(), this.ndaOptions()));
  // Badge réel : profil vérifié par un admin (pour un projet, celui de son porteur).
  readonly isVerified = computed(() =>
    this.isOwnProfile() ? Boolean(this.currentUser()?.profileVerifiedAt) : this.publicProfile()?.verified === true
  );
  // Raisons réelles du score (calcul par règles), réservées à l'offre PRO ; rien d'inventé sinon.
  readonly matchReasons = computed(() =>
    this.canSeeReasons() ? (this.publicProfile()?.matchReasons ?? []).slice(0, 4) : []);
  readonly socialLinks = computed(() => {
    if (!this.isOwnProfile()) {
      return [];
    }

    const user = this.currentUser();

    return [
      { label: 'GitHub', url: user?.githubUrl },
      { label: 'LinkedIn', url: user?.linkedinUrl },
      { label: 'Site / portfolio', url: user?.websiteUrl },
    ].filter((link): link is { label: string; url: string } => Boolean(link.url));
  });


  ngOnInit(): void {
    // Un autre profil = une nouvelle page (QueryParamReuseStrategy) : un seul chargement suffit.
    void this.loadProfile();
  }


  private async loadProfile(): Promise<void> {
    await this.auth.ensureSessionReady();
    const profileId = this.routeId();

    if (!profileId) {
      return;
    }

    if (this.isOwnProfile()) {
      this.ownProject.set(await this.projectService.getOwnedProject(profileId));
      if (hasUsage(this.currentUser(), 'cession')) {
        const listings = await this.maService.getMyListings();
        this.ownListings.set(listings.map(listing => ({ listing, state: sellerListingState(listing) })));
      }
      return;
    }

    const profile = await this.matchingService.getMarketplaceProfileById(profileId);
    this.loadedPublicProfile.set(profile);
    this.isUnavailable.set(!profile);

    if (profile?.profileType === 'pro') {
      // Pro de l'annuaire : sa fiche dédiée (/pros/:id), avec le retour vers l'annuaire.
      if (await this.maService.getProDirectoryEntry(profile.id)) {
        await this.router.navigate(['/pros', profile.id], { replaceUrl: true });
        return;
      }
      void this.stats.recordProEvent(profile.id, 'profile');
    }

    if (profile?.profileType === 'entrepreneur') {
      await this.loadAccess(profile.id);
    }

    if (profile?.profileType === 'talent') {
      await this.loadInvitation(profile.id);
    }
  }

  // Porteur de projet sur le profil d'un associé : son projet est-il déjà ouvert à cet associé ?
  private async loadInvitation(talentId: string): Promise<void> {
    const ownerId = this.currentUser()?.uid;
    const project = ownerId ? await this.projectService.getOwnedProject(ownerId) : null;
    this.myProject.set(project);

    if (project) {
      const requests = await this.projectAccess.listForProject(project.id);
      this.invited.set(requests.some(request => request.requesterId === talentId && request.status === 'approved'));
    }
  }

  async inviteToProject(): Promise<void> {
    const talentId = this.publicProfile()?.id;

    if (!talentId || this.inviting()) {
      return;
    }

    this.inviting.set(true);
    this.inviteMessage.set('');

    try {
      const project = this.myProject();
      const result = await this.projectAccess.inviteToProject(talentId, project ? { id: project.id, name: project.name } : null);
      if (result.success) {
        this.invited.set(true);
      } else {
        this.inviteMessage.set(result.message ?? "L'invitation n'a pas pu être envoyée.");
      }
    } finally {
      this.inviting.set(false);
    }
  }

  private async loadAccess(projectId: string): Promise<void> {
    const request = await this.projectAccess.getMyRequest(projectId);
    this.myRequest.set(request);
    this.confidentialDetails.set(request?.status === 'approved' ? await this.projectAccess.getConfidentialDetails(projectId) : null);
  }

  startAccessRequest(): void {
    this.accessMessage.set('');

    if (this.publicProfile()?.ndaRequired) {
      this.ndaChecked.set(false);
      this.ndaModalOpen.set(true);
      this.ndaDialog?.nativeElement.showModal();
      return;
    }

    void this.submitAccessRequest(false);
  }

  closeNdaModal(): void {
    this.ndaDialog?.nativeElement.close();
    this.ndaModalOpen.set(false);
  }

  // Clic sur le fond (hors du contenu) : ferme la fenêtre.
  onNdaDialogClick(event: MouseEvent): void {
    if (event.target === this.ndaDialog?.nativeElement) {
      this.closeNdaModal();
    }
  }

  async submitAccessRequest(acceptNda: boolean): Promise<void> {
    const project = this.publicProfile();

    if (!project || this.isRequestingAccess()) {
      return;
    }

    this.isRequestingAccess.set(true);

    try {
      const result = await this.projectAccess.requestAccess(project.id, acceptNda, project.ndaRequired === true, {
        projectName: project.displayName,
        ownerName: project.ownerName ?? 'Porteur de projet',
        ndaOptions: this.ndaOptions(),
      });

      if (!result.success) {
        this.accessMessage.set(result.message ?? "La demande n'a pas pu être envoyée.");
        return;
      }

      this.closeNdaModal();
      await this.loadAccess(project.id);
    } finally {
      this.isRequestingAccess.set(false);
    }
  }

  downloadMyNda(): void {
    const request = this.myRequest();

    if (!request?.ndaAcceptedAt || !request.ndaVersion) {
      return;
    }

    const content = ndaProofDocument(
      { ownerName: request.ownerName, associateName: request.requesterName, projectName: request.projectName },
      { version: request.ndaVersion, acceptedAt: request.ndaAcceptedAt, ip: request.ndaIp, userAgent: request.ndaUserAgent, options: request.ndaOptions }
    );
    downloadTextFile('engagement-de-confidentialite.txt', content);
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
}
