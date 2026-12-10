import { MaService } from '../../core/services/ma.service';
import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { MarketplaceProfile } from '../../core/data/mock-platform.data';
import { associateMobilityLabel, associateRoleLabel, associateSectorLabels } from '../../core/config/associate-details';
import { INVESTMENT_OPTIONS, shortDisplayName, canSeeMatchReasons, hasUsage, investmentBadge, isAssociateProfileComplete, isProjectPresented, usageSummary } from '../../core/models/user.model';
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
  imports: [NgClass, RouterLink, FavoriteButtonComponent, QuotaLimitModalComponent, ContactGateModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isUnavailable()) {
      <div class="flex min-h-screen items-center justify-center bg-secondary px-4 pt-20">
        <div class="max-w-md rounded-2xl bg-white shadow-lg ring-1 ring-border p-8 text-center" role="alert">
          <h1 class="mb-3 text-2xl font-semibold text-primary">Ce profil n'est pas accessible</h1>
          <p class="mb-6 text-sm leading-relaxed text-muted-foreground">
            Il n'existe pas, ou il n'est plus visible : son auteur l'a peut-être retiré de la recherche ou passé en brouillon
          </p>
          <a routerLink="/dashboard" class="inline-block rounded-lg bg-primary px-6 py-3 font-semibold text-white hover:bg-primary/90">Retour au tableau de bord</a>
        </div>
      </div>
    } @else {
      <div class="min-h-screen bg-secondary pt-20 sm:pt-24">
        <div class="relative z-10 mx-auto max-w-[78rem] px-4 pb-12 sm:px-6 lg:px-8">
          @if (!isOwnProfile()) {
            <a routerLink="/recherche" class="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">
              <span aria-hidden="true">←</span> Retour aux résultats
            </a>
          }
          @if (isAssociateProfile() && publicProfile(); as associate) {
            <!-- Fiche d'un associé : en-tête, ce qu'il apporte, le projet qu'il souhaite rejoindre, contact et repères pratiques. -->
            <header class="relative rounded-2xl bg-white p-5 shadow-lg ring-1 ring-border sm:p-7">
              <div class="flex flex-col gap-5 pr-12 sm:flex-row sm:items-center sm:gap-7">
                <div class="relative h-28 w-28 flex-shrink-0 sm:h-36 sm:w-36">
                  @if (associate.photoURL) {
                    <img [src]="associate.photoURL" [alt]="'Photo de ' + associate.displayName" class="h-full w-full rounded-2xl object-cover object-[50%_25%]">
                  } @else {
                    <span class="flex h-full w-full items-center justify-center rounded-2xl bg-primary text-4xl font-semibold text-white" aria-hidden="true">{{ associate.initials }}</span>
                  }
                  @if (isVerified()) {
                    <span class="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full bg-primary" title="Profil vérifié par GoFounders">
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
                  @if (compatibilityScore() !== null) {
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

            <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
              <div class="space-y-6">
                <section class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-7" aria-labelledby="associate-brings">
                  <h2 id="associate-brings" class="text-xl font-bold text-primary sm:text-2xl">Ce que je peux apporter</h2>
                  <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ associate.about || associate.bio || 'Cet associé n’a pas encore rédigé sa présentation' }}</p>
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
                </section>

                @if (wantedRows().length > 0 || associate.associateDetails?.wantedProject) {
                  <section class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-7" aria-labelledby="associate-wanted">
                    <h2 id="associate-wanted" class="text-xl font-bold text-primary sm:text-2xl">Le projet que je souhaite rejoindre</h2>
                    @if (associate.associateDetails?.wantedProject) {
                      <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ associate.associateDetails?.wantedProject }}</p>
                    }
                    @if (wantedRows().length > 0) {
                      <dl class="mt-5 divide-y divide-border border-t border-border">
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
                <aside class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-7" aria-labelledby="associate-contact">
                  <h2 id="associate-contact" class="text-xl font-bold text-primary sm:text-2xl">Construisons la suite ensemble</h2>
                  <p class="mt-2 text-muted-foreground">Votre projet correspond à son profil ? Présentez-lui votre idée</p>
                  <button type="button" (click)="openConversation()" class="mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 py-3 font-semibold text-white transition-colors hover:bg-accent/90">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    Envoyer un message
                  </button>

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
                      <button type="button" (click)="inviteToProject()" [disabled]="inviting()" class="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70">
                        {{ inviting() ? 'Envoi…' : 'Ouvrir mon projet à cet associé' }}
                      </button>
                    }
                    @if (inviteMessage()) {
                      <p class="mt-3 text-sm text-destructive" role="alert">{{ inviteMessage() }}</p>
                    }
                  </div>
                }

                <div class="text-right">
                  <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="inline-flex items-center gap-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-destructive hover:underline">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
                    Signaler ce profil
                  </a>
                </div>
              </div>
            </div>
          } @else if (isProjectProfile()) {
            @if (publicProfile(); as project) {
            <!-- Fiche d'un projet : une seule page (le projet, ce qu'il recherche, le porteur), contact et partie confidentielle. -->
            <header class="relative rounded-2xl bg-white p-5 shadow-lg ring-1 ring-border sm:p-7">
              <div class="pr-12">
                <p class="text-sm font-semibold text-muted-foreground">{{ project.sector }}@if (project.stage) {<span aria-hidden="true"> · </span>{{ project.stage }}}</p>
                <h1 class="mt-1 flex items-center gap-2 text-2xl font-bold text-primary sm:text-4xl">
                  {{ project.displayName }}
                  @if (isVerified()) {
                    <svg class="flex-shrink-0" width="24" height="24" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Porteur de projet vérifié"><title>Porteur de projet vérifié par GoFounders</title><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>
                  }
                </h1>
                <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-foreground/80">
                  <span class="inline-flex items-center gap-1.5"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>{{ project.location }}</span>
                  @if (projectOwnerShort()) {
                    <span aria-hidden="true">·</span><span>Porté par {{ projectOwnerShort() }}</span>
                  }
                </p>
                @if (project.featured || project.openToEquity || project.ndaRequired) {
                  <ul class="mt-3 flex flex-wrap gap-1.5" aria-label="Particularités du projet">
                    @if (project.featured) {
                      <li class="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-sm font-semibold text-accent">Mis en avant</li>
                    }
                    @if (project.openToEquity) {
                      <li class="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-800">Ouvert à un apport</li>
                    }
                    @if (project.ndaRequired) {
                      <li class="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-sm font-semibold text-foreground/85"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>NDA</li>
                    }
                  </ul>
                }
                @if (compatibilityScore() !== null) {
                  <p class="mt-3 text-sm font-semibold text-accent">
                    <span class="compatibility-score-shine">{{ compatibilityScore() }}% compatible</span>
                    @if (canSeeReasons()) {
                      <span class="font-medium text-muted-foreground"> · {{ compatibilityReasons() }}</span>
                    }
                  </p>
                }
              </div>
              @if (favoriteTarget(); as target) {
                <app-favorite-button class="absolute right-4 top-4 sm:right-6 sm:top-6" [listingId]="target.id" [kind]="target.kind" [label]="project.displayName" />
              }
            </header>

            <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
              <div class="space-y-6">
                <section class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-7" aria-labelledby="project-about">
                  <h2 id="project-about" class="text-xl font-bold text-primary sm:text-2xl">Le projet</h2>
                  <p class="mt-2 whitespace-pre-line leading-relaxed text-foreground/85">{{ project.about || project.bio || 'Le porteur n’a pas encore décrit son projet' }}</p>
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
                </section>

                @if (project.lookingFor.length > 0 || projectSkills().length > 0) {
                  <section class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-7" aria-labelledby="project-wanted">
                    <h2 id="project-wanted" class="text-xl font-bold text-primary sm:text-2xl">Ce que le projet recherche</h2>
                    @if (project.lookingFor.length > 0) {
                      <h3 class="mt-4 text-sm font-semibold text-accent">Profils recherchés</h3>
                      <ul class="mt-2 flex flex-wrap gap-2">
                        @for (item of project.lookingFor; track item) {
                          <li class="rounded-lg bg-accent/[0.08] px-4 py-2 font-semibold text-primary">{{ item }}</li>
                        }
                      </ul>
                    }
                    @if (projectSkills().length > 0) {
                      <h3 class="mt-5 text-sm font-semibold text-accent">Compétences recherchées</h3>
                      <ul class="mt-2 flex flex-wrap gap-2">
                        @for (skill of projectSkills(); track skill) {
                          <li class="rounded-lg bg-secondary px-4 py-2 font-medium text-foreground">{{ skill }}</li>
                        }
                      </ul>
                    }
                  </section>
                }

                @if (projectOwnerShort()) {
                  <section class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-7" aria-labelledby="project-owner">
                    <h2 id="project-owner" class="text-xl font-bold text-primary sm:text-2xl">Le porteur</h2>
                    <div class="mt-4 flex items-start gap-4">
                      <span class="relative flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary font-semibold text-white" aria-hidden="true">
                        {{ projectOwnerInitials() }}
                        @if (project.photoURL) {
                          <img [src]="project.photoURL" alt="" class="absolute inset-0 h-full w-full object-cover">
                        }
                      </span>
                      <div class="min-w-0">
                        <p class="text-lg font-semibold text-primary">{{ projectOwnerShort() }}</p>
                        @if (project.experienceSummary) {
                          <p class="mt-1 whitespace-pre-line leading-relaxed text-foreground/85">{{ project.experienceSummary }}</p>
                        }
                      </div>
                    </div>
                  </section>
                }
              </div>

              <div class="space-y-4">
                <aside class="rounded-2xl bg-white p-6 shadow-lg ring-1 ring-border sm:p-7" aria-labelledby="project-contact">
                  <h2 id="project-contact" class="text-xl font-bold text-primary sm:text-2xl">Rejoindre ce projet</h2>
                  <p class="mt-2 text-muted-foreground">Vos compétences correspondent ? Présentez-vous{{ projectOwnerFirst() ? ' à ' + projectOwnerFirst() : ' au porteur' }}</p>
                  <button type="button" (click)="openConversation()" class="mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 py-3 font-semibold text-white transition-colors hover:bg-accent/90">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    Envoyer un message
                  </button>

                  @if (projectPracticalRows().length > 0) {
                    <div class="mt-6 border-t border-border pt-5">
                      <h3 class="text-lg font-bold text-primary">En pratique</h3>
                      <dl class="mt-2 divide-y divide-border">
                        @for (row of projectPracticalRows(); track row.label) {
                          <div class="grid grid-cols-[1.75rem_1fr] items-start gap-x-3 py-3.5 sm:grid-cols-[1.75rem_8.75rem_1fr]">
                            <span class="mt-0.5 text-foreground/70" aria-hidden="true">
                              @switch (row.icon) {
                                @case ('stage') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/></svg> }
                                @case ('pin') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg> }
                                @case ('lock') { <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> }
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

                  <div class="rounded-2xl border border-primary/15 bg-white p-6" aria-live="polite">
                    <div class="mb-3 flex flex-wrap items-center gap-2">
                      <svg class="text-primary" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <rect x="3" y="11" width="18" height="11" rx="2"/>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                      </svg>
                      <h3 class="text-lg font-semibold">Partie confidentielle</h3>
                      @if (publicProfile()?.ndaRequired) {
                        <span class="rounded-full bg-primary px-2.5 py-0.5 text-sm font-semibold text-white">NDA requis</span>
                      }
                    </div>

                    @switch (accessState()) {
                      @case ('approved') {
                        @if (publicProfile()?.ndaRequired && !myRequest()?.ndaAcceptedAt) {
                          <p class="mb-4 text-sm leading-relaxed text-foreground/80">
                            Le porteur de ce projet vous ouvre sa partie confidentielle. Acceptez d’abord son engagement de confidentialité pour la lire
                          </p>
                          <button type="button" (click)="startAccessRequest()" [disabled]="isRequestingAccess()" class="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70">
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
                          <p class="mb-4 text-sm leading-relaxed text-foreground/80">
                            @if (accessState() === 'refused') {
                              Le porteur n'a pas donné suite à votre précédente demande. Vous pouvez la renouveler
                            } @else if (publicProfile()?.ndaRequired) {
                              Le porteur partage les détails sensibles de son projet aux associés qui acceptent un engagement de confidentialité, puis valide chaque demande
                            } @else {
                              Le porteur partage les détails sensibles de son projet après avoir validé votre demande
                            }
                          </p>
                          <button type="button" (click)="startAccessRequest()" [disabled]="isRequestingAccess()" class="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70">
                            Demander l'accès
                          </button>
                        }
                      }
                    }

                    @if (accessMessage()) {
                      <p class="mt-3 text-sm text-destructive" role="alert">{{ accessMessage() }}</p>
                    }
                  </div>

                @if (openToEquity()) {
                  <div class="rounded-2xl border border-accent/20 bg-accent/[0.04] p-6">
                    <h3 class="mb-2 text-lg font-semibold">Ouvert à un associé avec apport</h3>
                    <p class="text-sm leading-relaxed text-foreground/80">
                      Le porteur de ce projet accepte d'accueillir un associé qui entrerait au capital en apportant aussi de l'argent
                    </p>
                    <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
                      GoFounders ne propose pas d'investissement. Les conditions d'entrée au capital se négocient directement entre les parties,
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
          } @else {
          <div class="grid grid-cols-1 gap-8 2xl:grid-cols-12">
            <div class="2xl:col-span-8">
              <div class="mb-5 rounded-2xl bg-white shadow-lg ring-1 ring-border p-5 sm:mb-6 sm:p-8">
                <!-- Téléphones : photo à gauche, nom et actions à droite. -->
                <div class="flex flex-col gap-4 max-sm:flex-row max-sm:flex-wrap max-sm:items-start sm:gap-6 lg:flex-row lg:items-start">
                  <div class="relative lg:-mt-1">
                    <div class="h-20 w-20 overflow-hidden rounded-2xl bg-primary text-2xl font-semibold text-white sm:h-32 sm:w-32 sm:text-4xl">
                      @if (profilePhotoUrl()) {
                        <img [src]="profilePhotoUrl()" [alt]="'Photo de profil de ' + profileName()" class="h-full w-full object-cover">
                      } @else {
                        <div class="flex h-full w-full items-center justify-center">
                          {{ profileInitials() }}
                        </div>
                      }
                    </div>
                    @if (isVerified()) {
                      <div class="absolute -bottom-2 -right-2 flex h-8 w-8 items-center sm:h-10 sm:w-10 justify-center rounded-full bg-primary" title="Profil vérifié par GoFounders">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="#2563EB" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Profil vérifié">
                          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                          <polyline points="22 4 12 14.01 9 11.01"/>
                        </svg>
                      </div>
                    }
                  </div>

                  <div class="min-w-0 flex-1 sm:pt-2">
                    <div class="mb-3">
                      <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <h1 class="text-2xl sm:text-3xl">{{ profileName() }}</h1>
                        <span class="inline-flex whitespace-nowrap rounded-full bg-primary px-3 py-1 text-sm font-semibold text-white">{{ profileRole() }}</span>
                      </div>
                      <div class="mb-3 flex items-center gap-2 text-muted-foreground">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                        </svg>
                        <span>{{ profileLocation() }}</span>
                      </div>
                      <div class="mb-3 flex flex-wrap gap-2">
                        @for (signal of trustSignals(); track signal) {
                          <span class="rounded-full border border-border bg-secondary px-3 py-1 text-sm font-semibold text-muted-foreground">
                            {{ signal }}
                          </span>
                        }
                      </div>
                      @if (!isOwnProfile() && compatibilityScore() !== null) {
                        <div>
                          <div class="inline-flex items-center gap-2 text-accent">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                              <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3z"/>
                            </svg>
                            <span class="compatibility-score-shine whitespace-nowrap font-semibold">{{ compatibilityScore() }}% compatible</span>
                          </div>
                          @if (canSeeReasons()) {
                            <div class="mt-1 text-sm font-medium text-muted-foreground">{{ compatibilityReasons() }}</div>
                          }
                        </div>
                      }
                    </div>

                    <div class="mt-5 flex items-center gap-3 sm:mt-7 sm:flex-wrap">
                      @if (isOwnProfile()) {
                        <a routerLink="/profil/modifier" class="inline-flex items-center justify-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-5 py-2.5 text-sm font-semibold text-accent transition-all  hover:bg-accent hover:text-white  hover:shadow-accent/20 active:translate-y-0">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                          </svg>
                          Modifier mon profil
                        </a>
                      } @else {
                        <button type="button" (click)="openConversation()" class="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 py-3 sm:flex-none sm:px-6 font-semibold text-white transition-all hover:scale-105 hover:bg-primary/90 active:scale-95">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                          </svg>
                          Envoyer un message
                        </button>
                        @if (favoriteTarget(); as target) {
                          <!-- Téléphones : cœur seul à côté du bouton. -->
                          <app-favorite-button class="sm:hidden" [listingId]="target.id" [kind]="target.kind" [label]="publicProfile()?.displayName ?? 'ce profil'" />
                          <app-favorite-button class="hidden sm:inline-flex" [listingId]="target.id" [kind]="target.kind" [label]="publicProfile()?.displayName ?? 'ce profil'" [withText]="true" />
                        }
                      }
                    </div>
                  </div>

                  @if (!isOwnProfile() && matchReasons().length > 0) {
                    <div class="rounded-2xl border border-accent/15 bg-accent/5 p-4 lg:w-60">
                      <div class="mb-3 text-sm font-semibold text-accent">Pourquoi ça matche</div>
                      <div class="space-y-2">
                        @for (reason of matchReasons(); track reason) {
                          <div class="flex items-start gap-2 text-sm font-semibold text-primary">
                            <span class="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary"></span>
                            <span>{{ reason }}</span>
                          </div>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>

              <div class="mb-6 rounded-2xl bg-white shadow-lg ring-1 ring-border">
                <div class="border-b border-border px-2">
                  <div class="flex flex-wrap gap-1">
                    @for (tab of tabs; track tab.id) {
                      <button
                        type="button"
                        (click)="activeTab.set(tab.id)"
                        class="relative px-4 py-3.5 font-semibold transition-all sm:px-6 sm:py-4"
                        [class.text-accent]="activeTab() === tab.id"
                        [class.text-muted-foreground]="activeTab() !== tab.id"
                        [class.hover:text-foreground]="activeTab() !== tab.id"
                      >
                        {{ tab.label }}
                        @if (activeTab() === tab.id) {
                          <div class="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"></div>
                        }
                      </button>
                    }
                  </div>
                </div>

                <div class="p-5 sm:p-8">
                  @if (activeTab() === 'presentation') {
                    <div class="space-y-8">
                      <div>
                        <h3 class="mb-4 text-xl font-semibold">À propos</h3>
                        <p class="leading-relaxed text-foreground/80">{{ presentationText() }}</p>
                      </div>

                      @if (projectProgress(); as progress) {
                        <!-- Avancement du projet : étapes franchies d'après le stade déclaré. -->
                        <section aria-labelledby="progress-title">
                          <h3 id="progress-title" class="mb-4 text-xl font-semibold">Avancement</h3>
                          <ol class="flex items-start">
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
                        </section>
                      }

                      <div class="rounded-2xl border border-border bg-secondary/40 p-5">
                        <div class="mb-3 text-sm font-semibold text-accent">Ce que {{ isOwnProfile() ? 'mon profil' : 'ce profil' }} apporte</div>
                        <div class="grid gap-3 sm:grid-cols-3">
                          @for (point of contributionPoints(); track point) {
                            <div class="rounded-xl bg-white px-4 py-3 text-sm font-semibold text-primary">
                              {{ point }}
                            </div>
                          }
                        </div>
                      </div>

                      <div>
                        <h3 class="mb-4 text-xl font-semibold">Ce que {{ isOwnProfile() ? 'je' : 'ce profil' }} recherche</h3>
                        <div class="flex flex-wrap gap-3">
                          @for (item of searchingFor(); track item) {
                            <span class="rounded-full bg-accent/10 px-3 py-1 text-sm font-semibold text-accent">{{ item }}</span>
                          } @empty {
                            <p class="text-sm text-muted-foreground">
                              @if (isOwnProfile()) {
                                Pas encore précisé. <a routerLink="/profil/modifier" class="font-semibold text-accent hover:underline">Indiquez ce que vous recherchez</a> pour être mieux mis en relation.
                              } @else {
                                Pas encore précisé
                              }
                            </p>
                          }
                        </div>
                      </div>

                      <div>
                        <h3 class="mb-4 text-xl font-semibold">Compétences</h3>
                        <div class="flex flex-wrap gap-2">
                          @for (skill of skills(); track skill) {
                            <span class="cursor-default rounded-lg bg-secondary px-4 py-2 font-medium text-foreground transition-colors hover:bg-accent/10 hover:text-accent">{{ skill }}</span>
                          } @empty {
                            <p class="text-sm text-muted-foreground">
                              @if (isOwnProfile()) {
                                Aucune compétence renseignée. <a routerLink="/profil/modifier" class="font-semibold text-accent hover:underline">Ajoutez-les</a> pour améliorer vos scores de compatibilité.
                              } @else {
                                Aucune compétence renseignée pour le moment
                              }
                            </p>
                          }
                        </div>
                      </div>

                      <div>
                        <h3 class="mb-4 text-xl font-semibold">Disponibilité</h3>
                        <div class="inline-flex items-center gap-2 rounded-lg bg-green-100 px-4 py-2 font-semibold text-green-700">
                          <div class="h-2 w-2 rounded-full bg-green-500"></div>
                          {{ availabilityText() }}
                        </div>
                      </div>
                    </div>
                  }

                  @if (activeTab() === 'projet') {
                    <div class="space-y-6">
                      <div>
                        <h3 class="mb-4 text-xl font-semibold">Projet</h3>
                        <p class="leading-relaxed text-foreground/80">{{ projectText() }}</p>
                      </div>
                      <div class="grid gap-4 sm:grid-cols-2">
                        @for (info of quickInfo(); track info.label) {
                          <div class="rounded-xl border border-border bg-secondary/50 p-4">
                            <div class="mb-1 text-sm font-semibold text-muted-foreground">{{ info.label }}</div>
                            <div class="font-semibold text-foreground">{{ info.value }}</div>
                          </div>
                        }
                      </div>
                    </div>
                  }

                  @if (activeTab() === 'experience') {
                    <div class="space-y-6">
                      <div>
                        <h3 class="mb-4 text-xl font-semibold">Expérience</h3>
                        <p class="leading-relaxed text-foreground/80">{{ experienceText() }}</p>
                      </div>
                      <div class="rounded-2xl border border-border bg-secondary/60 p-5">
                        <h4 class="mb-2 font-semibold text-primary">Points forts</h4>
                        <ul class="space-y-2 text-sm text-foreground/80">
                          @for (item of strengths(); track item) {
                            <li class="flex items-start gap-2">
                              <span class="mt-1 h-2 w-2 rounded-full bg-primary"></span>
                              <span>{{ item }}</span>
                            </li>
                          }
                        </ul>
                      </div>
                    </div>
                  }

                </div>
              </div>
            </div>

            <div class="space-y-6 2xl:col-span-4">
              <div class="rounded-2xl bg-white shadow-lg ring-1 ring-border p-6">
                <h3 class="mb-4 text-lg font-semibold">Informations clés</h3>
                <div class="space-y-4">
                  @for (info of quickInfo(); track info.label) {
                    <div class="border-b border-border pb-4 last:border-0 last:pb-0">
                      <div class="mb-1 text-sm font-semibold text-muted-foreground">{{ info.label }}</div>
                      <div class="font-semibold text-foreground">{{ info.value }}</div>
                    </div>
                  }
                </div>
              </div>

              @if (socialLinks().length > 0) {
                <div class="rounded-2xl bg-white shadow-lg ring-1 ring-border p-6">
                  <h3 class="mb-4 text-lg font-semibold">Liens professionnels</h3>
                  <div class="space-y-3">
                    @for (link of socialLinks(); track link.label) {
                      <a
                        [href]="link.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex items-center justify-between rounded-xl border border-border bg-secondary/50 px-4 py-3 text-sm font-semibold transition-colors hover:border-accent hover:text-accent"
                      >
                        <span>{{ link.label }}</span>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                          <path d="M7 17 17 7"/>
                          <path d="M7 7h10v10"/>
                        </svg>
                      </a>
                    }
                  </div>
                </div>
              }

            </div>
          </div>
          }
        </div>
      </div>
    }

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
              Votre acceptation est enregistrée comme preuve (nom, date, version du texte, adresse IP). GoFounders n'est pas partie à cet engagement et n'assure pas de conseil juridique
            </p>
            <div class="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" (click)="closeNdaModal()" class="rounded-lg border border-border px-5 py-2.5 text-sm font-semibold transition-colors hover:border-accent">
                Annuler
              </button>
              <button type="button" (click)="submitAccessRequest(true)" [disabled]="!ndaChecked() || isRequestingAccess()" class="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                Accepter et envoyer ma demande
              </button>
            </div>
          </div>
        </div>
      }
    </dialog>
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
  private readonly destroyRef = inject(DestroyRef);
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

  readonly activeTab = signal('presentation');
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
  readonly profileLocation = computed(() =>
    this.isOwnProfile() ? (this.currentUser()?.location ?? 'Paris, France') : (this.publicProfile()?.location ?? 'France')
  );
  readonly profileRole = computed(() => {
    if (this.isOwnProfile()) {
      const profileTitle = this.currentUser()?.profileTitle?.trim();

      if (profileTitle) {
        return profileTitle;
      }

      return usageSummary(this.currentUser());
    }

    return this.publicProfile()?.title ?? 'Profil public';
  });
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
  readonly presentationText = computed(() =>
    this.isOwnProfile()
      ? (this.currentUser()?.bio || 'Vous n’avez pas encore de bio. Ajoutez quelques lignes depuis « Modifier mon profil » : c’est ce que les autres membres lisent en premier.')
      : (this.publicProfile()?.about ?? "Ce profil n'est pas encore détaillé.")
  );
  readonly projectText = computed(() =>
    this.isOwnProfile()
      ? (this.ownProject()?.description || "Ajoutez une présentation à votre annonce depuis la modification du profil.")
      : (this.publicProfile()?.projectSummary ?? 'Aucun détail de projet disponible pour le moment.')
  );
  readonly experienceText = computed(() =>
    this.isOwnProfile()
      ? "Votre expérience, vos réalisations et les éléments qui renforcent votre crédibilité apparaîtront ici."
      : (this.publicProfile()?.experienceSummary ?? 'Aucune expérience détaillée pour le moment.')
  );
  readonly availabilityText = computed(() =>
    this.isOwnProfile() ? (this.currentUser()?.availabilityLabel ?? 'Disponible pour échanger rapidement') : (this.publicProfile()?.availabilityLabel ?? 'Disponibilité à confirmer')
  );
  readonly searchingFor = computed(() =>
    this.isOwnProfile()
      ? (this.ownProject()?.lookingFor?.length
          ? this.ownProject()?.lookingFor ?? []
          : (this.currentUser()?.lookingFor ?? []))
      : (this.publicProfile()?.lookingFor ?? [])
  );
  readonly skills = computed(() =>
    this.isOwnProfile()
      ? (this.currentUser()?.skills ?? [])
      : (this.publicProfile()?.skills ?? [])
  );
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
  // Frise d'avancement d'un projet (Idée, MVP, En croissance, Établi) d'après son stade.
  readonly projectProgress = computed<Array<{ label: string; state: 'done' | 'current' | 'todo' }> | null>(() => {
    const profile = this.isOwnProfile() ? null : this.publicProfile();
    if (profile?.profileType !== 'entrepreneur') {
      return null;
    }
    const stage = (profile.stage ?? '').toLowerCase();
    const index = stage.includes('établi') || stage.includes('etabli') || stage === 'established' ? 3
      : stage.includes('croissance') || stage === 'growth' ? 2
      : stage.includes('mvp') ? 1
      : stage.includes('idée') || stage.includes('idee') || stage === 'idea' ? 0 : -1;
    if (index < 0) {
      return null;
    }
    return ['Idée', 'Premier produit (MVP)', 'En croissance', 'Établi'].map((label, position) => ({
      label,
      state: position < index ? 'done' as const : position === index ? 'current' as const : 'todo' as const,
    }));
  });
  // Fiche d'un associé vue par un autre membre : une seule page (présentation, compétences, recherche, disponibilité).
  readonly isAssociateProfile = computed(() => !this.isOwnProfile() && this.publicProfile()?.profileType === 'talent');
  private readonly associateDetailsOf = computed(() => this.isAssociateProfile() ? this.publicProfile()?.associateDetails ?? null : null);
  // Intitulé, suivi du rôle souhaité quand il apporte une information.
  readonly associateSubtitle = computed(() => {
    const title = this.publicProfile()?.title ?? '';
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
    const lookingFor = this.isAssociateProfile() ? this.publicProfile()?.lookingFor ?? [] : [];
    return [
      ...(sectors.length > 0 ? [{ icon: 'sectors', label: 'Secteurs recherchés', value: sectors.join(' · ') }] : []),
      ...(role ? [{ icon: 'role', label: 'Rôle souhaité', value: role }] : []),
      ...(lookingFor.length > 0 ? [{ icon: 'search', label: 'Ce que je recherche', value: lookingFor.join(' · ') }] : []),
    ];
  });
  readonly practicalRows = computed(() => {
    const profile = this.isAssociateProfile() ? this.publicProfile() : null;
    if (!profile) {
      return [];
    }
    const mobility = associateMobilityLabel(profile.associateDetails?.mobility);
    const investment = INVESTMENT_OPTIONS.find(option => option.value === profile.investmentReadiness)?.badge ?? '';
    return [
      ...(profile.availabilityLabel ? [{ icon: 'calendar', label: 'Disponibilité', value: profile.availabilityLabel }] : []),
      ...(profile.location ? [{ icon: 'pin', label: 'Localisation', value: profile.location }] : []),
      ...(mobility ? [{ icon: 'laptop', label: 'Mobilité', value: mobility }] : []),
      ...(investment ? [{ icon: 'coins', label: 'Apport financier', value: investment }] : []),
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
  readonly projectPracticalRows = computed(() => {
    const project = this.isProjectProfile() ? this.publicProfile() : null;
    if (!project) {
      return [];
    }
    return [
      ...(project.stage ? [{ icon: 'stage', label: 'Stade', value: project.stage }] : []),
      ...(project.location ? [{ icon: 'pin', label: 'Localisation', value: project.location }] : []),
      ...(project.openToEquity ? [{ icon: 'coins', label: 'Apport', value: 'Associé avec apport possible' }] : []),
      ...(project.hasConfidential ? [{ icon: 'lock', label: 'Détails', value: project.ndaRequired ? 'Partagés après NDA' : 'Sur demande au porteur' }] : []),
    ];
  });
  readonly isProjectProfile = computed(() => !this.isOwnProfile() && this.publicProfile()?.profileType === 'entrepreneur');
  readonly accessState = computed(() => this.myRequest()?.status ?? 'none');
  private readonly ndaParties = computed(() => ({
    ownerName: this.publicProfile()?.ownerName ?? 'le porteur de projet',
    associateName: this.currentUser()?.displayName ?? 'l’associé',
    projectName: this.publicProfile()?.displayName ?? 'le projet',
  }));
  readonly ndaOptions = computed(() => this.publicProfile()?.ndaOptions ?? DEFAULT_NDA_OPTIONS);
  readonly ndaText = computed(() => ndaArticles(this.ndaParties(), this.ndaOptions()));
  readonly openToEquity = computed(() => !this.isOwnProfile() && this.publicProfile()?.openToEquity === true);
  readonly quickInfo = computed(() =>
    this.isOwnProfile()
      ? [
          { label: 'Usages', value: usageSummary(this.currentUser()) },
          { label: 'Plan', value: this.currentUser()?.plan ?? 'FREE' },
          { label: 'Complétion', value: `${this.currentUser()?.profileComplete ?? 0}%` },
          { label: 'Localisation', value: this.currentUser()?.location ?? 'France' },
        ]
      : (this.publicProfile()?.quickInfo ?? []).filter(info => !(this.isAssociateProfile() && info.label === 'Type de profil'))
  );
  readonly strengths = computed(() =>
    this.isOwnProfile()
      ? [
          'Profil connecté à votre session actuelle',
          'Accès direct à la modification de votre profil',
          'Base prête pour brancher vos vraies données',
        ]
      : [
          `${this.publicProfile()?.sector ?? 'Secteur non renseigné'} comme secteur principal`,
          `${this.publicProfile()?.stage ?? 'Stade à préciser'} comme niveau de maturité`,
          `${this.publicProfile()?.skills.slice(0, 2).join(' et ') || 'Compétences à préciser'} comme premiers points forts`,
        ]
  );
  // Badge réel : profil vérifié par un admin (pour un projet, celui de son porteur).
  readonly isVerified = computed(() =>
    this.isOwnProfile() ? Boolean(this.currentUser()?.profileVerifiedAt) : this.publicProfile()?.verified === true
  );
  readonly trustSignals = computed(() => {
    const verified = this.isVerified() ? ['Profil vérifié'] : [];

    return this.isOwnProfile()
      ? [...verified, 'Profil connecté', `Plan ${this.currentUser()?.plan ?? 'FREE'}`]
      : [...verified, ...(this.investmentLabel() ? [this.investmentLabel()!] : [])];
  });
  // Associé : prêt à entrer au capital avec un apport (sans montant ; membres connectés uniquement).
  readonly investmentLabel = computed(() =>
    this.publicProfile()?.profileType === 'talent' ? investmentBadge(this.publicProfile()?.investmentReadiness) : null);
  // Raisons réelles du score (calcul par règles), réservées à l'offre PRO ; rien d'inventé sinon.
  readonly matchReasons = computed(() =>
    this.canSeeReasons() ? (this.publicProfile()?.matchReasons ?? []).slice(0, 4) : []);
  readonly contributionPoints = computed(() => {
    if (this.isOwnProfile()) {
      const user = this.currentUser();
      return [
        usageSummary(user),
        user?.skills?.[0] ? `Expertise ${user.skills[0]}` : 'Compétences à renseigner',
        user?.availabilityLabel || user?.location || 'Disponibilité à préciser',
      ];
    }

    const profile = this.publicProfile();
    const firstSkill = profile?.skills?.[0];

    return [
      profile?.sector ? `${profile.sector} cadré` : 'Contexte cadré',
      firstSkill ? `Expertise ${firstSkill}` : 'Expertise identifiable',
      profile?.stage ? `Stade ${profile.stage}` : 'Objectif lisible',
    ];
  });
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

  readonly tabs = [
    { id: 'presentation', label: 'Présentation' },
    { id: 'projet', label: 'Projet' },
    { id: 'experience', label: 'Expérience' },
  ];

  ngOnInit(): void {
    // Rechargé à chaque changement d'id : le composant est réutilisé d'un profil à l'autre.
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.loadedPublicProfile.set(undefined);
      void this.loadProfile();
    });
  }


  private async loadProfile(): Promise<void> {
    await this.auth.ensureSessionReady();
    const profileId = this.routeId();

    if (!profileId) {
      return;
    }

    if (this.isOwnProfile()) {
      this.ownProject.set(await this.projectService.getOwnedProject(profileId));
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
