import { FEATURES } from '../../core/config/features';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnInit, ViewChild, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';
import {
  ConversationMessage,
  MarketplaceProfile,
  findMarketplaceProfileById
} from '../../core/data/mock-platform.data';
import { MATCH_REASONS_UPSELL, canSeeMatchReasons } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { MatchingService } from '../../core/services/matching.service';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { ContactGateModalComponent } from '../../shared/components/contact-gate-modal/contact-gate-modal.component';
import { QuotaLimitModalComponent } from '../../shared/components/quota-limit-modal/quota-limit-modal.component';
import { ProjectService } from '../../core/services/project.service';
import { MaService } from '../../core/services/ma.service';
import { ProjectAccessService } from '../../core/services/project-access.service';
import { ConversationThread, MessagingService } from '../../core/services/messaging.service';
import { projectStageLabel } from '../../core/config/project-details';
import { DEFAULT_NDA_OPTIONS, NDA_VERSION, NdaOptions, ndaArticles } from '../../core/legal/nda';

interface PartnerProject {
  id: string;
  name: string;
  tags: string[];
  lookingFor: string;
  hasConfidential: boolean;
  ndaRequired: boolean;
  ndaOptions: NdaOptions;
  ownerName: string;
}

interface ConversationPreview {
  id: string;
  participantProfileId: string;
  name: string;
  initials: string;
  lastMessage: string;
  time: string;
  unread: number;
  profile?: MarketplaceProfile;
  messages: ConversationMessage[];
  topic?: { label: string; link: string | null };
  // Brouillon : conversation pas encore créée, elle ne l'est qu'à l'envoi du premier message.
  draft?: boolean;
}

@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [NgClass, NgTemplateOutlet, RouterLink, AvatarComponent, QuotaLimitModalComponent, ContactGateModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (conversationsLoaded() && conversations().length === 0) {
      <!-- Avant le premier échange : une seule invitation claire plutôt que trois panneaux vides. -->
      <div class="min-h-screen bg-secondary px-4 pb-14 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <div class="mx-auto max-w-6xl">
          <h1 class="text-2xl font-semibold text-primary sm:text-4xl">Messages</h1>
          <div class="mt-6 max-w-4xl rounded-[1.125rem] bg-white px-6 py-14 text-center  border border-dashed border-input">
            <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent/10 text-accent" aria-hidden="true">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </span>
            <h2 class="mt-5 text-2xl text-primary">Vos échanges commencent ici</h2>
            @if (isPro()) {
              <!-- Compte pro : ce sont les cédants et les repreneurs qui écrivent depuis la fiche de l'annuaire. -->
              <p class="mx-auto mt-2 max-w-[48ch] text-base text-muted-foreground">Les cédants et les repreneurs vous écrivent depuis votre fiche dans l’annuaire des pros</p>
              <div class="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <a routerLink="/profil/modifier" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Compléter ma fiche</a>
                <a routerLink="/pros" class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm">Voir l’annuaire</a>
              </div>
            } @else {
              <p class="mx-auto mt-2 max-w-[48ch] text-base text-muted-foreground">Découvrez un projet, un associé ou une entreprise pour démarrer une conversation</p>
              <div class="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                @if (associatesEnabled) {
                  <a routerLink="/recherche" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Explorer les profils et projets</a>
                }
                <a routerLink="/ma" class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm">Voir les entreprises</a>
              </div>
            }
          </div>
        </div>
      </div>
    } @else {
    <div class="box-border h-[100dvh] bg-secondary px-3 pb-3 pt-[4.25rem] sm:px-6 sm:pb-4 sm:pt-20 lg:px-8">
      <div class="mx-auto flex h-full w-full max-w-[1500px]">

      <!-- ZONE DE CHAT -->
      <!-- Téléphones et tablettes : une seule colonne, la liste ou la conversation ouverte. -->
      <div class="order-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[1.125rem] bg-white ring-1 ring-border" [ngClass]="selectedConv() ? '' : 'max-md:hidden'">
        @if (selectedConv()) {
          <button type="button" (click)="backToList()" class="flex flex-shrink-0 items-center gap-1.5 border-b border-border bg-secondary/60 px-4 py-2 text-left text-sm font-semibold text-accent md:hidden">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
            Messages
          </button>
        }

        <!-- Top bar : infos conversation -->
        <div class="flex flex-shrink-0 items-center gap-3 border-b border-border bg-white px-4 py-3">
          @if (selectedConv()) {
            <app-avatar class="h-9 w-9 text-sm" [photoUrl]="selectedConv()!.profile?.photoURL" [initials]="selectedConv()!.initials" [name]="selectedConv()!.name" />
            <div class="flex-1 min-w-0">
              <div class="font-semibold text-sm">{{ selectedConv()!.name }}</div>
              @if (selectedConv()!.topic; as topic) {
                @if (topic.link) {
                  <a [routerLink]="topic.link" class="block truncate text-xs font-semibold text-accent hover:underline">{{ topic.label }}</a>
                } @else {
                  <div class="truncate text-xs font-semibold text-accent">{{ topic.label }}</div>
                }
              }
              @if (selectedProfile()?.title) {
                <div class="truncate text-sm text-muted-foreground">{{ selectedProfile()!.title }}</div>
              }
            </div>
            @if (!selectedProfile() && selectedConv()!.topic?.link) {
              <!-- Brouillon avec un cédant dont la fiche n'est pas encore lisible : retour à l'annonce. -->
              <a [routerLink]="selectedConv()!.topic!.link" class="flex-shrink-0 text-sm font-semibold text-accent hover:underline">Voir l'annonce</a>
            } @else if (!partnerProject() && selectedConv()!.participantProfileId) {
              <a [routerLink]="['/profil', selectedConv()!.participantProfileId]" class="flex-shrink-0 text-sm font-semibold text-accent hover:underline 2xl:hidden">Voir le profil</a>
            }
          } @else {
            <span class="text-muted-foreground text-sm">Sélectionnez une conversation</span>
          }
        </div>

        @if (selectedConv()) {
          <!-- Sans le panneau de droite : projet de l'interlocuteur ou lien vers son profil. -->
          @if (partnerProject(); as project) {
            <div class="flex flex-shrink-0 items-center gap-2 border-b border-border bg-accent/[0.04] px-4 py-2 text-sm 2xl:hidden">
              <svg class="flex-shrink-0 text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              <span class="min-w-0 flex-1 truncate font-semibold text-primary">Projet : {{ project.name }}</span>
              <a [routerLink]="['/profil', project.id]" class="flex-shrink-0 font-semibold text-accent hover:underline">Voir le projet</a>
            </div>
          }
        }

        <!-- Messages -->
        @if (selectedConv()) {
          <div class="flex-1 overflow-y-auto bg-white p-4 sm:p-6 space-y-3">
            @if (activeMessages().length === 0) {
              <!-- Conversation encore vide (brouillon) : elle n'est créée qu'à l'envoi du premier message. -->
              <div class="flex h-full flex-col items-center justify-center px-4 text-center">
                <span class="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAF0FF] text-accent" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </span>
                <p class="mt-3 font-semibold text-primary">Écrivez votre premier message à {{ selectedConv()!.name }}</p>
                <p class="mt-1 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
                  {{ selectedConv()!.topic?.link?.startsWith('/ma/annonce') ? 'Présentez-vous en quelques lignes : votre parcours, votre projet de reprise et vos premières questions sur l’entreprise' : 'Présentez-vous en quelques lignes et dites ce qui vous intéresse dans son profil ou son projet' }}
                </p>
              </div>
            }
            @for (msg of activeMessages(); track msg.id) {
              <div class="flex" [class.justify-end]="msg.senderId === 'me'">
                <div
                  class="max-w-xs break-words rounded-[13px] px-4 py-3 text-sm leading-relaxed text-primary sm:max-w-md"
                  [ngClass]="msg.senderId === 'me' ? 'bg-[#E9EFFF]' : 'bg-secondary'"
                >
                  <p class="whitespace-pre-wrap">{{ msg.content }}</p>
                  <div class="mt-1.5 text-xs text-muted-foreground">{{ msg.time }}</div>
                </div>
              </div>
            }
          </div>

          @if (partnerProject()?.hasConfidential || ownAccessVisible()) {
            <details class="group flex-shrink-0 border-t border-border bg-white px-4 py-2.5 2xl:hidden">
              <summary class="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-primary">
                <svg class="text-accent" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                <span class="flex-1">{{ partnerProject() ? 'Projet et confidentialité' : 'Partie confidentielle de mon projet' }}</span>
                <svg class="transition-transform group-open:rotate-180" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
              </summary>
              <div class="mt-2">
                <ng-container [ngTemplateOutlet]="partnerProject() ? confidentialRequest : confidentialOwner" />
              </div>
            </details>
          }

          <!-- Barre de saisie -->
          <div class="bg-white border-t border-border p-3 flex-shrink-0 sm:p-4">
            @if (sendError() && !quotaReached() && !contactGate()) {
              <div class="mb-3 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between" role="alert">
                <span>{{ sendError() }}</span>
              </div>
            }
            <div class="flex items-center gap-2">

              <input #fileInput type="file" accept="image/*,.pdf,.doc,.docx" class="hidden" (change)="onFileSelected($event)">
              <button
                type="button"
                (click)="fileInput.click()"
                class="p-2.5 text-muted-foreground hover:text-accent hover:bg-secondary rounded-lg transition-colors flex-shrink-0"
                aria-label="Joindre un fichier"
                title="Joindre un fichier ou une photo"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                </svg>
              </button>

              <input
                type="text"
                [value]="newMessage()"
                (input)="newMessage.set($any($event.target).value)"
                (keyup.enter)="sendMessage()"
                placeholder="Votre message..."
                class="flex-1 min-w-0 rounded-[10px] border border-input bg-white px-4 py-2.5 text-sm outline-none transition-colors focus:border-accent"
              >

              <div class="relative hidden flex-shrink-0 sm:block">
                <button
                  type="button"
                  (click)="toggleEmojiPicker($event)"
                  class="p-2.5 text-muted-foreground hover:text-accent hover:bg-secondary rounded-lg transition-colors"
                  aria-label="Ajouter un emoji"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <path d="M8 13s1.5 2 4 2 4-2 4-2"/>
                    <line x1="9" y1="9" x2="9.01" y2="9"/>
                    <line x1="15" y1="9" x2="15.01" y2="9"/>
                  </svg>
                </button>
                @if (emojiPickerOpen()) {
                  <div
                    class="absolute bottom-full right-0 mb-2 bg-white rounded-xl border border-border shadow-2xl p-3 w-56 z-50"
                    (click)="$event.stopPropagation()"
                  >
                    <div class="grid grid-cols-8 gap-1">
                      @for (emoji of emojis; track emoji) {
                        <button
                          type="button"
                          (click)="insertEmoji(emoji)"
                          class="w-7 h-7 flex items-center justify-center text-base hover:bg-secondary rounded transition-colors"
                        >{{ emoji }}</button>
                      }
                    </div>
                  </div>
                }
              </div>

              <button
                type="button"
                (click)="sendMessage()"
                [disabled]="!newMessage().trim()"
                class="px-3.5 py-2 sm:px-5 bg-accent text-white rounded-[10px] font-semibold text-sm hover:bg-[#173bc3] transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                aria-label="Envoyer"
              >
                <svg class="sm:hidden" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/></svg>
                <span class="hidden sm:inline">Envoyer</span>
              </button>

            </div>
          </div>

        } @else {
          <div class="flex-1 flex flex-col items-center justify-center bg-secondary/20 text-muted-foreground select-none">
            <div class="w-20 h-20 bg-border/50 rounded-full flex items-center justify-center mb-5">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="opacity-40">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <h3 class="text-base font-semibold text-foreground/40 mb-1">Aucune conversation ouverte</h3>
            <p class="text-sm text-foreground/30">Sélectionnez une conversation dans la liste</p>
          </div>
        }

      </div>

      <!-- Liste à gauche, conversation au centre, contexte (profil, projet) à droite sur grand écran. -->
      <div class="contents">
        <!-- MINI PROFIL -->
        <aside class="order-3 ml-3 hidden h-full w-72 flex-shrink-0 overflow-y-auto rounded-[1.125rem] bg-white ring-1 ring-border 2xl:block">
          @if (selectedConv()) {
            <div class="px-5 pb-5 pt-6 text-center">
              <app-avatar
                class="mx-auto mb-3 h-16 w-16 text-lg"
                [photoUrl]="selectedProfile()?.photoURL"
                [initials]="selectedProfile()?.initials ?? selectedConv()!.initials"
                [name]="selectedProfile()?.displayName ?? selectedConv()!.name"
              />
              <h3 class="text-base font-semibold">{{ selectedProfile()?.displayName ?? selectedConv()!.name }}</h3>
              <p class="mt-1 text-sm font-medium text-muted-foreground">{{ selectedProfile()?.title ?? 'Profil GoFounders' }}</p>

              <div class="mt-4 grid gap-2 text-left" [class.grid-cols-2]="selectedCompatibility() !== null">
                @if (selectedCompatibility(); as compatibility) {
                  <div class="rounded-xl bg-secondary p-3" [title]="canSeeReasons() ? compatibility.reasons.join(' · ') : reasonsUpsell">
                    <div class="text-sm font-semibold text-muted-foreground">Compatibilité</div>
                    <div class="mt-1 text-lg font-semibold text-accent">{{ compatibility.score }}%</div>
                  </div>
                }
                @if (selectedProfile()?.location) {
                  <div class="rounded-xl bg-secondary p-3">
                    <div class="text-sm font-semibold text-muted-foreground">Ville</div>
                    <div class="mt-1 truncate text-sm font-semibold">{{ selectedProfile()!.location }}</div>
                  </div>
                }
              </div>

              @if (contactFacts().length > 0) {
                <dl class="mt-3 space-y-2 text-left">
                  @for (fact of contactFacts(); track fact.label) {
                    <div class="rounded-xl bg-secondary px-3 py-2">
                      <dt class="text-sm text-muted-foreground">{{ fact.label }}</dt>
                      <dd class="text-sm font-semibold text-primary">{{ fact.value }}</dd>
                    </div>
                  }
                </dl>
              }

              <div class="mt-3 rounded-xl border border-border p-3 text-left">
                @if (selectedProfile()?.availabilityLabel) {
                  <p class="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-700">
                    <span class="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true"></span>
                    {{ selectedProfile()!.availabilityLabel }}
                  </p>
                }
                @if (selectedProfile()?.bio) {
                  <p class="line-clamp-5 whitespace-pre-line text-sm leading-relaxed text-foreground/85">{{ selectedProfile()!.bio }}</p>
                } @else {
                  <p class="text-sm leading-relaxed text-muted-foreground">Ce membre n'a pas encore rédigé sa présentation</p>
                }
              </div>

              @if (selectedProfileSkills().length > 0) {
                <div class="mt-3 flex flex-wrap justify-center gap-1.5">
                  @for (skill of selectedProfileSkills(); track skill) {
                    <span class="rounded-full bg-accent/10 px-2.5 py-1 text-sm font-semibold text-accent">{{ skill }}</span>
                  }
                </div>
              }

              @if (partnerProject(); as project) {
                <!-- Projet de l'interlocuteur : présentation (brouillon compris), jamais la partie confidentielle. -->
                <section class="mt-4 rounded-xl border border-border p-3 text-left" aria-labelledby="conv-project-title">
                  <p class="text-xs font-bold uppercase tracking-wide text-accent">Projet</p>
                  <h4 id="conv-project-title" class="mt-1 font-semibold text-primary">{{ project.name }}</h4>
                  <div class="mt-2 flex flex-wrap gap-1.5">
                    @for (tag of project.tags; track tag) {
                      <span class="rounded-md bg-secondary px-2 py-0.5 text-sm text-foreground">{{ tag }}</span>
                    }
                  </div>
                  @if (project.lookingFor) {
                    <p class="mt-2 text-sm text-foreground/85"><span class="font-semibold">Recherche :</span> {{ project.lookingFor }}</p>
                  }
                  @if (project.hasConfidential) {
                    <div class="mt-3 border-t border-border pt-3">
                      <p class="flex items-center gap-1.5 text-sm font-semibold text-primary">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        Partie confidentielle
                      </p>
                      <ng-container [ngTemplateOutlet]="confidentialRequest" />
                    </div>
                  }
                  <a [routerLink]="['/profil', project.id]" class="mt-3 inline-block text-sm font-semibold text-accent hover:underline">Voir le projet <span aria-hidden="true">→</span></a>
                </section>
              }

              @if (ownAccessVisible()) {
                <!-- Porteur : ouvre sa partie confidentielle à cet associé sans quitter la conversation. -->
                <section class="mt-4 rounded-xl border border-border p-3 text-left" aria-labelledby="conv-own-confidential">
                  <p id="conv-own-confidential" class="flex items-center gap-1.5 text-sm font-semibold text-primary">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    Partie confidentielle de mon projet
                  </p>
                  <ng-container [ngTemplateOutlet]="confidentialOwner" />
                </section>
              }

              @if (!selectedProfile() && selectedConv()!.topic?.link) {
                <a [routerLink]="selectedConv()!.topic!.link" class="mt-4 block rounded-[10px] bg-accent px-4 py-2 text-center text-sm font-semibold text-white hover:bg-[#173bc3]">Voir l'annonce</a>
              } @else if (selectedConv()!.participantProfileId) {
                <a [routerLink]="['/profil', selectedConv()!.participantProfileId]" class="mt-4 block rounded-[10px] bg-accent px-4 py-2 text-center text-sm font-semibold text-white hover:bg-[#173bc3]">Voir le profil complet</a>
              }
            </div>
          } @else {
            <div class="p-5 text-center">
              <div class="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 21a8 8 0 0 0-16 0"/>
                  <circle cx="12" cy="8" r="4"/>
                </svg>
              </div>
              <h3 class="text-sm font-semibold">Profil du contact</h3>
              <p class="mt-1 text-sm leading-relaxed text-muted-foreground">Sélectionnez une conversation pour afficher le contexte du profil</p>
            </div>
          }
        </aside>

        <!-- LISTE DES CONVERSATIONS -->
        <aside class="order-1 flex min-h-0 w-full flex-shrink-0 flex-col overflow-hidden rounded-[1.125rem] bg-white ring-1 ring-border md:mr-3 md:w-72" [ngClass]="selectedConv() ? 'max-md:hidden' : ''">

        <div class="border-b border-border px-4 py-4">
          <h2 class="text-lg font-semibold">Messages</h2>
          <p class="text-sm text-muted-foreground mt-0.5">{{ conversations().length }} {{ conversations().length > 1 ? 'conversations' : 'conversation' }}</p>
        </div>

        <div class="flex-1 space-y-1 overflow-y-auto p-2">
          @for (conv of conversations(); track conv.id) {
            <button
              type="button"
              (click)="selectConversation(conv)"
              class="flex w-full items-center gap-3 rounded-[10px] px-3 py-3 text-left transition-colors"
              [ngClass]="selectedConv()?.id === conv.id ? 'bg-[#EAF0FF]' : 'hover:bg-secondary'"
              [attr.aria-current]="selectedConv()?.id === conv.id ? 'true' : null"
            >
              <app-avatar class="h-10 w-10 text-sm" [photoUrl]="conv.profile?.photoURL" [initials]="conv.initials" [name]="conv.name" />
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between mb-0.5">
                  <span class="font-semibold text-sm truncate">{{ conv.name }}</span>
                  <span class="text-sm text-muted-foreground flex-shrink-0 ml-2">{{ conv.time }}</span>
                </div>
                @if (conv.topic) {
                  <p class="truncate text-xs font-semibold text-accent">{{ conv.topic.label }}</p>
                }
                <p class="text-sm text-muted-foreground truncate">{{ conv.lastMessage }}</p>
              </div>
              @if (conv.unread > 0) {
                <span class="w-5 h-5 bg-accent text-white text-xs rounded-full flex items-center justify-center font-semibold flex-shrink-0 ml-1">
                  {{ conv.unread }}
                </span>
              }
            </button>
          } @empty {
            <div class="text-center py-12 text-muted-foreground px-6">
              <p class="font-semibold text-sm mb-1">Aucun message</p>
              <p class="text-sm">Contactez un profil depuis la recherche pour démarrer</p>
            </div>
          }
        </div>

      </aside>
      </div>

      </div>
    </div>
    }
    <ng-template #confidentialRequest>
      <p class="mt-1 text-sm text-muted-foreground">{{ accessLabel() }}</p>
      @if (partnerAccess() === 'approved' && partnerProject()?.ndaRequired && !partnerNdaAccepted()) {
        <button type="button" (click)="startConfidentialRequest()" [disabled]="accessBusy()" class="mt-2 block w-full rounded-[10px] border border-input bg-white px-3 py-2 text-center text-sm font-semibold text-primary hover:bg-secondary disabled:cursor-wait disabled:opacity-70">Lire et accepter l’engagement</button>
      } @else if (partnerAccess() === 'approved') {
        <a [routerLink]="['/profil', partnerProject()!.id]" class="mt-2 block text-sm font-semibold text-accent hover:underline">Lire la partie confidentielle <span aria-hidden="true">→</span></a>
      } @else if (partnerAccess() !== 'pending') {
        <button type="button" (click)="startConfidentialRequest()" [disabled]="accessBusy()" class="mt-2 block w-full rounded-[10px] border border-input bg-white px-3 py-2 text-center text-sm font-semibold text-primary hover:bg-secondary disabled:cursor-wait disabled:opacity-70">Demander les détails confidentiels</button>
        @if (partnerProject()?.ndaRequired) {
          <p class="mt-1.5 text-xs text-muted-foreground">Engagement de confidentialité à accepter, le porteur valide ensuite</p>
        }
      }
      @if (accessError() && !ndaOpen()) {
        <p class="mt-2 text-sm text-destructive" role="alert">{{ accessError() }}</p>
      }
    </ng-template>

    <ng-template #confidentialOwner>
      @switch (ownAccess()) {
        @case ('approved') {
          <p class="mt-1 text-sm text-muted-foreground">Ouverte à {{ selectedConv()?.name }}</p>
        }
        @case ('pending') {
          <p class="mt-1 text-sm text-muted-foreground">{{ selectedConv()?.name }} demande à lire la partie confidentielle</p>
          <div class="mt-2 flex gap-2">
            <button type="button" (click)="decideOwnAccess(true)" [disabled]="accessBusy()" class="flex-1 rounded-[10px] bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-70">Accepter</button>
            <button type="button" (click)="decideOwnAccess(false)" [disabled]="accessBusy()" class="flex-1 rounded-[10px] border border-input bg-white px-3 py-2 text-sm font-semibold text-primary hover:bg-secondary disabled:cursor-wait disabled:opacity-70">Refuser</button>
          </div>
        }
        @default {
          <p class="mt-1 text-sm text-muted-foreground">
            {{ myProjectNda() ? 'Il acceptera d’abord votre engagement de confidentialité' : 'Partagez les détails sensibles de votre projet quand vous le souhaitez' }}
          </p>
          <button type="button" (click)="openOwnConfidential()" [disabled]="accessBusy()" class="mt-2 block w-full rounded-[10px] border border-input bg-white px-3 py-2 text-center text-sm font-semibold text-primary hover:bg-secondary disabled:cursor-wait disabled:opacity-70">Ouvrir la partie confidentielle</button>
        }
      }
      @if (accessError() && !ndaOpen()) {
        <p class="mt-2 text-sm text-destructive" role="alert">{{ accessError() }}</p>
      }
    </ng-template>

    <dialog
      #ndaDialog
      class="m-auto w-[calc(100%_-_2rem)] max-w-2xl rounded-2xl border-0 bg-white p-0 shadow-2xl backdrop:bg-black/40"
      aria-labelledby="conv-nda-title"
      (close)="ndaOpen.set(false)"
      (click)="onNdaDialogClick($event)"
    >
      @if (ndaOpen()) {
        <div class="flex max-h-[85vh] flex-col">
          <div class="border-b border-border px-6 py-5">
            <h2 id="conv-nda-title" class="text-xl font-semibold text-primary">Engagement de confidentialité</h2>
            <p class="mt-1 text-sm text-muted-foreground">
              Le porteur de « {{ partnerProject()?.name }} » demande cet engagement avant de partager les détails de son projet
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
            @if (accessError()) {
              <p class="mt-2 text-sm text-destructive" role="alert">{{ accessError() }}</p>
            }
            <div class="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" (click)="closeNda()" class="rounded-lg border border-border px-4 py-2 text-sm font-semibold transition-colors hover:border-accent">
                Annuler
              </button>
              <button type="button" (click)="submitConfidentialRequest(true)" [disabled]="!ndaChecked() || accessBusy()" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50">
                {{ partnerAccess() === 'approved' ? 'Accepter et lire' : 'Accepter et envoyer ma demande' }}
              </button>
            </div>
          </div>
        </div>
      }
    </dialog>

    @if (quotaReached()) {
      <app-quota-limit-modal (closed)="quotaReached.set(false)" />
    }
    @if (contactGate(); as kind) {
      <app-contact-gate-modal [kind]="kind" [returnTo]="currentUrl()" [returnName]="selectedProfile()?.displayName ?? null" (closed)="contactGate.set(null)" />
    }
  `
})
export class MessagesComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  // Retour vers cette conversation après avoir complété son projet ou son profil d'associé.
  currentUrl(): string {
    return this.router.url;
  }
  private readonly auth = inject(AuthService);
  readonly canSeeReasons = computed(() => canSeeMatchReasons(this.auth.plan()));
  readonly reasonsUpsell = MATCH_REASONS_UPSELL;
  private readonly messagingService = inject(MessagingService);
  private readonly matchingService = inject(MatchingService);
  private readonly projects = inject(ProjectService);
  private readonly projectAccess = inject(ProjectAccessService);
  private readonly maService = inject(MaService);

  readonly conversations = signal<ConversationPreview[]>([]);
  readonly conversationsLoaded = signal(false);
  readonly associatesEnabled = FEATURES.associates;
  readonly isPro = computed(() => this.auth.currentUser()?.profileType === 'pro');

  private readonly requestedConversationId = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('conversation'))),
    { initialValue: null }
  );

  readonly selectedConversationId = signal<string | null>(null);
  // Lien « Messages » (menu, barre du haut) depuis une conversation ouverte : retour à la liste, comme « ← Messages ».
  private readonly clearOnParamRemoval = effect(() => {
    if (this.requestedConversationId() === null) {
      untracked(() => this.selectedConversationId.set(null));
    }
  }, { allowSignalWrites: true });
  readonly selectedConv = computed(() => {
    const activeId = this.requestedConversationId() ?? this.selectedConversationId();
    return activeId ? this.conversations().find(conv => conv.id === activeId) ?? null : null;
  });
  readonly selectedProfile = computed(() => {
    const activeConversation = this.selectedConv();
    return activeConversation?.profile ?? findMarketplaceProfileById(activeConversation?.participantProfileId ?? '');
  });
  // Score calculé à l'ouverture d'une conversation ; null quand il n'a pas de sens (deux talents, acheteur...).
  readonly selectedCompatibility = signal<{ score: number; reasons: string[] } | null>(null);
  private readonly selectedCompatibilityEffect = effect(() => {
    const participantId = this.selectedConv()?.participantProfileId;
    this.selectedCompatibility.set(null);

    if (participantId) {
      void this.loadCompatibility(participantId);
    }
  }, { allowSignalWrites: true });
  // Projet de l'interlocuteur (porteur) et état de ma demande d'accès à sa partie confidentielle.
  readonly partnerProject = signal<PartnerProject | null>(null);
  readonly partnerAccess = signal<'none' | 'pending' | 'approved' | 'refused'>('none');
  readonly partnerNdaAccepted = signal(false);
  readonly accessBusy = signal(false);
  readonly accessError = signal('');
  // Porteur : mon projet et la demande de cet interlocuteur (associé) sur sa partie confidentielle.
  private myProject: { id: string; name: string; ndaRequired: boolean } | null | undefined;
  readonly myProjectNda = signal(false);
  readonly ownAccessVisible = signal(false);
  readonly ownAccess = signal<'none' | 'pending' | 'approved' | 'refused'>('none');
  private ownRequestId: string | null = null;
  @ViewChild('ndaDialog') private ndaDialog?: ElementRef<HTMLDialogElement>;
  readonly ndaOpen = signal(false);
  readonly ndaChecked = signal(false);
  readonly ndaVersion = NDA_VERSION;
  readonly ndaText = computed(() => ndaArticles({
    ownerName: this.partnerProject()?.ownerName ?? 'le porteur de projet',
    associateName: this.auth.currentUser()?.displayName ?? 'l’associé',
    projectName: this.partnerProject()?.name ?? 'le projet',
  }, this.partnerProject()?.ndaOptions ?? DEFAULT_NDA_OPTIONS));
  readonly accessLabel = computed(() => ({
    none: 'Le détail du projet est confidentiel. L’accès est accordé par le porteur',
    pending: 'Demande envoyée, en attente de la réponse du porteur',
    approved: 'Accès accordé par le porteur',
    refused: 'Le porteur n’a pas donné suite à votre demande',
  })[this.partnerAccess()]);
  private readonly partnerProjectEffect = effect(() => {
    const participantId = this.selectedConv()?.participantProfileId;
    const profile = this.selectedProfile();
    this.partnerProject.set(null);
    this.partnerAccess.set('none');
    this.partnerNdaAccepted.set(false);
    this.ownAccessVisible.set(false);
    this.ownAccess.set('none');
    this.accessError.set('');
    if (participantId) {
      void this.loadPartnerProject(participantId, profile);
    }
  }, { allowSignalWrites: true });
  readonly selectedProfileSkills = computed(() => this.selectedProfile()?.skills.slice(0, 4) ?? []);
  // Informations utiles du contact (type de profil, secteur et budget M&A), sans le plan ni la ville déjà affichée.
  readonly contactFacts = computed(() =>
    (this.selectedProfile()?.quickInfo ?? []).filter(fact => fact.label !== 'Plan' && fact.label !== 'Localisation' && fact.label !== 'Disponibilité')
  );
  readonly newMessage = signal('');
  readonly sendError = this.messagingService.lastError;
  // Nouveau contact refusé (offre FREE) : fenêtre des offres plutôt qu'un compteur permanent.
  readonly quotaReached = this.messagingService.quotaReached;
  readonly contactGate = this.messagingService.contactGate;
  readonly emojiPickerOpen = signal(false);

  readonly localMessages = signal<Record<string, ConversationMessage[]>>({});
  readonly activeMessages = computed<ConversationMessage[]>(() => {
    const activeId = this.selectedConv()?.id;
    return activeId ? this.localMessages()[activeId] ?? [] : [];
  });

  private readonly requestedConversationEffect = effect(() => {
    const requestedId = this.requestedConversationId();
    const requestedConversation = requestedId
      ? this.conversations().find(conversation => conversation.id === requestedId)
      : null;

    if (!requestedConversation) {
      return;
    }

    this.selectedConversationId.set(requestedConversation.id);

    if (requestedConversation.unread > 0) {
      this.markConversationAsRead(requestedConversation.id);
    }
  }, { allowSignalWrites: true });

  readonly emojis = ['😀', '😊', '😂', '❤️', '👍', '🎉', '🙏', '🤝', '💡', '🚀', '✅', '👋', '🔥', '💪', '🙌', '😎'];

  ngOnInit(): void {
    void this.loadConversations();
  }

  @HostListener('document:click')
  closeEmojiPicker(): void {
    this.emojiPickerOpen.set(false);
  }

  // Téléphones : retour à la liste des conversations.
  backToList(): void {
    this.selectedConversationId.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { conversation: null }, queryParamsHandling: 'merge' });
  }

  selectConversation(conv: ConversationPreview): void {
    this.selectedConversationId.set(conv.id);
    this.markConversationAsRead(conv.id);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { conversation: conv.id },
      queryParamsHandling: 'merge',
    });
    this.emojiPickerOpen.set(false);
  }

  toggleEmojiPicker(event: Event): void {
    event.stopPropagation();
    this.emojiPickerOpen.update(v => !v);
  }

  insertEmoji(emoji: string): void {
    this.newMessage.update(v => v + emoji);
    this.emojiPickerOpen.set(false);
  }

  async sendMessage(): Promise<void> {
    const content = this.newMessage().trim();
    const active = this.selectedConv();
    const activeId = active?.id;
    const user = this.auth.currentUser();

    if (!content || !activeId || !user) {
      return;
    }

    if (active?.draft) {
      const createdId = await this.messagingService.ensureConversationWithProfile(user, active.participantProfileId);

      if (!createdId) {
        return;
      }

      // Mode démo : rien n'est créé côté serveur, le message reste affiché dans le brouillon.
      if (createdId === activeId) {
        const local = await this.messagingService.sendThreadMessage(activeId, user.uid, content);
        if (local) {
          this.localMessages.update(messagesByConversation => ({ ...messagesByConversation, [activeId]: [...(messagesByConversation[activeId] ?? []), local] }));
          this.conversations.update(conversations => conversations.map(conversation =>
            conversation.id === activeId ? { ...conversation, lastMessage: local.content, time: local.time } : conversation
          ));
          this.newMessage.set('');
        }
        return;
      }

      const sent = await this.messagingService.sendThreadMessage(createdId, user.uid, content);

      if (!sent) {
        return;
      }

      this.newMessage.set('');
      await this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { conversation: createdId },
        queryParamsHandling: 'merge',
      });
      await this.loadConversations();
      return;
    }

    const message = await this.messagingService.sendThreadMessage(activeId, user.uid, content);

    if (!message) {
      return;
    }

    this.localMessages.update(messagesByConversation => ({
      ...messagesByConversation,
      [activeId]: [...(messagesByConversation[activeId] ?? []), message],
    }));
    this.conversations.update(conversations => conversations.map(conversation =>
      conversation.id === activeId
        ? { ...conversation, lastMessage: message.content, time: message.time }
        : conversation
    ));
    this.newMessage.set('');
  }

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) {
      console.log('Fichier sélectionné :', file.name);
    }
  }

  private async loadPartnerProject(participantId: string, profile: MarketplaceProfile | undefined): Promise<void> {
    const project = await this.projects.getOwnedProject(participantId);
    if (this.selectedConv()?.participantProfileId !== participantId) {
      return;
    }
    if (project) {
      this.partnerProject.set({
        id: project.id,
        name: project.name,
        tags: [project.sector, this.stageLabel(project.stage)].filter(Boolean),
        lookingFor: (project.lookingFor.length ? project.lookingFor : project.skillsNeeded).slice(0, 3).join(', '),
        hasConfidential: true,
        ndaRequired: project.ndaRequired,
        ndaOptions: project.ndaOptions,
        ownerName: this.selectedConv()?.name ?? 'Porteur de projet',
      });
    } else if (profile?.profileType === 'entrepreneur') {
      // Mode démo ou fiche chargée par le projet : les informations publiques de la fiche suffisent.
      this.partnerProject.set({
        id: profile.projectId ?? profile.id,
        name: profile.displayName,
        tags: [profile.sector, profile.stage].filter(Boolean),
        lookingFor: profile.lookingFor.slice(0, 3).join(', '),
        hasConfidential: profile.hasConfidential !== false,
        ndaRequired: profile.ndaRequired === true,
        ndaOptions: profile.ndaOptions ?? DEFAULT_NDA_OPTIONS,
        ownerName: profile.ownerName ?? profile.displayName,
      });
    } else {
      await this.loadOwnAccess(participantId, profile);
      return;
    }
    await this.refreshPartnerAccess();
  }

  private async refreshPartnerAccess(): Promise<void> {
    const project = this.partnerProject();
    if (!project) {
      return;
    }
    const request = await this.projectAccess.getMyRequest(project.id);
    if (this.partnerProject()?.id !== project.id) {
      return;
    }
    this.partnerAccess.set(request?.status ?? 'none');
    this.partnerNdaAccepted.set(Boolean(request?.ndaAcceptedAt));
  }

  // Associé : demande la partie confidentielle depuis la conversation (engagement d'abord s'il est exigé).
  startConfidentialRequest(): void {
    this.accessError.set('');
    if (this.partnerProject()?.ndaRequired) {
      this.ndaChecked.set(false);
      this.ndaOpen.set(true);
      this.ndaDialog?.nativeElement.showModal();
      return;
    }
    void this.submitConfidentialRequest(false);
  }

  closeNda(): void {
    this.ndaDialog?.nativeElement.close();
    this.ndaOpen.set(false);
  }

  onNdaDialogClick(event: MouseEvent): void {
    if (event.target === this.ndaDialog?.nativeElement) {
      this.closeNda();
    }
  }

  async submitConfidentialRequest(acceptNda: boolean): Promise<void> {
    const project = this.partnerProject();
    if (!project || this.accessBusy()) {
      return;
    }
    this.accessBusy.set(true);
    this.accessError.set('');
    try {
      const result = await this.projectAccess.requestAccess(project.id, acceptNda, project.ndaRequired, {
        projectName: project.name,
        ownerName: project.ownerName,
        ndaOptions: project.ndaOptions,
      });
      if (!result.success) {
        this.accessError.set(result.message ?? "La demande n'a pas pu être envoyée.");
        return;
      }
      this.closeNda();
      await this.refreshPartnerAccess();
    } finally {
      this.accessBusy.set(false);
    }
  }

  // Porteur : bloc affiché quand l'interlocuteur est un associé et que j'ai un projet.
  private async loadOwnAccess(participantId: string, profile: MarketplaceProfile | undefined): Promise<void> {
    const uid = this.auth.currentUser()?.uid;
    const topicLink = this.selectedConv()?.topic?.link ?? '';
    if (!uid || !FEATURES.associates || this.isPro() || topicLink.startsWith('/ma/') || topicLink.startsWith('/pros')
      || (profile && profile.profileType !== 'talent')) {
      return;
    }
    if (this.myProject === undefined) {
      const owned = await this.projects.getOwnedProject(uid);
      this.myProject = owned ? { id: owned.id, name: owned.name, ndaRequired: owned.ndaRequired } : null;
    }
    if (!this.myProject || this.selectedConv()?.participantProfileId !== participantId) {
      return;
    }
    const requests = await this.projectAccess.listForProject(this.myProject.id);
    if (this.selectedConv()?.participantProfileId !== participantId) {
      return;
    }
    const request = requests.find(item => item.requesterId === participantId) ?? null;
    this.ownRequestId = request?.id ?? null;
    this.ownAccess.set(request?.status ?? 'none');
    this.myProjectNda.set(this.myProject.ndaRequired);
    this.ownAccessVisible.set(true);
  }

  async openOwnConfidential(): Promise<void> {
    const participantId = this.selectedConv()?.participantProfileId;
    if (!participantId || !this.myProject || this.accessBusy()) {
      return;
    }
    this.accessBusy.set(true);
    this.accessError.set('');
    try {
      const result = await this.projectAccess.inviteToProject(participantId, { id: this.myProject.id, name: this.myProject.name });
      if (!result.success) {
        this.accessError.set(result.message ?? "La partie confidentielle n'a pas pu être ouverte.");
        return;
      }
      this.ownAccess.set('approved');
    } finally {
      this.accessBusy.set(false);
    }
  }

  async decideOwnAccess(approve: boolean): Promise<void> {
    if (!this.ownRequestId || this.accessBusy()) {
      return;
    }
    this.accessBusy.set(true);
    this.accessError.set('');
    try {
      const done = await this.projectAccess.decide(this.ownRequestId, approve);
      if (!done) {
        this.accessError.set('La réponse n’a pas pu être enregistrée. Réessayez dans un instant.');
        return;
      }
      this.ownAccess.set(approve ? 'approved' : 'refused');
    } finally {
      this.accessBusy.set(false);
    }
  }

  private stageLabel(stage: string): string {
    return projectStageLabel(stage) || stage;
  }

  private async loadCompatibility(participantId: string): Promise<void> {
    const profile = await this.matchingService.getMarketplaceProfileById(participantId);

    if (this.selectedConv()?.participantProfileId === participantId) {
      this.selectedCompatibility.set(profile?.matchReasons ? { score: profile.match, reasons: profile.matchReasons } : null);
    }
  }

  private async loadConversations(): Promise<void> {
    await this.auth.ensureSessionReady();
    const user = this.auth.currentUser();

    if (!user) {
      return;
    }

    this.messagingService.lastError.set('');
    void this.messagingService.refreshQuota();
    const requestedConversationOrProfileId = this.requestedConversationId();
    let threads = await this.messagingService.getConversationThreads(user);
    let selectedConversationId = requestedConversationOrProfileId;

    let draft: ConversationPreview | null = null;

    if (
      requestedConversationOrProfileId &&
      !threads.some(thread => thread.id === requestedConversationOrProfileId)
    ) {
      // Ouvrir la messagerie depuis un profil ne crée rien : la conversation n'existe qu'au premier message envoyé.
      const participantId = await this.messagingService.resolveConversationParticipantId(requestedConversationOrProfileId);
      const existing = threads.find(thread => thread.participantProfileId === participantId);

      if (existing) {
        selectedConversationId = existing.id;
        await this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { conversation: existing.id },
          queryParamsHandling: 'merge',
        });
      } else if (participantId !== user.uid) {
        const profile = await this.matchingService.getMarketplaceProfileById(participantId, false);
        // Depuis une annonce débloquée (?annonce=<id>) : la fiche du cédant n'est lisible qu'une fois la conversation
        // ouverte, le brouillon se présente donc avec l'entreprise.
        const listingId = this.route.snapshot.queryParamMap.get('annonce');
        // Dossier débloqué d'abord : il reste lisible si l'annonce a été retirée ou vendue depuis.
        const listing = listingId
          ? (await this.maService.getListingDetail(listingId)) ?? (await this.maService.getPublicListing(listingId))
          : undefined;

        if (listing) {
          const title = listing.title || [listing.sector, listing.region].filter(Boolean).join(', ');
          draft = {
            id: requestedConversationOrProfileId,
            participantProfileId: participantId,
            name: profile?.displayName ?? 'Cédant',
            initials: profile?.initials ?? 'C',
            lastMessage: 'Nouvelle conversation',
            time: '',
            unread: 0,
            profile,
            messages: [],
            topic: { label: `Entreprise : ${title}`, link: `/ma/annonce/${listing.id}` },
            draft: true,
          };
        } else if (profile) {
          draft = {
            id: requestedConversationOrProfileId,
            participantProfileId: participantId,
            name: profile.displayName,
            initials: profile.initials,
            lastMessage: 'Nouvelle conversation',
            time: '',
            unread: 0,
            profile,
            messages: [],
            // Même repère que les conversations existantes : « Projet et associés » ou « Professionnel ».
            topic: profile.profileType === 'pro'
              ? { label: 'Professionnel', link: null }
              : profile.profileType === 'talent' || profile.profileType === 'entrepreneur'
                ? { label: 'Projet et associés', link: null }
                : undefined,
            draft: true,
          };
        } else {
          selectedConversationId = null;
        }
      }
    }

    this.conversations.set([...(draft ? [draft] : []), ...threads.map(thread => this.toPreview(thread))]);
    this.conversationsLoaded.set(true);
    this.localMessages.set(threads.reduce<Record<string, ConversationMessage[]>>((messagesByConversation, thread) => {
      messagesByConversation[thread.id] = [...thread.messages];
      return messagesByConversation;
    }, {}));

    if (selectedConversationId) {
      this.selectedConversationId.set(selectedConversationId);
      if (!draft) {
        this.markConversationAsRead(selectedConversationId);
      }
    }
  }

  private markConversationAsRead(conversationId: string): void {
    const user = this.auth.currentUser();

    if (!user) {
      return;
    }

    this.conversations.update(conversations => conversations.map(conversation =>
      conversation.id === conversationId ? { ...conversation, unread: 0 } : conversation
    ));
    void this.messagingService.markAsRead(conversationId, user.uid);
  }

  private toPreview(thread: ConversationThread): ConversationPreview {
    return {
      id: thread.id,
      participantProfileId: thread.participantProfileId,
      name: thread.participantName,
      initials: thread.participantInitials,
      lastMessage: thread.lastMessage,
      time: thread.time,
      unread: thread.unread,
      profile: thread.profile,
      messages: thread.messages,
      topic: thread.topic,
    };
  }
}
