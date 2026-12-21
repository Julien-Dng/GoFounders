import { FRANCE_ENTIERE, REGION_CHOICES, isRegionChoice } from '../../../core/config/places';
import { SECTORS, isSector } from '../../../core/config/sectors';
import { FEATURES } from '../../../core/config/features';
import { ChangeDetectionStrategy, Component, WritableSignal, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MaListingStatus } from '../../../core/models/ma-listing.model';
import { AuthService } from '../../../core/services/auth.service';
import { NavStateService } from '../../../core/services/nav-state.service';
import { MaService } from '../../../core/services/ma.service';
import { canPublishMa } from '../../../core/models/user.model';
import { AiService, MaListingDraft, MaListingImprovement } from '../../../core/services/ai.service';
import { LISTING_AI_LIMIT } from '../../../core/config/offers';
import {
  ACQUISITION_CHANNELS,
  INCLUDED_ASSETS,
  LISTING_TYPES,
  ListingType,
  RevenuePoint,
  labelOf,
  lastGrowth,
  revenueSeries,
} from '../../../core/ma/listing-options';
import { formatMultiple } from '../../../core/ma/listing-metrics';
import {
  ACTIVITY_KINDS,
  ActivityKind,
  KIND_METRICS,
  LICENCES,
  LicenceKind,
  METRIC_DEFS,
  NumericMetricKey,
  SectorMetrics,
  guessActivityKind,
  hasLicence,
  isActivityKind,
  parseSectorMetrics,
  showsVisitors,
} from '../../../core/ma/activity-kinds';
import { DEFAULT_NDA_OPTIONS, NdaOptions, parseNdaOptions } from '../../../core/legal/nda';
import { NdaOptionsComponent } from '../../../shared/components/nda-options/nda-options.component';
import { CONFIDENTIALITY_MODES, ConfidentialityMode, isConfidentialityMode } from '../../../core/ma/confidentiality';
import { PHOTO_ACCEPT, blobToDataUrl, compressImage } from '../../../core/media/compress-image';
import { ListingCoverComponent } from '../../../shared/components/listing-cover/listing-cover.component';

@Component({
  selector: 'app-ma-deposer',
  standalone: true,
  imports: [RouterLink, NdaOptionsComponent, ListingCoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-14 pt-20 sm:px-6 sm:pt-24 lg:px-8">
      <div class="mx-auto max-w-4xl">
        <div class="mb-5 sm:mb-8">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="eyebrow">Transmission d'entreprise</p>
              <h1 class="mb-2 mt-2 text-2xl font-semibold text-primary sm:text-4xl">{{ pageTitle() }}</h1>
            </div>
            <a routerLink="/ma/mes-annonces" class="mt-1 flex-shrink-0 text-sm font-medium text-accent hover:underline sm:mt-6">Mes annonces</a>
          </div>
          <p class="text-sm text-muted-foreground sm:text-base">{{ pageIntro() }}</p>
        </div>

        <!-- Statut de l'annonce ouverte : brouillon, à corriger (motif), refusée (rien à modifier). -->
        @if (listingStatus() === 'changes_requested') {
          <div class="mb-5 max-w-4xl rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-amber-900" role="status">
            <p class="font-semibold">À corriger avant publication</p>
            @if (moderationNote()) {
              <p class="mt-1 text-sm">Motif : {{ moderationNote() }}</p>
            }
            <p class="mt-1 text-sm">Modifiez votre annonce, puis renvoyez-la en relecture depuis la dernière étape</p>
          </div>
        } @else if (listingStatus() === 'draft') {
          <p class="mb-5 max-w-4xl rounded-2xl bg-white px-5 py-3 text-sm text-muted-foreground ring-1 ring-border">Brouillon : visible par vous seul. Enregistrez quand vous voulez, rien n'est envoyé avant la dernière étape</p>
        }
        @if (draftMessage()) {
          <p class="mb-5 max-w-4xl rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-medium text-emerald-800" role="status">{{ draftMessage() }}</p>
        }

        <!-- Téléphones : numéro et nom de l'étape au-dessus de la frise. -->
        <p class="mb-2 text-base font-semibold text-primary sm:hidden"><span class="tabular text-accent">{{ currentStep() }}/{{ totalSteps }}</span> · {{ stepLabels[currentStep() - 1] }}</p>
        <div class="mb-5 h-2 overflow-hidden rounded-full bg-white ring-1 ring-border sm:hidden" role="progressbar" [attr.aria-valuenow]="currentStep()" aria-valuemin="1" [attr.aria-valuemax]="totalSteps" aria-label="Avancement du dépôt">
          <div class="h-full rounded-full bg-accent transition-all" [style.width.%]="currentStep() / totalSteps * 100"></div>
        </div>
        <!-- Étapes : on revient librement sur une étape déjà vue. -->
        <!-- Frise V3 : une barre par étape, cliquable pour revenir sur une étape déjà vue. -->
        <ol class="mb-8 hidden gap-2 sm:grid" [style.grid-template-columns]="'repeat(' + totalSteps + ', minmax(0, 1fr))'" aria-label="Étapes du dépôt">
          @for (label of stepLabels; track label; let i = $index) {
            <li>
              <button type="button" (click)="goToStep(i + 1)" [disabled]="i + 1 > maxStepReached()" [attr.aria-current]="currentStep() === i + 1 ? 'step' : null"
                      class="group block w-full text-left disabled:cursor-default">
                <span class="block h-1 rounded-full transition-colors" [class]="i + 1 <= currentStep() ? 'bg-accent' : 'bg-[#DCE3F2] group-enabled:group-hover:bg-accent/40'" aria-hidden="true"></span>
                <span class="mt-2 block truncate text-xs font-semibold" [class]="currentStep() === i + 1 ? 'text-accent' : 'text-muted-foreground'"><span class="sr-only">Étape {{ i + 1 }} : </span>{{ label }}</span>
              </button>
            </li>
          }
        </ol>

        <div class="rounded-[1.125rem] bg-white ring-1 ring-border p-4 sm:p-10">
          @if (!canPublish()) {
            <div class="text-center">
              <h2 class="mb-2 text-2xl font-semibold">{{ proAccountOffered ? 'Compte pro requis' : 'Bientôt pour les cabinets' }}</h2>
              <p class="mx-auto mb-6 max-w-xl text-muted-foreground">
                @if (proAccountOffered) {
                  Pour publier des annonces pour vos clients et contacter les repreneurs, activez un compte pro
                } @else {
                  La publication d'annonces pour le compte de vos clients sera bientôt proposée aux cabinets. Écrivez-nous si vous êtes intéressé
                }
              </p>
              @if (proAccountOffered) {
                <a routerLink="/tarifs" fragment="pros" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Voir les offres professionnelles</a>
              } @else {
                <a routerLink="/contact" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Nous contacter</a>
              }
            </div>
          } @else if (listingStatus() === 'refused') {
            <div class="text-center">
              <h2 class="mb-2 text-2xl font-semibold">Annonce refusée</h2>
              @if (moderationNote()) {
                <p class="mx-auto mb-2 max-w-xl text-muted-foreground">Motif : {{ moderationNote() }}</p>
              }
              <p class="mx-auto mb-6 max-w-xl text-muted-foreground">Cette décision est définitive : l'annonce ne peut pas être modifiée ni republiée. Si vous pensez qu'il s'agit d'une erreur, écrivez-nous</p>
              <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Nous contacter</a>
            </div>
          } @else if (!checkoutRequested()) {
            <div class="space-y-8">
              @if (currentStep() === 1) {
                <div class="rounded-2xl border border-accent/20 bg-accent/[0.04] p-4 sm:p-5">
                  <!-- Téléphones : aide de l'IA repliée (optionnelle). -->
                  <button type="button" (click)="aiOpen.set(!aiOpen())" [attr.aria-expanded]="aiOpen()" class="flex w-full items-center gap-2 text-left sm:pointer-events-none">
                    <svg class="text-accent" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="m12 3-1.9 5.1L5 10l5.1 1.9L12 17l1.9-5.1L19 10l-5.1-1.9z"/>
                    </svg>
                    <h2 class="flex-1 text-base font-semibold text-primary sm:text-lg"><span class="sm:hidden">Gagner du temps avec l'IA <span class="font-normal text-muted-foreground">(optionnel)</span></span><span class="hidden sm:inline">{{ aiMode() === 'improve' ? "Améliorer mon annonce avec l'IA" : "Préparer mon annonce avec l'IA" }}</span></h2>
                    <svg class="flex-shrink-0 transition-transform sm:hidden" [class.rotate-180]="aiOpen()" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  </button>
                  <div [class]="aiOpen() || aiApplied() || aiError() || aiProposal() ? '' : 'hidden sm:block'">
                  @if (aiMode() === 'improve') {
                    <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
                      L'IA propose un titre plus attractif, reformule l'accroche et la description, fait ressortir vos points forts, repère ce qui
                      pourrait permettre de vous reconnaître et liste ce qui manque. Rien n'est remplacé sans votre accord
                    </p>
                    <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p class="text-sm text-muted-foreground">{{ aiUsesLabel() }}</p>
                      <div class="flex flex-wrap items-center gap-3">
                        <button type="button" (click)="aiForceDraft.set(true)" class="text-sm font-semibold text-accent hover:underline">Repartir d'une description libre</button>
                        <button type="button" (click)="improveWithAi()" [disabled]="aiLoading() || aiUsesLeft() === 0" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50">
                          {{ aiLoading() ? 'Amélioration…' : 'Améliorer mon annonce' }}
                        </button>
                      </div>
                    </div>
                  } @else {
                    <p class="mt-1 text-sm leading-relaxed text-muted-foreground">
                      Décrivez votre entreprise comme à un ami : activité, chiffres, clients, raison de la vente. L'IA rédige une annonce anonymisée,
                      remplit le formulaire et vous signale ce qui pourrait permettre de vous reconnaître. Vous relisez et modifiez tout avant de publier.
                    </p>
                    <label for="ai-description" class="sr-only">Description libre de votre entreprise</label>
                    <textarea
                      id="ai-description"
                      rows="5"
                      maxlength="6000"
                      [value]="aiInput()"
                      (input)="aiInput.set($any($event.target).value)"
                      class="mt-3 w-full resize-y rounded-[10px] border border-input bg-white px-4 py-3 text-sm outline-none focus:border-accent"
                      placeholder="Ex. : Boutique Shopify de décoration créée en 2021, 180 k€ de CA l'an dernier, environ 25 % de marge, 3 000 clients dont 40 % reviennent. Je vends pour me consacrer à un nouveau projet, idéalement entre 150 et 220 k€."
                    ></textarea>
                    <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p class="text-sm text-muted-foreground">{{ aiUsesLabel() }}. Votre texte n'est pas publié tel quel</p>
                      <div class="flex flex-wrap items-center gap-3">
                        @if (aiForceDraft()) {
                          <button type="button" (click)="aiForceDraft.set(false)" class="text-sm font-semibold text-accent hover:underline">Améliorer plutôt l'annonce actuelle</button>
                        }
                        <button
                          type="button"
                          (click)="prepareWithAi()"
                          [disabled]="aiLoading() || aiInput().trim().length < 40 || aiUsesLeft() === 0"
                          class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {{ aiLoading() ? 'Préparation…' : 'Préparer mon annonce' }}
                        </button>
                      </div>
                    </div>
                  }
                  @if (aiError()) {
                    <p class="mt-3 text-sm text-destructive" role="alert">{{ aiError() }}</p>
                  }
                  @if (aiDetails().length > 0) {
                    <div class="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
                      <div class="mb-2 font-semibold text-amber-900">Attention : ces éléments pourraient permettre de vous reconnaître</div>
                      <ul class="space-y-1 text-amber-900/85">
                        @for (detail of aiDetails(); track detail.excerpt) {
                          <li>« {{ detail.excerpt }} » : {{ detail.reason }}</li>
                        }
                      </ul>
                      <p class="mt-2 text-sm text-amber-900/70">Les textes proposés les ont retirés. Vérifiez qu'il n'en reste aucun avant de publier, ou gardez-les pour le dossier confidentiel</p>
                    </div>
                  } @else if (aiApplied() && !aiProposal()) {
                    <p class="mt-3 text-sm text-emerald-700" role="status">Annonce préparée : relisez les champs ci-dessous et à chaque étape</p>
                  }
                  @if (aiProposal(); as proposal) {
                    <div class="mt-4 space-y-4" role="status">
                      @for (field of aiProposalFields(); track field.key) {
                        @if (field.value) {
                          <div class="rounded-xl bg-white p-4 ring-1 ring-border">
                            <div class="flex items-center justify-between gap-3">
                              <h3 class="text-sm font-semibold text-primary">{{ field.label }} proposé{{ field.key === 'title' ? '' : 'e' }}</h3>
                              @if (aiUsed().includes(field.key)) {
                                <span class="text-sm font-semibold text-emerald-700">Utilisé{{ field.key === 'title' ? '' : 'e' }}</span>
                              } @else {
                                <button type="button" (click)="useProposal(field.key)" class="rounded-[10px] border border-input bg-white px-3 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-secondary">Utiliser</button>
                              }
                            </div>
                            <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/85">{{ field.value }}</p>
                          </div>
                        }
                      }
                      <div class="grid gap-4 sm:grid-cols-2">
                        @if (proposal.strengths.length > 0) {
                          <div class="rounded-xl bg-white p-4 ring-1 ring-border">
                            <h3 class="text-sm font-semibold text-primary">Points forts à mettre en avant</h3>
                            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-foreground/85">
                              @for (point of proposal.strengths; track point) {
                                <li>{{ point }}</li>
                              }
                            </ul>
                          </div>
                        }
                        @if (proposal.missing_info.length > 0) {
                          <div class="rounded-xl bg-white p-4 ring-1 ring-border">
                            <h3 class="text-sm font-semibold text-primary">Ce qui manque encore</h3>
                            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-foreground/85">
                              @for (point of proposal.missing_info; track point) {
                                <li>{{ point }}</li>
                              }
                            </ul>
                          </div>
                        }
                      </div>
                    </div>
                  }
                  </div>
                </div>
              }
              @switch (currentStep()) {
                @case (1) {
                  <div>
                    <h2 class="mb-2 text-2xl">1. Informations générales</h2>
                    <p class="mb-6 text-muted-foreground">Décrivez rapidement l'activité que vous souhaitez mettre en vente</p>
                    <div class="grid gap-5 sm:grid-cols-2">
                      <label class="space-y-2">
                        <span class="font-semibold">Secteur<span class="text-destructive" aria-hidden="true"> *</span></span>
                        <select aria-required="true" [attr.aria-invalid]="sectorMissing() ? 'true' : null" (change)="chooseSector($any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20">
                          <option value="" [selected]="!sector()">Choisir un secteur</option>
                          @if (sector() && !isSector(sector())) {
                            <option [value]="sector()" selected>Ancienne saisie : {{ sector() }}</option>
                          }
                          @for (option of sectors; track option) {
                            <option [value]="option" [selected]="option === sector()">{{ option }}</option>
                          }
                        </select>
                        @if (sectorMissing()) {
                          <span class="block text-sm text-destructive" role="alert">Choisissez le secteur avant d'envoyer l'annonce</span>
                        }
                      </label>
                      <label class="space-y-2">
                        <span class="font-semibold">Région</span>
                        <select (change)="region.set($any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20">
                          <option value="" [selected]="!region()">Choisir une région</option>
                          @if (region() && !isRegionChoice(region())) {
                            <option [value]="region()" selected>Ancienne saisie : {{ region() }}</option>
                          }
                          @for (option of regionChoices; track option) {
                            <option [value]="option" [selected]="option === region()">{{ option }}</option>
                          }
                        </select>
                      </label>
                      <label class="space-y-2 sm:col-span-2">
                        <span class="font-semibold">Type d'activité <span class="font-normal text-muted-foreground">(adapte les indicateurs demandés à l'étape 3)</span></span>
                        <select (change)="chooseKind($any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20">
                          @for (kind of activityKinds; track kind.value) {
                            <option [value]="kind.value" [selected]="kind.value === activityKind()">{{ kind.label }}</option>
                          }
                        </select>
                      </label>
                      <fieldset class="sm:col-span-2">
                        <legend class="mb-2 font-semibold">Type de cession</legend>
                        <div class="grid gap-3 sm:grid-cols-3">
                          @for (option of listingTypes; track option.value) {
                            <label class="flex cursor-pointer flex-col rounded-xl p-4 ring-1 transition-colors" [class]="listingType() === option.value ? 'bg-accent/[0.06] ring-2 ring-accent' : 'bg-white ring-border hover:ring-accent/40'">
                              <span class="flex items-center gap-2 font-semibold text-primary">
                                <input type="radio" name="listing-type" [value]="option.value" [checked]="listingType() === option.value" (change)="listingType.set(option.value)" class="accent-[#2450E8]">
                                {{ option.label }}
                              </span>
                              <span class="mt-1 text-sm text-muted-foreground">{{ option.hint }}</span>
                            </label>
                          }
                        </div>
                      </fieldset>
                      <label class="space-y-2 sm:col-span-2">
                        <span class="font-semibold">Titre de l'annonce <span class="font-normal text-muted-foreground">(court, visible par tous)</span></span>
                        <input type="text" maxlength="80" [value]="listingTitle()" (input)="listingTitle.set($any($event.target).value)" placeholder="Ex. Logiciel de signature pour agences immobilières" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20">
                        <span class="block text-sm text-muted-foreground">Dites précisément l'activité, sans nom d'entreprise ni ville</span>
                      </label>
                      <label class="space-y-2 sm:col-span-2">
                        <span class="font-semibold">Accroche publique <span class="font-normal text-muted-foreground">(visible par tous, sans détail identifiant)</span></span>
                        <textarea rows="2" maxlength="220" [value]="teaser()" (input)="teaser.set($any($event.target).value)" placeholder="Boutique en ligne de décoration rentable, clientèle fidèle." class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-none"></textarea>
                      </label>
                      <label class="space-y-2 sm:col-span-2">
                        <span class="font-semibold">Description détaillée <span class="font-normal text-muted-foreground">(réservée aux repreneurs avec un accès)</span></span>
                        <textarea rows="5" maxlength="1500" [value]="details()" (input)="details.set($any($event.target).value)" placeholder="Activité, clients, modèle économique, organisation." class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-y"></textarea>
                      </label>
                      <label class="space-y-2 sm:col-span-2">
                        <span class="font-semibold">Raison de la cession <span class="font-normal text-muted-foreground">(réservée aux repreneurs avec un accès)</span></span>
                        <input type="text" maxlength="400" [value]="saleReason()" (input)="saleReason.set($any($event.target).value)" placeholder="Nouveau projet, départ à la retraite…" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20">
                      </label>
                      <!-- Photo publique facultative : sans elle, une photo d'illustration du secteur (« Photo illustrative »). -->
                      <div class="sm:col-span-2" role="group" aria-labelledby="cover-label">
                        <p id="cover-label" class="font-semibold">Photo de l'annonce <span class="font-normal text-muted-foreground">(facultative, visible par tous)</span></p>
                        <div class="mt-2 flex flex-col gap-4 sm:flex-row sm:items-start">
                          <app-listing-cover class="aspect-[2/1] w-full flex-shrink-0 rounded-xl ring-1 ring-border sm:w-64" [listingId]="editingId() ?? 'apercu'" [sector]="sector()" [photoUrl]="coverPhoto()" [eager]="true" />
                          <div class="min-w-0 flex-1">
                            <p class="text-sm leading-relaxed text-muted-foreground">
                              Sans photo, nous affichons une photo d'illustration de votre secteur. La vôtre ne doit pas permettre de reconnaître
                              l'entreprise : évitez la façade, l'enseigne, les logos, les visages et les photos déjà publiées ailleurs
                            </p>
                            <div class="mt-3 flex flex-wrap items-center gap-3">
                              <label class="cursor-pointer rounded-[10px] border border-input bg-white px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-secondary focus-within:ring-2 focus-within:ring-accent/30">
                                {{ coverPhoto() ? 'Changer la photo' : 'Ajouter une photo' }}
                                <input type="file" class="sr-only" [accept]="photoAccept" (change)="chooseCoverPhoto($event)" aria-describedby="cover-help">
                              </label>
                              @if (coverPhoto()) {
                                <button type="button" (click)="removeCoverPhoto()" class="text-sm font-semibold text-destructive hover:underline">Retirer la photo</button>
                              }
                            </div>
                            <p id="cover-help" class="mt-2 text-xs text-muted-foreground">JPEG, PNG ou WebP. La photo est réduite et ses données cachées (lieu, appareil) sont retirées avant l'envoi</p>
                            @if (coverMessage()) {
                              <p class="mt-2 text-sm text-destructive" role="alert">{{ coverMessage() }}</p>
                            }
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                }
                @case (2) {
                  <div>
                    <h2 class="mb-2 text-2xl">2. Chiffres clés</h2>
                    <p class="mb-6 text-muted-foreground">Les repreneurs regardent d'abord le chiffre d'affaires, la marge et leur évolution. Les chiffres des années précédentes sont facultatifs mais rassurent beaucoup</p>
                    <div class="grid gap-5 sm:grid-cols-2">
                      <label class="space-y-2">
                        <span class="font-semibold">Dernier exercice</span>
                        <select [value]="revenueYear()" (change)="revenueYear.set(+$any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20">
                          @for (year of yearOptions; track year) {
                            <option [value]="year" [selected]="year === revenueYear()">{{ year }}</option>
                          }
                        </select>
                      </label>
                      <label class="space-y-2">
                        <span class="font-semibold">Chiffre d'affaires {{ revenueYear() }}</span>
                        <input type="text" inputmode="decimal" [value]="revenue()" (input)="revenue.set($any($event.target).value)" placeholder="Ex. 280 k€" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                      </label>
                      <label class="space-y-2">
                        <span class="font-semibold">Marge nette</span>
                        <input type="text" inputmode="decimal" [value]="margin()" (input)="margin.set($any($event.target).value)" placeholder="Ex. 22 %" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                      </label>
                      <label class="space-y-2">
                        <span class="font-semibold">Ancienneté</span>
                        <input type="text" inputmode="numeric" [value]="age()" (input)="age.set($any($event.target).value)" placeholder="Ex. 5 ans" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                      </label>
                    </div>

                    <fieldset class="mt-8">
                      <legend class="font-semibold">Chiffre d'affaires des années précédentes <span class="font-normal text-muted-foreground">(facultatif)</span></legend>
                      <div class="mt-3 grid gap-4 sm:grid-cols-3">
                        @for (year of historyYears(); track year; let index = $index) {
                          <label class="space-y-2">
                            <span class="text-sm font-semibold text-muted-foreground">{{ year }}</span>
                            <input type="text" inputmode="decimal" [value]="history()[index]" (input)="setHistory(index, $any($event.target).value)" placeholder="Ex. 230 k€" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                          </label>
                        }
                      </div>
                      @if (growthPreview() !== null) {
                        <p class="mt-3 text-base" [class]="growthPreview()! >= 0 ? 'text-emerald-700' : 'text-destructive'">
                          {{ growthPreview()! >= 0 ? '+' : '' }}{{ growthPreview() }} % de chiffre d'affaires sur le dernier exercice
                        </p>
                      }
                    </fieldset>

                    <div class="mt-8 grid gap-5 sm:grid-cols-2">
                      <label class="space-y-2">
                        <span class="font-semibold">Personnes dans l'équipe <span class="font-normal text-muted-foreground">(hors vous)</span></span>
                        <input type="number" min="0" max="10000" inputmode="numeric" [value]="teamSize()" (input)="teamSize.set($any($event.target).value)" placeholder="Ex. 2" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                      </label>
                      <label class="space-y-2">
                        <span class="font-semibold">Votre temps par semaine <span class="font-normal text-muted-foreground">(heures)</span></span>
                        <input type="number" min="0" max="100" inputmode="numeric" [value]="ownerHours()" (input)="ownerHours.set($any($event.target).value)" placeholder="Ex. 20" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                      </label>
                    </div>
                  </div>
                }
                @case (3) {
                  <div>
                    <h2 class="mb-2 text-2xl">3. Activité et ce qui est vendu</h2>
                    <p class="mb-6 text-muted-foreground">Ce qui est inclus dans la vente et d'où viennent vos clients. Tout est facultatif et reste anonyme</p>

                    <fieldset>
                      <legend class="font-semibold">Ce qui est inclus dans la vente</legend>
                      <div class="mt-3 grid gap-2 sm:grid-cols-2">
                        @for (asset of assetOptions; track asset.value) {
                          <label class="flex cursor-pointer items-center gap-3 rounded-lg px-4 py-3 ring-1 transition-colors" [class]="includedAssets().includes(asset.value) ? 'bg-accent/[0.06] ring-accent' : 'bg-white ring-border hover:ring-accent/40'">
                            <input type="checkbox" [checked]="includedAssets().includes(asset.value)" (change)="toggle(includedAssets, asset.value)" class="h-4 w-4 accent-[#2450E8]">
                            <span>{{ asset.label }}</span>
                          </label>
                        }
                      </div>
                    </fieldset>

                    <fieldset class="mt-8">
                      <legend class="font-semibold">Canaux d'acquisition</legend>
                      <div class="mt-3 flex flex-wrap gap-2">
                        @for (channel of channelOptions; track channel.value) {
                          <button type="button" (click)="toggle(channels, channel.value)" [attr.aria-pressed]="channels().includes(channel.value)" class="rounded-full px-4 py-2 text-sm font-semibold transition-colors" [class]="channels().includes(channel.value) ? 'bg-primary text-white' : 'bg-white text-primary ring-1 ring-border hover:ring-accent/40'">{{ channel.label }}</button>
                        }
                      </div>
                    </fieldset>

                    @if (kindMetrics().length > 0 || withLicence() || withVisitors()) {
                      <fieldset class="mt-8">
                        <legend class="font-semibold">Indicateurs de votre activité <span class="font-normal text-muted-foreground">(facultatifs, visibles par tous)</span></legend>
                        <p class="mt-1 text-sm text-muted-foreground">Ce que les repreneurs regardent pour « {{ activityKindLabel() }} ». Vous pouvez changer le type d'activité à l'étape 1</p>
                        <div class="mt-3 grid gap-5 sm:grid-cols-2">
                          @for (metric of kindMetrics(); track metric.key) {
                            <label class="space-y-2">
                              <span class="font-semibold">{{ metric.label }}</span>
                              <input type="text" inputmode="decimal" [value]="metricValues()[metric.key] ?? ''" (input)="setMetric(metric.key, $any($event.target).value)" [placeholder]="metric.placeholder" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                            </label>
                          }
                          @if (withLicence()) {
                            <label class="space-y-2">
                              <span class="font-semibold">Licence</span>
                              <select (change)="licence.set($any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20">
                                <option value="" [selected]="licence() === ''">Non précisé</option>
                                @for (option of licences; track option.value) {
                                  <option [value]="option.value" [selected]="option.value === licence()">{{ option.label }}</option>
                                }
                              </select>
                            </label>
                          }
                          @if (withVisitors()) {
                            <label class="space-y-2">
                              <span class="font-semibold">Visiteurs du site par mois</span>
                              <input type="number" min="0" inputmode="numeric" [value]="monthlyVisitors()" (input)="monthlyVisitors.set($any($event.target).value)" placeholder="Ex. 12000" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                            </label>
                          }
                        </div>
                      </fieldset>
                    }

                    <label class="mt-8 block space-y-2">
                      <span class="font-semibold">Pistes de croissance <span class="font-normal text-muted-foreground">(réservées aux repreneurs avec un accès)</span></span>
                      <textarea rows="4" maxlength="1500" [value]="growthNotes()" (input)="growthNotes.set($any($event.target).value)" placeholder="Ce que vous n'avez pas eu le temps de faire : nouveaux marchés, publicité, nouvelles offres…" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-y"></textarea>
                    </label>
                  </div>
                }
                @case (4) {
                  <div>
                    <h2 class="mb-2 text-2xl">4. Fourchette de prix</h2>
                    <p class="mb-6 text-muted-foreground">Donnez une fourchette indicative. <a routerLink="/estimation" class="font-semibold text-accent underline-offset-4 hover:underline">Estimer la valeur de mon entreprise</a></p>
                    <div class="grid gap-5 sm:grid-cols-2">
                      <label class="space-y-2">
                        <span class="font-semibold">Prix minimum</span>
                        <input type="text" inputmode="decimal" [value]="priceMin()" (input)="priceMin.set($any($event.target).value)" placeholder="Ex. 350 k€" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                      </label>
                      <label class="space-y-2">
                        <span class="font-semibold">Prix maximum</span>
                        <input type="text" inputmode="decimal" [value]="priceMax()" (input)="priceMax.set($any($event.target).value)" placeholder="Ex. 420 k€" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 tabular">
                      </label>
                    </div>
                    @if (multiplePreview()) {
                      <p class="mt-4 text-base text-foreground/85">Soit environ <strong class="tabular">{{ multiplePreview() }}</strong> votre bénéfice annuel, l'indicateur que les repreneurs comparent en premier.</p>
                    }
                    <p class="mt-2 text-sm text-muted-foreground">Estimation indicative, non contractuelle</p>
                  </div>
                }
                @case (5) {
                  <div>
                    <h2 class="mb-2 text-2xl">5. Confidentialité</h2>
                    <p class="mb-6 text-muted-foreground">Ce que voient les visiteurs, et ce qui reste réservé</p>
                    <div class="grid gap-4 sm:grid-cols-2">
                      <div class="rounded-xl bg-secondary p-5">
                        <p class="font-semibold text-primary">Visible par tous</p>
                        <ul class="mt-2 space-y-1.5 text-base text-foreground/85">
                          <li>Secteur, région, type de cession</li>
                          <li>Accroche publique</li>
                          <li>Chiffres, évolution, équipe, ce qui est inclus, canaux</li>
                          <li>Fourchette de prix</li>
                        </ul>
                      </div>
                      <div class="rounded-xl bg-primary p-5 text-white">
                        <p class="font-semibold">Réservé aux repreneurs qui débloquent votre dossier</p>
                        <ul class="mt-2 space-y-1.5 text-base text-white/80">
                          <li>Description détaillée</li>
                          <li>Raison de la cession et pistes de croissance</li>
                          <li>Vos coordonnées et la messagerie</li>
                        </ul>
                      </div>
                    </div>
                    <p class="mt-4 text-base text-muted-foreground">Le nom de l'entreprise n'apparaît nulle part : vous le communiquez vous-même, au repreneur de votre choix</p>

                    <fieldset class="mt-6">
                      <legend class="font-semibold text-primary">Accès au dossier</legend>
                      <div class="mt-2 grid gap-3 sm:grid-cols-2">
                        @for (mode of confidentialityModes; track mode.value) {
                          <label class="flex cursor-pointer gap-3 rounded-xl border bg-white p-4 transition-colors" [class]="confidentialityMode() === mode.value ? 'border-accent ring-2 ring-accent/20' : 'border-input hover:border-accent/50'">
                            <input type="radio" name="confidentiality-mode" [value]="mode.value" [checked]="confidentialityMode() === mode.value" (change)="confidentialityMode.set(mode.value)" class="mt-1 h-4 w-4 flex-shrink-0 accent-[#2450E8]">
                            <span>
                              <span class="block font-semibold text-primary">{{ mode.label }}@if (mode.value === 'standard') { <span class="font-normal text-muted-foreground"> (par défaut)</span> }</span>
                              <span class="mt-1 block text-sm text-muted-foreground">{{ mode.description }}</span>
                            </span>
                          </label>
                        }
                      </div>
                      <p class="mt-2 text-sm text-muted-foreground">Dans les deux cas, même prix pour le repreneur et même engagement de confidentialité. Vous confirmerez tous les 30 jours que l'entreprise est toujours à vendre</p>
                    </fieldset>

                    <label for="contact-info" class="mt-6 block font-semibold text-primary">Coordonnées transmises aux repreneurs</label>
                    <p class="mt-1 text-sm text-muted-foreground">
                      Visibles uniquement par les repreneurs qui acceptent l'engagement de confidentialité et débloquent votre dossier (50 €).
                      Vous êtes prévenu à chaque ouverture. Ils peuvent aussi vous écrire dans la messagerie : répondez-leur sous 7 jours
                    </p>
                    <textarea id="contact-info" rows="3" maxlength="500" [value]="contactInfo()" (input)="contactInfo.set($any($event.target).value)" placeholder="Ex. Jean D., 06 12 34 56 78, jean@exemple.fr, disponible le soir" class="mt-2 w-full resize-y rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"></textarea>

                    <div class="mt-6">
                      <app-nda-options context="annonce" [options]="ndaOptions()" (optionsChange)="ndaOptions.set($event)" />
                    </div>
                  </div>
                }
                @case (6) {
                  <div>
                    <h2 class="mb-2 text-xl sm:text-2xl">6. Aperçu et publication</h2>
                    <p class="mb-5 text-muted-foreground sm:mb-6">Relisez votre annonce avant de la publier</p>
                    <div class="rounded-2xl bg-secondary p-4 sm:p-6">
                      <app-listing-cover class="mb-4 aspect-[5/2] w-full rounded-xl" [listingId]="editingId() ?? 'apercu'" [sector]="sector()" [photoUrl]="coverPhoto()" />
                      <div class="mb-3 flex items-center justify-between gap-3">
                        <span class="rounded-md bg-accent/10 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-accent">Aperçu anonyme</span>
                        <button type="button" (click)="goToStep(1)" class="text-sm font-semibold text-accent hover:underline">Modifier</button>
                      </div>
                      <p class="text-sm font-semibold text-muted-foreground">{{ listingTypeLabel() }} · {{ region() || 'Région à préciser' }}</p>
                      <p class="mt-1 text-xl font-bold text-primary">{{ listingTitle() || sector() || 'Titre à préciser' }}</p>
                      <p class="mt-2 text-base text-foreground/80">{{ teaser() || 'Accroche à compléter' }}</p>
                      <dl class="tabular mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div><dt class="text-sm text-muted-foreground">CA {{ revenueYear() }}</dt><dd class="font-bold text-primary">{{ revenue() || '–' }}</dd></div>
                        <div><dt class="text-sm text-muted-foreground">Marge</dt><dd class="font-bold text-primary">{{ margin() || '–' }}</dd></div>
                        <div><dt class="text-sm text-muted-foreground">Équipe</dt><dd class="font-bold text-primary">{{ teamSize() !== '' ? teamSize() + ' pers.' : '–' }}</dd></div>
                        <div><dt class="text-sm text-muted-foreground">Prix</dt><dd class="font-bold text-accent">{{ priceMin() || '…' }} à {{ priceMax() || '…' }}</dd></div>
                      </dl>
                      @if (includedAssets().length > 0) {
                        <p class="mt-4 text-sm text-muted-foreground">Inclus : {{ includedLabels() }}</p>
                      }
                    </div>
                    <!-- Ce qui reste réservé : jamais montré sans engagement de confidentialité et paiement. -->
                    <div class="mt-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
                      <div class="flex items-center justify-between gap-3">
                        <span class="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-primary">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                          Dossier réservé
                        </span>
                        <button type="button" (click)="goToStep(5)" class="text-sm font-semibold text-accent hover:underline">Modifier</button>
                      </div>
                      <p class="mt-2 font-semibold text-primary">Description détaillée, raison de la cession et coordonnées</p>
                      <p class="mt-1 text-sm text-muted-foreground">Visibles seulement des repreneurs qui acceptent l'engagement de confidentialité et débloquent votre dossier</p>
                    </div>
                    <section class="mt-5 rounded-2xl bg-white p-4 ring-1 ring-border sm:p-5" aria-labelledby="recap-title">
                      <h3 id="recap-title" class="font-semibold text-primary">Récapitulatif</h3>
                      <dl class="mt-3 divide-y divide-border">
                        @for (item of recap(); track item.step) {
                          <div class="flex items-center justify-between gap-4 py-2.5">
                            <dt class="w-24 flex-shrink-0 text-sm text-muted-foreground sm:w-32">{{ item.label }}</dt>
                            <dd class="min-w-0 flex-1 truncate text-sm font-medium text-primary">{{ item.value }}</dd>
                            <dd><button type="button" (click)="goToStep(item.step)" class="text-sm font-semibold text-accent hover:underline">Modifier<span class="sr-only"> : {{ item.label }}</span></button></dd>
                          </div>
                        }
                      </dl>
                    </section>
                    <div class="mt-5 rounded-2xl bg-white p-4 ring-1 ring-border sm:p-5">
                      <p class="font-semibold text-primary">Publication gratuite</p>
                      <p class="mt-1 text-base leading-relaxed text-muted-foreground">
                        Offre de lancement : la publication ne coûte rien. Votre annonce apparaît anonymisée sur la marketplace ;
                        seuls les repreneurs qui débloquent votre dossier voient le détail et peuvent vous contacter. Elle est relue par notre équipe avant sa mise en ligne
                      </p>
                    </div>
                  </div>
                }
              }

              <div class="grid grid-cols-2 gap-3 border-t border-border pt-5 sm:flex sm:items-center sm:justify-between sm:pt-6">
                <button type="button" (click)="previousStep()" [disabled]="currentStep() === 1" class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 text-sm" [class]="currentStep() === totalSteps ? 'max-sm:order-2 max-sm:col-span-2 max-sm:border-0 max-sm:py-2 max-sm:text-accent' : ''">
                  Retour
                </button>

                @if (canSaveDraft()) {
                  <!-- Brouillon privé : enregistrer à toute étape et revenir plus tard (« Mes annonces »). -->
                  <button type="button" (click)="saveDraft()" [disabled]="isSubmitting()" class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary disabled:opacity-60 sm:ml-auto max-sm:order-3 max-sm:col-span-2 text-sm">
                    {{ listingStatus() === 'changes_requested' ? 'Enregistrer sans envoyer' : 'Enregistrer le brouillon' }}
                  </button>
                }
                @if (currentStep() < totalSteps) {
                  <button type="button" (click)="nextStep()" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                    Continuer
                  </button>
                } @else {
                  <button type="button" (click)="submitListing()" [disabled]="isSubmitting()" class="max-sm:order-1 max-sm:col-span-2 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-60 text-sm">
                    {{ finalActionLabel() }}
                  </button>
                }
              </div>
            </div>
          } @else {
            <div class="text-center">
              @if (createdListingId()) {
                <div class="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-green-100 text-green-700">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                    <polyline points="22 4 12 14.01 9 11.01"/>
                  </svg>
                </div>
                <h2 class="mb-3 text-3xl font-semibold">{{ submittedTitle() }}</h2>
                <p class="mx-auto mb-8 max-w-xl leading-relaxed text-muted-foreground">
                  Notre équipe relit votre annonce avant {{ editingId() ? 'de la remettre en ligne' : 'sa mise en ligne' }}, en général sous 24 h ouvrées :
                  nous vérifions qu'elle est sérieuse et qu'elle ne permet pas de vous reconnaître. Vous serez prévenu dès qu'elle sera visible
                </p>
                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-center">
                  <a routerLink="/dashboard" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                    Mon tableau de bord
                  </a>
                  <a routerLink="/ma/mes-annonces" class="rounded-lg border border-border px-4 py-2 font-semibold transition-colors hover:border-primary text-sm">
                    Mettre en avant ou faire vérifier
                  </a>
                </div>
              } @else {
                <div class="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                </div>
                <h2 class="mb-3 text-3xl font-semibold">La publication a échoué</h2>
                <p class="mx-auto mb-8 max-w-xl leading-relaxed text-muted-foreground" role="alert">
                  Votre annonce n'a pas pu être enregistrée. Vérifiez votre connexion puis réessayez
                </p>
                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-center">
                  <button type="button" (click)="checkoutRequested.set(false)" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">
                    Revenir à mon annonce
                  </button>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `
})
export class MaDeposerComponent {
  // Compte pro des cabinets proposé ou non (features.ts) : sinon, message « bientôt ».
  readonly proAccountOffered = FEATURES.proAccount;
  private readonly auth = inject(AuthService);
  private readonly navState = inject(NavStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly maService = inject(MaService);
  private readonly ai = inject(AiService);

  readonly totalSteps = 6;
  readonly currentStep = signal(1);
  readonly aiOpen = signal(false);
  readonly checkoutRequested = signal(false);
  readonly canPublish = computed(() => canPublishMa(this.auth.currentUser()));
  readonly isSubmitting = signal(false);
  readonly createdListingId = signal('');

  readonly sector = signal('');
  readonly region = signal('');
  readonly sectorMissing = signal(false);
  readonly sectors = SECTORS;
  readonly regionChoices = REGION_CHOICES;
  readonly isSector = isSector;
  readonly isRegionChoice = isRegionChoice;
  readonly teaser = signal('');
  // Titre court de l'aperçu (2026-11-11-titre-annonce.sql).
  readonly listingTitle = signal('');
  readonly details = signal('');
  readonly saleReason = signal('');
  readonly revenue = signal('');
  readonly margin = signal('');
  readonly age = signal('');
  readonly priceMin = signal('');
  readonly priceMax = signal('');

  // Annonce enrichie (supabase/2026-10-26-annonces-enrichies.sql), tout est facultatif.
  readonly listingTypes = LISTING_TYPES;
  readonly assetOptions = INCLUDED_ASSETS;
  readonly channelOptions = ACQUISITION_CHANNELS;
  private readonly thisYear = new Date().getFullYear();
  readonly yearOptions = [this.thisYear, this.thisYear - 1, this.thisYear - 2];
  readonly listingType = signal<ListingType>('cession');
  readonly revenueYear = signal(this.thisYear - 1);
  // Chiffre d'affaires des trois années précédant le dernier exercice, de la plus récente à la plus ancienne.
  readonly history = signal<string[]>(['', '', '']);
  readonly historyYears = computed(() => [1, 2, 3].map(offset => this.revenueYear() - offset));
  readonly teamSize = signal('');
  readonly ownerHours = signal('');
  readonly includedAssets = signal<string[]>([]);
  readonly channels = signal<string[]>([]);
  readonly monthlyVisitors = signal('');
  readonly growthNotes = signal('');

  // Type d'activité (choisi, sinon deviné à partir du secteur) et indicateurs propres (2026-12-15e-indicateurs-secteur.sql).
  readonly activityKinds = ACTIVITY_KINDS;
  readonly licences = LICENCES;
  private readonly chosenKind = signal<ActivityKind | null>(null);
  readonly activityKind = computed<ActivityKind>(() => this.chosenKind() ?? guessActivityKind(`${this.sector()} ${this.listingTitle()}`));
  readonly activityKindLabel = computed(() => ACTIVITY_KINDS.find(kind => kind.value === this.activityKind())?.label ?? '');
  readonly kindMetrics = computed(() => KIND_METRICS[this.activityKind()].map(key => ({ key, ...METRIC_DEFS[key] })));
  readonly withLicence = computed(() => hasLicence(this.activityKind()));
  readonly withVisitors = computed(() => showsVisitors(this.activityKind()) || this.monthlyVisitors().trim() !== '');
  readonly metricValues = signal<Partial<Record<NumericMetricKey, string>>>({});
  readonly licence = signal<LicenceKind | ''>('');

  chooseKind(value: string): void {
    if (isActivityKind(value)) {
      this.chosenKind.set(value);
    }
  }

  setMetric(key: NumericMetricKey, value: string): void {
    this.metricValues.update(values => ({ ...values, [key]: value }));
  }

  // Seuls les indicateurs du type d'activité retenu sont enregistrés.
  private sectorMetricsPayload(): SectorMetrics {
    const metrics: SectorMetrics = {};

    for (const key of KIND_METRICS[this.activityKind()]) {
      const raw = (this.metricValues()[key] ?? '').replace(/[\s\u00a0€%]/g, '').replace(',', '.');
      const value = Number(raw);
      if (raw !== '' && Number.isFinite(value) && value >= 0 && value <= METRIC_DEFS[key].max) {
        metrics[key] = Math.round(value * 10) / 10;
      }
    }

    if (this.withLicence() && this.licence()) {
      metrics.licence = this.licence() as LicenceKind;
    }

    return metrics;
  }

  private loadSectorFields(kind: string | null | undefined, rawMetrics: unknown): void {
    this.chosenKind.set(isActivityKind(kind) ? kind : null);
    const metrics = parseSectorMetrics(rawMetrics);
    const values: Partial<Record<NumericMetricKey, string>> = {};
    for (const key of Object.keys(METRIC_DEFS) as NumericMetricKey[]) {
      if (metrics[key] !== undefined) {
        values[key] = String(metrics[key]).replace('.', ',');
      }
    }
    this.metricValues.set(values);
    this.licence.set(metrics.licence ?? '');
  }

  readonly listingTypeLabel = computed(() => labelOf(LISTING_TYPES, this.listingType()));
  readonly includedLabels = computed(() => this.includedAssets().map(value => INCLUDED_ASSETS.find(asset => asset.value === value)?.label ?? value).join(', '));
  private readonly historyPoints = computed<RevenuePoint[]>(() =>
    this.history()
      .map((value, index) => ({ year: this.historyYears()[index], revenue: this.parseNumber(value) }))
      .filter((point, index) => this.history()[index].trim() !== '' && point.revenue > 0)
  );
  readonly growthPreview = computed(() =>
    lastGrowth(revenueSeries(this.historyPoints(), this.revenueYear(), this.revenue().trim() ? this.parseNumber(this.revenue()) : null))
  );
  readonly multiplePreview = computed(() => {
    const profit = (this.parseNumber(this.revenue()) * this.parseNumber(this.margin())) / 100;
    const prices = [this.priceMin(), this.priceMax()].filter(value => value.trim()).map(value => this.parseNumber(value));
    const price = prices.length ? prices.reduce((sum, value) => sum + value, 0) / prices.length : 0;
    return profit > 0 && price > 0 ? formatMultiple(price / profit) : '';
  });

  // Préparation ou amélioration de l'annonce par l'IA (backend/app/ma_ai.py) : 5 générations par annonce.
  readonly aiInput = signal('');
  readonly aiLoading = signal(false);
  readonly aiError = signal('');
  readonly aiApplied = signal(false);
  readonly aiDetails = signal<MaListingDraft['identifying_details']>([]);
  readonly aiUsesLeft = signal(LISTING_AI_LIMIT);
  readonly aiForceDraft = signal(false);
  readonly aiProposal = signal<MaListingImprovement | null>(null);
  readonly aiUsed = signal<Array<'title' | 'teaser' | 'description'>>([]);
  // Annonce déjà rédigée (quelques lignes) : l'IA l'améliore ; sinon elle la prépare à partir d'une description libre.
  readonly aiMode = computed<'improve' | 'draft'>(() =>
    !this.aiForceDraft() && (this.listingTitle() + this.teaser() + this.details()).trim().length >= 40 ? 'improve' : 'draft'
  );
  readonly aiUsesLabel = computed(() => {
    const left = this.aiUsesLeft();
    return left === 0
      ? `Vous avez utilisé les ${LISTING_AI_LIMIT} générations de l'IA prévues pour cette annonce`
      : `Gratuit, ${left} génération${left > 1 ? 's' : ''} restante${left > 1 ? 's' : ''} sur ${LISTING_AI_LIMIT} pour cette annonce`;
  });
  readonly aiProposalFields = computed(() => {
    const proposal = this.aiProposal();
    return proposal
      ? [
          { key: 'title' as const, label: 'Titre', value: proposal.title },
          { key: 'teaser' as const, label: 'Accroche', value: proposal.teaser },
          { key: 'description' as const, label: 'Description', value: proposal.description },
        ]
      : [];
  });

  constructor() {
    // Chiffres venus de l'estimation gratuite (/estimation).
    const params = this.route.snapshot.queryParamMap;
    const amount = (key: string): number | null => (params.get(key) && Number.isFinite(Number(params.get(key))) ? Number(params.get(key)) : null);
    this.sector.set(params.get('secteur') ?? '');
    this.revenue.set(this.formatEuros(amount('ca')));
    this.margin.set(params.get('marge') ?? '');
    this.age.set(params.get('anciennete') ?? '');
    this.priceMin.set(this.formatEuros(amount('prixMin')));
    this.priceMax.set(this.formatEuros(amount('prixMax')));

    const editing = params.get('modifier');
    if (editing) {
      this.editingId.set(editing);
      void this.loadForEdit(editing);
    }
  }

  // Statut de l'annonce ouverte (nouvelle annonce : aucun) et motif de la modération.
  readonly listingStatus = signal<MaListingStatus | null>(null);
  readonly moderationNote = signal<string | null>(null);
  readonly draftMessage = signal('');
  private readonly submittedFrom = signal<MaListingStatus | null>(null);
  // Nouvelle annonce, brouillon ou annonce à corriger : enregistrement sans envoi possible.
  readonly canSaveDraft = computed(() => !this.editingId() || this.listingStatus() === 'draft' || this.listingStatus() === 'changes_requested');
  readonly pageTitle = computed(() => {
    switch (this.listingStatus()) {
      case 'draft': return 'Reprendre mon annonce';
      case 'changes_requested': return 'Corriger mon annonce';
      case null: return 'Déposer une annonce';
      default: return 'Modifier mon annonce';
    }
  });
  readonly pageIntro = computed(() =>
    this.listingStatus() === null || this.listingStatus() === 'draft' || this.listingStatus() === 'changes_requested'
      ? 'Gratuit pendant le lancement. Votre annonce reste anonyme et elle est relue avant publication'
      : 'Après modification, votre annonce repasse en relecture avant d’être de nouveau visible (en général sous 24 h ouvrées)'
  );
  readonly finalActionLabel = computed(() => {
    if (this.isSubmitting()) {
      return 'Envoi…';
    }
    switch (this.listingStatus()) {
      case 'changes_requested': return 'Renvoyer en relecture';
      case 'draft': case null: return 'Envoyer pour publication (gratuit)';
      default: return 'Enregistrer les modifications';
    }
  });
  readonly submittedTitle = computed(() =>
    this.submittedFrom() === 'changes_requested' ? 'Annonce renvoyée en relecture' : this.submittedFrom() === null || this.submittedFrom() === 'draft' ? 'Annonce envoyée' : 'Modifications enregistrées'
  );

  // Modification d'une annonce existante (/ma/deposer?modifier=<id>), réservée à son propriétaire.
  readonly editingId = signal<string | null>(null);
  // Coordonnées montrées aux repreneurs qui ont débloqué le dossier (par défaut : l'e-mail du compte).
  readonly contactInfo = signal('');
  // Options de l'engagement de confidentialité que tout repreneur accepte avant de débloquer le dossier.
  readonly ndaOptions = signal<NdaOptions>(DEFAULT_NDA_OPTIONS);
  // Dossier standard (paiement direct) ou renforcé (demande gratuite et accord avant le paiement).
  readonly confidentialityModes = CONFIDENTIALITY_MODES;
  readonly confidentialityMode = signal<ConfidentialityMode>('standard');
  // Photo de l'annonce : adresse enregistrée, ou image choisie pas encore envoyée (data URL) ; null = pas de photo.
  readonly photoAccept = PHOTO_ACCEPT;
  readonly coverPhoto = signal<string | null>(null);
  readonly coverMessage = signal('');
  private savedCoverPhoto: string | null = null;

  async chooseCoverPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.coverMessage.set('');
    try {
      this.coverPhoto.set(await blobToDataUrl(await compressImage(file, 1600, 0.82)));
    } catch (error) {
      this.coverMessage.set(error instanceof Error && error.message === 'TAILLE'
        ? 'Cette photo est trop lourde (15 Mo au plus)'
        : 'Ce fichier n’est pas une photo JPEG, PNG ou WebP lisible');
    }
  }

  removeCoverPhoto(): void {
    this.coverPhoto.set(null);
    this.coverMessage.set('');
  }

  // Valeur à enregistrer : undefined si la photo n'a pas changé, null si elle est retirée, sinon l'adresse envoyée.
  private async coverPhotoField(ownerId: string): Promise<string | null | undefined> {
    const photo = this.coverPhoto();
    if (photo === this.savedCoverPhoto) {
      return undefined;
    }
    if (!photo?.startsWith('data:')) {
      return photo;
    }
    const url = await this.maService.uploadCover(ownerId, photo);
    if (!url) {
      this.coverMessage.set('La photo n’a pas pu être envoyée : l’annonce est enregistrée sans elle. Réessayez plus tard');
      return undefined;
    }
    this.coverPhoto.set(url);
    return url;
  }

  // Après un enregistrement réussi : la photo enregistrée devient la référence, les anciennes sont effacées.
  private async afterCoverSaved(ownerId: string, field: string | null | undefined): Promise<void> {
    if (field === undefined) {
      return;
    }
    this.savedCoverPhoto = field;
    await this.maService.removeUnusedCovers(ownerId);
  }

  private async loadForEdit(listingId: string): Promise<void> {
    const row = await this.maService.getMyListingRow(listingId);

    if (!row) {
      this.editingId.set(null);
      return;
    }

    this.listingStatus.set(row.status);
    void this.ai.listingAiUses(listingId).then(used => this.aiUsesLeft.set(Math.max(LISTING_AI_LIMIT - used, 0)));
    this.moderationNote.set(row.moderation_note ?? null);
    this.contactInfo.set(row.contact_info ?? '');
    this.ndaOptions.set(parseNdaOptions(row.nda_options));
    this.confidentialityMode.set(isConfidentialityMode(row.confidentiality_mode) ? row.confidentiality_mode : 'standard');
    this.savedCoverPhoto = row.cover_photo_url ?? null;
    this.coverPhoto.set(this.savedCoverPhoto);
    this.sector.set(row.sector);
    this.region.set(row.region);
    this.listingType.set(row.type);
    this.teaser.set(row.public_summary ?? '');
    this.listingTitle.set(row.public_title ?? '');
    this.details.set(row.confidential_description ?? '');
    this.saleReason.set(row.sale_reason ?? '');
    this.revenue.set(this.formatEuros(row.revenue));
    this.margin.set(row.margin === null ? '' : `${row.margin} %`);
    this.age.set(row.age === null ? '' : `${row.age} ans`);
    this.priceMin.set(this.formatEuros(row.price_min));
    this.priceMax.set(this.formatEuros(row.price_max));

    if (row.revenue_year && this.yearOptions.includes(row.revenue_year)) {
      this.revenueYear.set(row.revenue_year);
    }

    const history = row.revenue_history ?? [];
    this.history.set(this.historyYears().map(year => this.formatEuros(history.find(point => point.year === year)?.revenue ?? null)));
    this.teamSize.set(row.team_size === null || row.team_size === undefined ? '' : String(row.team_size));
    this.ownerHours.set(row.owner_hours_per_week === null || row.owner_hours_per_week === undefined ? '' : String(row.owner_hours_per_week));
    this.monthlyVisitors.set(row.monthly_visitors === null || row.monthly_visitors === undefined ? '' : String(row.monthly_visitors));
    this.includedAssets.set(row.included_assets ?? []);
    this.channels.set(row.acquisition_channels ?? []);
    this.growthNotes.set(row.growth_notes ?? '');
    this.loadSectorFields(row.activity_kind, row.sector_metrics);
    // Modification : toutes les étapes sont accessibles directement ; ?etape=… ouvre l'étape demandée (tableau de bord).
    this.maxStepReached.set(this.totalSteps);
    const step = Number(this.route.snapshot.queryParamMap.get('etape'));
    if (Number.isInteger(step) && step >= 1 && step <= this.totalSteps) {
      this.currentStep.set(step);
    }
  }

  readonly stepLabels = ['Activité', 'Chiffres', 'Ce qui est vendu', 'Prix', 'Confidentialité', 'Aperçu'];
  readonly maxStepReached = signal(1);
  // Récapitulatif de l'aperçu, avec un lien « Modifier » vers chaque étape.
  readonly recap = computed(() => [
    { step: 1, label: 'Activité', value: [this.sector(), this.region()].filter(Boolean).join(' · ') || 'À compléter' },
    { step: 2, label: 'Chiffres', value: this.revenue() ? `CA ${this.revenue()}${this.margin() ? ' · marge ' + this.margin() : ''}` : 'À compléter' },
    { step: 3, label: 'Ce qui est vendu', value: this.includedAssets().length ? this.includedLabels() : 'À préciser' },
    { step: 4, label: 'Prix', value: this.priceMin() || this.priceMax() ? `${this.priceMin() || '…'} à ${this.priceMax() || '…'}` : 'À compléter' },
    { step: 5, label: 'Confidentialité', value: this.confidentialityMode() === 'reinforced' ? 'Dossier renforcé : votre accord avant chaque paiement' : 'Dossier standard : ouvert après engagement et paiement' },
  ]);

  goToStep(step: number): void {
    if (step <= this.maxStepReached()) {
      this.currentStep.set(step);
    }
  }

  nextStep(): void {
    this.currentStep.update(step => Math.min(step + 1, this.totalSteps));
    this.maxStepReached.update(max => Math.max(max, this.currentStep()));
  }

  previousStep(): void {
    this.currentStep.update(step => Math.max(step - 1, 1));
  }

  setHistory(index: number, value: string): void {
    this.history.update(current => current.map((entry, position) => (position === index ? value : entry)));
  }

  chooseSector(value: string): void {
    this.sector.set(value);
    this.sectorMissing.set(false);
  }

  toggle(list: WritableSignal<string[]>, value: string): void {
    list.update(current => (current.includes(value) ? current.filter(entry => entry !== value) : [...current, value]));
  }

  private optionalInteger(value: string, max: number): number | null {
    if (String(value).trim() === '') {
      return null;
    }

    const number = Math.round(Number(value));
    return Number.isFinite(number) && number >= 0 ? Math.min(number, max) : null;
  }

  async submitListing(): Promise<void> {
    const user = this.auth.currentUser();

    if (!user || this.isSubmitting()) {
      return;
    }

    if (!this.sector().trim()) {
      this.sectorMissing.set(true);
      this.currentStep.set(1);
      return;
    }

    this.isSubmitting.set(true);

    try {
      const editing = this.editingId();
      const status = this.listingStatus();
      this.submittedFrom.set(status);
      const coverField = await this.coverPhotoField(user.uid);
      const payload = {
        sector: this.sector().trim(),
        region: this.region().trim() || FRANCE_ENTIERE,
        type: this.listingType(),
        revenue: this.parseNumber(this.revenue()),
        margin: this.parseNumber(this.margin()),
        age: this.parseNumber(this.age()),
        priceMin: this.parseNumber(this.priceMin()),
        priceMax: this.parseNumber(this.priceMax()),
        saleReason: this.saleReason().trim() || 'Cession à qualifier avec le repreneur.',
        description: this.buildDescription(),
        publicSummary: this.teaser().trim() || undefined,
        publicTitle: this.listingTitle().trim() || undefined,
        contactInfo: this.contactInfo().trim() || user.email,
        ndaOptions: this.ndaOptions(),
        confidentialityMode: this.confidentialityMode(),
        coverPhotoUrl: coverField,
        enrichment: {
          revenueYear: this.revenue().trim() ? this.revenueYear() : null,
          revenueHistory: this.historyPoints(),
          includedAssets: this.includedAssets(),
          monthlyVisitors: this.withVisitors() ? this.optionalInteger(this.monthlyVisitors(), 100_000_000) : null,
          acquisitionChannels: this.channels(),
          teamSize: this.optionalInteger(this.teamSize(), 10_000),
          ownerHoursPerWeek: this.optionalInteger(this.ownerHours(), 100),
          growthNotes: this.growthNotes().trim(),
          activityKind: this.activityKind(),
          sectorMetrics: this.sectorMetricsPayload(),
        },
      };

      if (editing) {
        // Brouillon ou annonce à corriger : envoi (ou renvoi) en relecture.
        const submit = status === 'draft' || status === 'changes_requested';
        if (await this.maService.updateListing(editing, payload, submit ? 'active' : undefined)) {
          this.createdListingId.set(editing);
          await this.afterCoverSaved(user.uid, coverField);
          if (status === 'draft') {
            await this.auth.noteActionUsage('cession');
          }
        }
      } else {
        const listingId = await this.maService.createListing({ ...payload, ownerId: user.uid, status: 'active' });

        if (listingId) {
          this.createdListingId.set(listingId);
          await this.afterCoverSaved(user.uid, coverField);
          this.navState.markListing();
          await this.auth.noteActionUsage('cession');
        }
      }

      this.checkoutRequested.set(true);
    } finally {
      this.isSubmitting.set(false);
    }
  }

  // Brouillon privé : rien n'est envoyé ni relu, aucun champ obligatoire. Le premier enregistrement crée l'annonce
  // (statut draft) ; les suivants la mettent à jour. L'adresse garde l'id pour revenir plus tard.
  async saveDraft(): Promise<void> {
    const user = this.auth.currentUser();
    if (!user || this.isSubmitting()) {
      return;
    }
    this.isSubmitting.set(true);
    this.draftMessage.set('');
    try {
      const coverField = await this.coverPhotoField(user.uid);
      const payload = {
        sector: this.sector().trim(),
        region: this.region().trim(),
        type: this.listingType(),
        revenue: this.parseNumber(this.revenue()),
        margin: this.parseNumber(this.margin()),
        age: this.parseNumber(this.age()),
        priceMin: this.parseNumber(this.priceMin()),
        priceMax: this.parseNumber(this.priceMax()),
        saleReason: this.saleReason().trim(),
        description: this.details().trim(),
        publicSummary: this.teaser().trim(),
        publicTitle: this.listingTitle().trim() || undefined,
        contactInfo: this.contactInfo().trim(),
        ndaOptions: this.ndaOptions(),
        confidentialityMode: this.confidentialityMode(),
        coverPhotoUrl: coverField,
        enrichment: {
          revenueYear: this.revenue().trim() ? this.revenueYear() : null,
          revenueHistory: this.historyPoints(),
          includedAssets: this.includedAssets(),
          monthlyVisitors: this.withVisitors() ? this.optionalInteger(this.monthlyVisitors(), 100_000_000) : null,
          acquisitionChannels: this.channels(),
          teamSize: this.optionalInteger(this.teamSize(), 10_000),
          ownerHoursPerWeek: this.optionalInteger(this.ownerHours(), 100),
          growthNotes: this.growthNotes().trim(),
          activityKind: this.activityKind(),
          sectorMetrics: this.sectorMetricsPayload(),
        },
      };
      const editing = this.editingId();
      if (editing) {
        if (await this.maService.updateListing(editing, payload)) {
          await this.afterCoverSaved(user.uid, coverField);
          this.draftMessage.set(this.listingStatus() === 'changes_requested' ? 'Modifications enregistrées. Renvoyez l’annonce en relecture quand elle est prête' : 'Brouillon enregistré. Retrouvez-le dans « Mes annonces »');
        } else {
          this.draftMessage.set('Impossible d’enregistrer pour le moment. Vérifiez votre connexion puis réessayez');
        }
        return;
      }
      const id = await this.maService.createListing({ ...payload, ownerId: user.uid, status: 'draft' });
      if (!id) {
        this.draftMessage.set('Impossible d’enregistrer le brouillon pour le moment. Vérifiez votre connexion puis réessayez');
        return;
      }
      this.editingId.set(id);
      this.listingStatus.set('draft');
      await this.afterCoverSaved(user.uid, coverField);
      // Brouillon créé : « Mes entreprises » apparaît aussitôt dans le menu.
      this.navState.markListing();
      // Adresse mise à jour sans recharger la page (le brouillon reste ouvert à la même étape).
      this.location.replaceState(this.router.createUrlTree([], { relativeTo: this.route, queryParams: { modifier: id } }).toString());
      this.draftMessage.set('Brouillon enregistré. Retrouvez-le dans « Mes annonces »');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  // Les générations se comptent par annonce : une nouvelle annonce est d'abord enregistrée en brouillon privé.
  private async ensureListingId(): Promise<string | null> {
    if (!this.editingId()) {
      await this.saveDraft();
    }
    return this.editingId();
  }

  async prepareWithAi(): Promise<void> {
    if (this.aiLoading()) {
      return;
    }

    this.aiLoading.set(true);
    this.aiError.set('');
    this.aiProposal.set(null);

    try {
      const listingId = await this.ensureListingId();
      if (!listingId) {
        this.aiError.set("Impossible d'enregistrer le brouillon pour le moment. Vérifiez votre connexion puis réessayez");
        return;
      }
      const draft = await this.ai.draftMaListing(listingId, this.aiInput().trim());
      this.aiUsesLeft.set(draft.uses_left);
      // Secteur ou région non reconnus par l'IA : le choix du cédant est gardé.
      if (draft.sector) {
        this.sector.set(draft.sector);
      }
      if (draft.region) {
        this.region.set(draft.region);
      }
      this.teaser.set(draft.teaser);
      if (draft.title) {
        this.listingTitle.set(draft.title);
      }
      this.details.set(draft.description);
      this.saleReason.set(draft.sale_reason ?? '');
      this.revenue.set(this.formatEuros(draft.revenue));
      this.margin.set(draft.margin === null ? '' : `${draft.margin} %`);
      this.age.set(draft.age === null ? '' : `${draft.age} ans`);
      this.priceMin.set(this.formatEuros(draft.price_min));
      this.priceMax.set(this.formatEuros(draft.price_max));
      if (draft.revenue_year && this.yearOptions.includes(draft.revenue_year)) {
        this.revenueYear.set(draft.revenue_year);
      }
      if (draft.revenue_history?.length) {
        this.history.set(this.historyYears().map(year => this.formatEuros(draft.revenue_history!.find(point => point.year === year)?.revenue ?? null)));
      }
      if (draft.included_assets?.length) {
        this.includedAssets.set(draft.included_assets);
      }
      if (draft.acquisition_channels?.length) {
        this.channels.set(draft.acquisition_channels);
      }
      if (draft.monthly_visitors !== null && draft.monthly_visitors !== undefined) {
        this.monthlyVisitors.set(String(draft.monthly_visitors));
      }
      if (draft.team_size !== null && draft.team_size !== undefined) {
        this.teamSize.set(String(draft.team_size));
      }
      if (draft.owner_hours_per_week !== null && draft.owner_hours_per_week !== undefined) {
        this.ownerHours.set(String(draft.owner_hours_per_week));
      }
      this.aiDetails.set(draft.identifying_details);
      this.aiApplied.set(true);
      this.aiForceDraft.set(false);
      // Brouillon privé : l'annonce préparée est enregistrée aussitôt (une annonce relue ne repart pas en relecture d'elle-même).
      if (this.listingStatus() === 'draft') {
        await this.saveDraft();
      }
    } catch (error) {
      this.aiError.set(error instanceof Error ? error.message : "L'IA est indisponible pour le moment.");
    } finally {
      this.aiLoading.set(false);
    }
  }

  async improveWithAi(): Promise<void> {
    if (this.aiLoading()) {
      return;
    }

    this.aiLoading.set(true);
    this.aiError.set('');

    try {
      const listingId = await this.ensureListingId();
      if (!listingId) {
        this.aiError.set("Impossible d'enregistrer le brouillon pour le moment. Vérifiez votre connexion puis réessayez");
        return;
      }
      const proposal = await this.ai.improveMaListing(listingId, {
        title: this.listingTitle().trim(),
        teaser: this.teaser().trim(),
        description: this.details().trim(),
        sale_reason: this.saleReason().trim(),
        sector: this.sector().trim(),
        region: this.region().trim(),
        revenue: this.filledNumber(this.revenue()),
        margin: this.filledNumber(this.margin()),
        age: this.filledNumber(this.age()),
        price_min: this.filledNumber(this.priceMin()),
        price_max: this.filledNumber(this.priceMax()),
        team_size: this.optionalInteger(this.teamSize(), 10_000),
        owner_hours_per_week: this.optionalInteger(this.ownerHours(), 100),
      });
      this.aiUsesLeft.set(proposal.uses_left);
      this.aiProposal.set(proposal);
      this.aiUsed.set([]);
      this.aiDetails.set(proposal.identifying_details);
    } catch (error) {
      this.aiError.set(error instanceof Error ? error.message : "L'IA est indisponible pour le moment.");
    } finally {
      this.aiLoading.set(false);
    }
  }

  // Champ vide : non renseigné (et pas 0), pour que l'IA ne lise pas un chiffre qui n'a pas été donné.
  private filledNumber(value: string): number | null {
    return value.trim() ? this.parseNumber(value) : null;
  }

  useProposal(key: 'title' | 'teaser' | 'description'): void {
    const proposal = this.aiProposal();
    if (!proposal) {
      return;
    }
    if (key === 'title') {
      this.listingTitle.set(proposal.title.slice(0, 80));
    } else if (key === 'teaser') {
      this.teaser.set(proposal.teaser.slice(0, 220));
    } else {
      this.details.set(proposal.description.slice(0, 1500));
    }
    this.aiUsed.update(used => [...used, key]);
  }

  private formatEuros(value: number | null): string {
    if (value === null) {
      return '';
    }

    return value >= 1_000_000
      ? `${(value / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M€`
      : `${Math.round(value / 1_000).toLocaleString('fr-FR')} k€`;
  }

  private buildDescription(): string {
    const details = this.details().trim();

    if (details) {
      return details;
    }

    return `${this.sector().trim() || 'Activité'} : CA annuel ${this.revenue() || 'à préciser'}, marge ${this.margin() || 'à préciser'}, ancienneté ${this.age() || 'à préciser'}.`;
  }

  private parseNumber(value: string): number {
    const normalizedValue = value
      .replace(/\s/g, '')
      .replace(',', '.')
      .toLowerCase();
    const numberValue = Number.parseFloat(normalizedValue.replace(/[^0-9.]/g, ''));

    if (Number.isNaN(numberValue)) {
      return 0;
    }

    if (normalizedValue.includes('m€') || normalizedValue.includes('m')) {
      return Math.round(numberValue * 1_000_000);
    }

    if (normalizedValue.includes('k€') || normalizedValue.includes('k')) {
      return Math.round(numberValue * 1_000);
    }

    return Math.round(numberValue);
  }
}
