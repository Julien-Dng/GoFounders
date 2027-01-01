import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { MaListingData } from '../../../core/data/mock-platform.data';
import { DEMO_DOSSIER_PATH } from '../../../core/data/examples.data';
import { MaService } from '../../../core/services/ma.service';
import { AiService, MaAnalysisResult } from '../../../core/services/ai.service';
import { PageSeoService } from '../../../core/seo/page-seo';
import { AuthService } from '../../../core/services/auth.service';
import { NavStateService } from '../../../core/services/nav-state.service';
import { PaymentService } from '../../../core/services/payment.service';
import { StatsService } from '../../../core/services/stats.service';
import { OFFER_PRICES } from '../../../core/config/offers';
import { MA_NDA_VERSION, maNdaArticles } from '../../../core/legal/nda';
import { DossierCredit, ListingAccessService, MyAccessRequest, MyInquiry } from '../../../core/services/listing-access.service';
import { BUDGET_RANGES } from '../../../core/config/sectors';
import { CREDIT_REPLY_DAYS } from '../../../core/ma/confidentiality';
import { FEATURES } from '../../../core/config/features';
import { formatEuros, formatMultiple, listingMetrics, publishedLabel } from '../../../core/ma/listing-metrics';
import { ACTIVITY_KINDS, guessActivityKind, metricFacts } from '../../../core/ma/activity-kinds';
import { ACQUISITION_CHANNELS, AcquisitionChannel, INCLUDED_ASSETS, IncludedAsset, labelOf, lastGrowth, revenueSeries, VERIFIED_CHECKS } from '../../../core/ma/listing-options';
import { FavoriteButtonComponent } from '../../../shared/components/favorite-button/favorite-button.component';
import { VerifiedBadgeComponent } from '../../../shared/components/verified-badge/verified-badge.component';
import { ListingCoverComponent } from '../../../shared/components/listing-cover/listing-cover.component';
import { canBuyMaDossier } from '../../../core/models/user.model';
import { FooterComponent } from '../../../shared/components/footer/footer.component';
import { FavoritesService } from '../../../core/services/favorites.service';
import { LISTING_NOTE_MAX, LISTING_NOTE_STEPS, ListingNote, ListingNoteStep, ListingNotesService, listingNoteStepLabel } from '../../../core/services/listing-notes.service';

@Component({
  selector: 'app-ma-detail',
  standalone: true,
  imports: [FooterComponent, RouterLink, VerifiedBadgeComponent, FavoriteButtonComponent, ListingCoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary pb-28 pt-20 lg:pb-16">
      <div class="mx-auto max-w-[78rem] px-4 py-8 sm:px-6 lg:px-8">
        <a routerLink="/ma" class="text-base font-medium text-accent hover:underline">Retour aux entreprises</a>

        @if (listing(); as item) {
          @if (item.isPublished === false) {
            <!-- Annonce qui n'est plus publiée : le repreneur qui a payé garde le dossier et la conversation. -->
            <p class="mt-5 max-w-3xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
              @if (isOwner()) {
                {{ ownerStatusNote(item.listingStatus) }}
              } @else {
                {{ item.listingStatus === 'sold' ? 'Cette entreprise a été vendue.' : 'Cette annonce n’est plus publiée.' }} Le dossier que vous avez débloqué et votre conversation avec le cédant restent accessibles
              }
            </p>
          }
          <!-- En-tête (V8) : photo du cédant ou « Photo illustrative » du secteur, puis secteur en surtitre, titre, région
               et ancienneté ; « Enregistrer » à droite. -->
          <header class="mt-6 overflow-hidden rounded-[1.125rem] bg-white ring-1 ring-border">
            <app-listing-cover class="aspect-[2/1] w-full sm:aspect-[3/1] lg:aspect-[4/1]" [listingId]="item.id" [sector]="item.sector" [photoUrl]="item.coverPhotoUrl" [eager]="true" />
            <div class="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-8">
            <div class="min-w-0 flex-1">
              <p class="eyebrow">{{ item.sector }}</p>
              <h1 class="mt-1.5 text-[length:calc(1.9rem*var(--text-scale,1)*var(--title-scale,1))] leading-tight text-primary sm:text-[length:calc(2.6rem*var(--text-scale,1)*var(--title-scale,1))]">{{ item.title || item.sector + ', ' + item.region }}@if (item.verified) { <app-verified-badge [size]="28" class="ml-2" label="Justificatifs contrôlés par Foundeel" /> }</h1>
              <p class="mt-2 text-base text-muted-foreground">{{ headerLine() }}</p>
              @if (availabilityDate()) {
                <p class="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <svg class="text-emerald-600" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                  Disponibilité confirmée par le cédant le {{ availabilityDate() }}
                </p>
              }
              @if (item.verified || item.featured || item.confidentialityMode === 'reinforced') {
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  @if (item.verified) {
                    <a href="#justificatifs" class="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-sm font-semibold text-sky-700 hover:underline"><app-verified-badge [size]="16" label="Justificatifs contrôlés par Foundeel" />Justificatifs contrôlés</a>
                  }
                  @if (item.featured) {
                    <span class="rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-white">En vedette</span>
                  }
                  @if (item.confidentialityMode === 'reinforced') {
                    <span class="rounded-md bg-[#EAF0FF] px-2 py-0.5 text-xs font-semibold text-accent" title="Le cédant accepte chaque demande avant le paiement">Dossier renforcé</span>
                  }
                </div>
              }
            </div>
            @if (!isOwner()) {
            <app-favorite-button class="self-start sm:self-center" [listingId]="item.id" [label]="item.title || item.sector" [withText]="true" />
            }
            </div>
          </header>

          <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr),24rem]">
            <div class="min-w-0 space-y-6">
              @if ((item.summary || '').trim()) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="summary-title">
                  <h2 id="summary-title" class="text-2xl text-primary">L'activité</h2>
                  <p class="mt-3 text-lg leading-relaxed text-foreground/80">{{ item.summary }}</p>
                </section>
              }

              <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="figures-title">
                <h2 id="figures-title" class="text-2xl text-primary">Les chiffres essentiels</h2>
                <dl class="tabular mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
                  @for (figure of figures(); track figure.label) {
                    <div>
                      <dt class="text-sm text-muted-foreground">{{ figure.label }}</dt>
                      <dd class="mt-0.5 text-xl font-bold text-primary">{{ figure.value }}</dd>
                    </div>
                  }
                  <div>
                    <dt class="text-sm text-muted-foreground">Prix demandé</dt>
                    <dd class="mt-0.5 text-xl font-bold text-accent"><span class="whitespace-nowrap">{{ item.priceMin }}</span> à <span class="whitespace-nowrap">{{ item.priceMax }}</span></dd>
                  </div>
                </dl>
                <p class="mt-5 text-sm text-muted-foreground">Chiffres déclarés par le cédant. Bénéfice et multiple calculés à partir du chiffre d'affaires, de la marge et du milieu de la fourchette de prix. Prix demandé indicatif, non contractuel</p>
              </section>

          @if (item.verified) {
            <section id="justificatifs" class="scroll-mt-32 rounded-[1.125rem] border border-sky-200 bg-sky-50/60 p-6" aria-labelledby="justificatifs-title">
              <h2 id="justificatifs-title" class="flex items-center gap-2 text-lg font-bold text-primary">
                <app-verified-badge [size]="20" label="Justificatifs contrôlés par Foundeel" />
                <span>Justificatifs contrôlés par Foundeel@if (verifiedDate()) { <span class="font-semibold"> le {{ verifiedDate() }}</span> }</span>
              </h2>
              @if (verifiedChecks().length > 0) {
                <ul class="mt-3 grid gap-2 text-base text-foreground/80 sm:grid-cols-2">
                  @for (check of verifiedChecks(); track check) {
                    <li class="flex items-start gap-2">
                      <svg class="mt-1 flex-shrink-0 text-sky-700" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
                      {{ check }}
                    </li>
                  }
                </ul>
              }
              <p class="mt-3 text-sm text-muted-foreground">L'équipe a comparé les justificatifs transmis par le cédant (bilans, extrait Kbis…) avec les chiffres de l'annonce. Ce contrôle de cohérence ne remplace pas votre propre audit</p>
            </section>
          }


              @if (series().length >= 2) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="revenue-title">
                  <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <h2 id="revenue-title" class="text-2xl text-primary">Évolution du chiffre d'affaires</h2>
                    @if (growth() !== null) {
                      <p class="tabular font-bold" [class]="growth()! >= 0 ? 'text-emerald-700' : 'text-destructive'">{{ growth()! >= 0 ? '+' : '' }}{{ growth() }} % sur un an</p>
                    }
                  </div>
                  <p class="mt-1 min-h-6 text-base text-muted-foreground" aria-live="polite">{{ hoveredRevenue() || "Chiffre d'affaires annuel déclaré par le cédant" }}</p>
                  <div class="mt-3 flex h-48 items-end justify-around gap-2 border-b border-border px-2" role="img" [attr.aria-label]="seriesSummary()" (mouseleave)="hoveredYear.set(null)">
                    @for (point of series(); track point.year; let last = $last) {
                      <div class="flex h-full flex-1 cursor-default flex-col items-center justify-end" (mouseenter)="hoveredYear.set(point.year)">
                        @if (last) {
                          <span class="tabular mb-1.5 text-sm font-bold text-primary" aria-hidden="true">{{ euros(point.revenue) }}</span>
                        }
                        <div class="w-7 rounded-t-[4px] transition-colors" [class]="hoveredYear() === point.year ? 'bg-primary' : 'bg-accent'" [style.height.%]="barHeight(point.revenue)" [style.min-height.px]="point.revenue > 0 ? 2 : 0"></div>
                      </div>
                    }
                  </div>
                  <div class="mt-2 flex justify-around gap-2 px-2 text-sm text-muted-foreground" aria-hidden="true">
                    @for (point of series(); track point.year) {
                      <span class="tabular flex-1 text-center">{{ point.year }}</span>
                    }
                  </div>
                  <details class="mt-4 text-base">
                    <summary class="cursor-pointer font-semibold text-accent">Voir les données</summary>
                    <table class="tabular mt-3 w-full max-w-sm text-left">
                      <thead class="text-sm text-muted-foreground"><tr><th class="py-1 pr-4 font-semibold">Année</th><th class="py-1 font-semibold">Chiffre d'affaires</th></tr></thead>
                      <tbody>
                        @for (point of series(); track point.year) {
                          <tr class="border-t border-border"><td class="py-1.5 pr-4">{{ point.year }}</td><td class="py-1.5 font-semibold text-primary">{{ euros(point.revenue) }}</td></tr>
                        }
                      </tbody>
                    </table>
                  </details>
                </section>
              }

              @if (activityFacts().length > 0 || includedLabels().length > 0) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="activity-title">
                  <h2 id="activity-title" class="text-2xl text-primary">L'activité en bref</h2>
                  <p class="mt-1 text-sm text-muted-foreground">{{ activityKindLabel() }} · chiffres déclarés par le cédant</p>
                  @if (activityFacts().length > 0) {
                    <dl class="tabular mt-5 grid gap-4 sm:grid-cols-2">
                      @for (fact of activityFacts(); track fact.label) {
                        <div class="rounded-xl bg-secondary px-4 py-3">
                          <dt class="text-sm text-muted-foreground">{{ fact.label }}</dt>
                          <dd class="mt-0.5 font-bold text-primary">{{ fact.value }}</dd>
                        </div>
                      }
                    </dl>
                  }
                  @if (includedLabels().length > 0) {
                    <h3 class="mt-7 text-lg font-bold text-primary">Inclus dans la vente</h3>
                    <ul class="mt-3 grid gap-2.5 sm:grid-cols-2">
                      @for (label of includedLabels(); track label) {
                        <li class="flex gap-3 text-base text-foreground/85">
                          <svg class="mt-1 flex-shrink-0 text-emerald-700" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                          {{ label }}
                        </li>
                      }
                    </ul>
                  }
                </section>
              }

              @if (hasDossier()) {
              @if (isOwner()) {
                <!-- Le cédant voit tout : la suite n'est lue que par les repreneurs qui ont débloqué le dossier. -->
                <p class="flex items-center gap-2.5 rounded-[14px] border border-dashed border-input px-4 py-3 text-sm text-muted-foreground">
                  <svg class="flex-shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                  Dossier complet : visible seulement des repreneurs qui l'ont débloqué
                </p>
              }
              @if ((item.description || '').trim()) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="presentation-title">
                  <h2 id="presentation-title" class="text-2xl text-primary">Présentation de l'activité</h2>
                  <p class="mt-3 whitespace-pre-line text-lg leading-relaxed text-foreground/85">{{ item.description }}</p>
                </section>
              }

              @if (item.highlights.length > 0) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="highlights-title">
                  <h2 id="highlights-title" class="text-2xl text-primary">Points clés</h2>
                  <ul class="mt-4 grid gap-3 sm:grid-cols-2">
                    @for (highlight of item.highlights; track highlight) {
                      <li class="flex gap-3 text-lg text-foreground/85">
                        <svg class="mt-1.5 flex-shrink-0 text-emerald-700" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                        {{ highlight }}
                      </li>
                    }
                  </ul>
                </section>
              }

              @if ((item.reason || '').trim()) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="reason-title">
                  <h2 id="reason-title" class="text-2xl text-primary">Pourquoi c'est à vendre</h2>
                  <p class="mt-3 whitespace-pre-line text-lg leading-relaxed text-foreground/85">{{ item.reason }}</p>
                </section>
              }

              @if (item.growthNotes) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="growth-title">
                  <h2 id="growth-title" class="text-2xl text-primary">Pistes de croissance</h2>
                  <p class="mt-3 whitespace-pre-line text-lg leading-relaxed text-foreground/85">{{ item.growthNotes }}</p>
                </section>
              }

              } @else {
                @if (paymentNotice()) {
                  <p class="rounded-lg bg-accent/10 px-4 py-3 text-base font-medium text-primary" role="status">{{ paymentNotice() }}</p>
                }
                <section aria-labelledby="locked-title" class="relative min-h-[30rem] overflow-hidden rounded-[1.125rem] bg-white ring-1 ring-border">
                  <div class="space-y-3 p-6 blur-[3px] sm:p-8" aria-hidden="true">
                    @for (width of skeleton; track $index) {
                      <div class="h-3.5 rounded bg-border" [style.width.%]="width"></div>
                    }
                  </div>
                  <div class="absolute inset-0 flex items-center justify-center bg-white/60 p-4">
                    <div class="w-full max-w-md rounded-[14px] border border-border bg-white p-6">
                      <h2 id="locked-title" class="text-xl text-primary">Dans le dossier complet</h2>
                      <ul class="mt-3 space-y-2 text-base text-foreground/85">
                        @for (entry of dossierContents; track entry) {
                          <li class="flex gap-2.5">
                            <svg class="mt-1 flex-shrink-0 text-muted-foreground" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                            {{ entry }}
                          </li>
                        }
                      </ul>
                      <a [routerLink]="demoDossierPath" class="mt-3 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">Voir un exemple de dossier complet</a>
                      @if (canRequest()) {
                        @if (needsInquiry()) {
                          <button type="button" (click)="scrollToInquiry()" class="mt-5 block w-full rounded-[10px] border border-input bg-white px-4 py-2 text-center font-semibold text-primary transition-colors hover:bg-secondary text-sm">Demander l'accès</button>
                        } @else if (inquiryWaiting() || inquiryRefused()) {
                          <p class="mt-4 text-base text-muted-foreground">{{ requestStatusText() }}</p>
                        } @else if (needsCommitment()) {
                          <button type="button" (click)="scrollToRequest()" class="mt-5 block w-full rounded-[10px] border border-input bg-white px-4 py-2 text-center font-semibold text-primary transition-colors hover:bg-secondary text-sm">Débloquer le dossier</button>
                        } @else if (needsUnlock()) {
                          <button type="button" (click)="buyAccess()" [disabled]="buying()" class="mt-4 block w-full rounded-[10px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-60 text-sm">{{ buying() ? 'Ouverture du paiement…' : unlockLabel }}</button>
                          @if (buyError()) {
                            <p class="mt-3 text-sm font-medium text-red-700" role="alert">{{ buyError() }}</p>
                          }
                        }
                      } @else if (cta()) {
                        @if (cta()!.buy) {
                          <button type="button" (click)="buyAccess()" [disabled]="buying()" class="mt-5 block w-full rounded-[10px] border border-input bg-white px-4 py-2 text-center font-semibold text-primary transition-colors hover:bg-secondary disabled:cursor-wait disabled:opacity-60 text-sm">{{ buying() ? 'Ouverture du paiement…' : cta()!.label }}</button>
                        @if (buyError()) {
                          <p class="mt-3 text-sm font-medium text-red-700" role="alert">{{ buyError() }}</p>
                        }
                        } @else {
                          <a [routerLink]="cta()!.link" [queryParams]="cta()!.params" [fragment]="cta()!.fragment" class="mt-5 block rounded-[10px] border border-input bg-white px-4 py-2 text-center font-semibold text-primary transition-colors hover:bg-secondary text-sm">{{ cta()!.label }}</a>
                        }
                      } @else {
                        <p class="mt-4 text-base text-muted-foreground">{{ lockedMessage() }}</p>
                      }
                    </div>
                  </div>
                </section>

                @if (needsCommitment()) {
                  <section id="demande-acces" class="scroll-mt-24 rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="request-title">
                    <h2 id="request-title" class="text-2xl text-primary">Débloquer le dossier et le contact</h2>
                    @if (isReinforced()) {
                      <p class="mt-3 rounded-lg bg-emerald-50 px-4 py-3 text-base font-medium text-emerald-800" role="status">Le cédant a accepté votre demande. Vous êtes libre de débloquer le dossier ou non</p>
                    }
                    <p class="mt-2 text-base text-muted-foreground">
                      Acceptez l'engagement de confidentialité envers le cédant, puis payez {{ introPrice }} : le dossier complet,
                      ses coordonnées et la messagerie avec lui s'ouvrent aussitôt{{ isReinforced() ? '' : ', sans attendre son accord' }}
                    </p>
                    <label for="request-message" class="mb-1.5 mt-5 block font-semibold text-primary">Un mot pour le cédant <span class="font-normal text-muted-foreground">(facultatif)</span></label>
                    <textarea id="request-message" rows="5" maxlength="1500" [value]="requestMessage()" (input)="requestMessage.set($any($event.target).value)" class="w-full resize-y rounded-lg border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" placeholder="Parcours, budget et financement envisagés, pourquoi cette entreprise vous intéresse, délai souhaité."></textarea>
                    <p class="mt-1 text-sm text-muted-foreground">Le cédant est prévenu de votre accès et voit votre nom, votre profil repreneur et ce message</p>

                    <details class="mt-5 rounded-lg bg-white p-4 ring-1 ring-border" [open]="ndaOpen()" (toggle)="ndaOpen.set($any($event.target).open)">
                      <summary class="cursor-pointer font-semibold text-primary">Lire l'engagement de confidentialité</summary>
                      <div class="mt-3 max-h-80 space-y-4 overflow-y-auto pr-2 text-sm leading-relaxed text-foreground/85">
                        @for (article of ndaArticles(); track article.title) {
                          <div>
                            <h3 class="font-semibold text-primary">{{ article.title }}</h3>
                            @for (paragraph of article.paragraphs; track $index) {
                              <p class="mt-1">{{ paragraph }}</p>
                            }
                          </div>
                        }
                        <p class="text-muted-foreground">Version {{ ndaVersion }}. Foundeel n'est pas partie à cet engagement et n'assure pas de conseil juridique</p>
                      </div>
                    </details>
                    <label class="mt-4 flex cursor-pointer items-start gap-3">
                      <input type="checkbox" [checked]="ndaAccepted()" (change)="ndaAccepted.set($any($event.target).checked)" class="mt-1 h-5 w-5 flex-shrink-0 accent-[#2450E8]">
                      <span class="text-base text-foreground/85">J'ai lu et j'accepte l'engagement de confidentialité envers le cédant de cette entreprise</span>
                    </label>

                    @if (creditBalance() > 0) {
                      <label class="mt-3 flex cursor-pointer items-start gap-3">
                        <input type="checkbox" [checked]="useCredit()" (change)="useCredit.set($any($event.target).checked)" class="mt-1 h-5 w-5 flex-shrink-0 accent-[#2450E8]">
                        <span class="text-base text-foreground/85">Utiliser mon crédit de 50 € : aucun paiement</span>
                      </label>
                    }

                    @if (requestError()) {
                      <p class="mt-4 rounded-lg bg-red-50 px-4 py-3 text-base text-red-800" role="alert">{{ requestError() }}</p>
                    }
                    <button type="button" (click)="sendRequest()" [disabled]="requestBusy() || buying() || !ndaAccepted()" class="mt-5 rounded-lg bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50 text-sm">
                      {{ requestBusy() || buying() ? (useCredit() ? 'Ouverture du dossier…' : 'Ouverture du paiement…') : unlockLabel }}
                    </button>
                  </section>
                }

                @if (needsInquiry() || inquiryWaiting() || inquiryRefused()) {
                  <section id="demande-prealable" class="scroll-mt-24 rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="inquiry-title">
                    <h2 id="inquiry-title" class="text-2xl text-primary">Demander l'accès au dossier</h2>
                    @if (inquiryNotice()) {
                      <p class="mt-3 rounded-lg bg-accent/10 px-4 py-3 text-base font-medium text-primary" role="status">{{ inquiryNotice() }}</p>
                    }
                    @if (inquiryWaiting()) {
                      <p class="mt-3 text-base text-foreground/85">{{ requestStatusText() }}</p>
                      <p class="mt-2 text-sm text-muted-foreground">Sans réponse, le cédant est relancé après 24 heures. Après 72 heures, la demande expire sans aucun débit et vous pouvez la renouveler</p>
                    } @else if (inquiryRefused()) {
                      <p class="mt-3 text-base text-foreground/85">{{ requestStatusText() }}</p>
                      <a routerLink="/ma" class="mt-4 inline-block font-medium text-accent underline-offset-4 hover:underline">Voir les autres entreprises</a>
                    } @else {
                      <p class="mt-2 text-base text-muted-foreground">
                        Ce cédant examine chaque demande avant d'ouvrir son dossier. Votre demande est gratuite : s'il l'accepte,
                        vous choisissez ensuite de débloquer le dossier ({{ introPrice }}) ou non. Il répond sous 72 heures
                      </p>
                      @if (myInquiry()?.status === 'expired') {
                        <p class="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-base text-amber-900">Votre précédente demande a expiré sans réponse, sans aucun débit. Vous pouvez la renouveler</p>
                      } @else if (myInquiry()?.status === 'obsolete') {
                        <p class="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-base text-amber-900">L'annonce a changé depuis votre précédente demande : envoyez une nouvelle demande</p>
                      }
                      <div class="mt-5 rounded-xl bg-secondary p-4">
                        <p class="text-sm font-semibold text-primary">Transmis au cédant avec votre demande</p>
                        <p class="mt-1 text-base text-foreground/85">{{ shareSummary() }}</p>
                        <a routerLink="/profil/modifier" class="mt-1 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">Compléter mon profil</a>
                      </div>
                      <label for="inquiry-budget" class="mb-1.5 mt-5 block font-semibold text-primary">Votre budget <span class="text-destructive" aria-hidden="true">*</span></label>
                      <select id="inquiry-budget" [value]="inquiryBudget()" (change)="inquiryBudget.set($any($event.target).value)" class="w-full rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" aria-required="true">
                        <option value="">Choisir une tranche</option>
                        @for (range of budgetRanges; track range) {
                          <option [value]="range">{{ range }}</option>
                        }
                      </select>
                      <label for="inquiry-project" class="mb-1.5 mt-4 block font-semibold text-primary">Votre projet de reprise <span class="text-destructive" aria-hidden="true">*</span></label>
                      <textarea id="inquiry-project" rows="5" maxlength="1200" [value]="inquiryProject()" (input)="inquiryProject.set($any($event.target).value)" aria-required="true" aria-describedby="inquiry-project-help" class="w-full resize-y rounded-[10px] border border-input bg-white px-4 py-3 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" placeholder="Votre parcours, ce qui vous attire dans cette entreprise, le financement envisagé, votre calendrier"></textarea>
                      <p id="inquiry-project-help" class="mt-1 text-sm text-muted-foreground">20 caractères au moins ({{ inquiryProject().trim().length }}/1 200)</p>
                      <label class="mt-4 flex cursor-pointer items-start gap-3">
                        <input type="checkbox" [checked]="inquiryConsent()" (change)="inquiryConsent.set($any($event.target).checked)" class="mt-1 h-5 w-5 flex-shrink-0 accent-[#2450E8]">
                        <span class="text-base text-foreground/85">J'accepte de partager mon nom, ma ville, ma présentation, mon budget et mon projet avec le cédant de cette entreprise</span>
                      </label>
                      @if (inquiryError()) {
                        <p class="mt-4 rounded-lg bg-red-50 px-4 py-3 text-base text-red-800" role="alert">{{ inquiryError() }}</p>
                      }
                      <button type="button" (click)="sendInquiry()" [disabled]="inquiryBusy() || !inquiryReady()" class="mt-5 rounded-lg bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-not-allowed disabled:opacity-50 text-sm">
                        {{ inquiryBusy() ? 'Envoi…' : 'Envoyer ma demande gratuite' }}
                      </button>
                      <p class="mt-2 text-sm text-muted-foreground">Aucun montant n'est débité sans l'accord du cédant</p>
                    }
                  </section>
                }
              }

              @if (!isOwner()) {
              <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="next-title">
                <h2 id="next-title" class="text-2xl text-primary">Les prochaines étapes</h2>
                <ol class="mt-5 space-y-5">
                  @for (step of steps(); track step.title; let index = $index) {
                    <li class="flex gap-4">
                      @if (index === 0 && unlockedForMe()) {
                        <span class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></span>
                        <div>
                          <p class="text-lg font-semibold text-primary">Dossier débloqué<span class="sr-only"> : étape terminée</span></p>
                          <p class="mt-1 text-base leading-relaxed text-muted-foreground">Le dossier complet, les coordonnées du cédant et la messagerie sont ouverts</p>
                        </div>
                      } @else {
                        <span class="tabular flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-border font-semibold text-primary">{{ index + 1 }}</span>
                        <div>
                          <p class="text-lg font-semibold text-primary">{{ step.title }}</p>
                          <p class="mt-1 text-base leading-relaxed text-muted-foreground">{{ step.text }}</p>
                        </div>
                      }
                    </li>
                  }
                </ol>
                @if (features.pros) {
                <a routerLink="/pros" class="mt-5 inline-block font-medium text-accent underline-offset-4 hover:underline">Trouver un expert-comptable ou un avocat dans l'annuaire</a>
                }
              </section>
              }

              @if (showNotes()) {
                <!-- Mon suivi privé : visible de soi seul, jamais du cédant (2026-12-21-suivi-prive-disponibilite.sql). -->
                <details class="group rounded-[1.125rem] bg-white ring-1 ring-border" [open]="notesOpen()" (toggle)="onNotesToggle($event)">
                  <summary class="flex cursor-pointer list-none items-center gap-3 p-6 sm:px-8">
                    <svg class="text-accent" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/></svg>
                    <span class="flex-1">
                      <span class="block text-xl font-semibold text-primary">Mon suivi privé@if (savedNote()) { <span class="font-normal text-muted-foreground"> · {{ stepLabel(savedNote()!.step) }}</span> }</span>
                      <span class="block text-sm text-muted-foreground">Visible par vous seul, jamais par le cédant</span>
                    </span>
                    <svg class="transition-transform group-open:rotate-180" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  </summary>
                  <div class="border-t border-border p-6 sm:px-8">
                    <div class="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label for="note-step" class="text-sm font-semibold text-primary">Étape</label>
                        <select id="note-step" class="mt-1.5 w-full rounded-[10px] border border-input bg-white px-3 py-2 text-sm" [value]="noteStep()" (change)="setNoteStep($event)">
                          @for (step of noteSteps; track step.value) {
                            <option [value]="step.value" [selected]="step.value === noteStep()">{{ step.label }}</option>
                          }
                        </select>
                      </div>
                      <div>
                        <label for="note-remind" class="text-sm font-semibold text-primary">Date de relance</label>
                        <input id="note-remind" type="date" class="mt-1.5 w-full rounded-[10px] border border-input bg-white px-3 py-2 text-sm" [value]="noteRemind()" (input)="noteRemind.set(inputValue($event))">
                      </div>
                    </div>
                    <label for="note-text" class="mt-4 block text-sm font-semibold text-primary">Mes notes</label>
                    <textarea id="note-text" rows="4" [attr.maxlength]="noteMax" class="mt-1.5 w-full rounded-[10px] border border-input bg-white px-3 py-2 text-sm leading-relaxed" placeholder="Questions à poser, points à vérifier, impressions après l'échange…" [value]="noteText()" (input)="noteText.set(inputValue($event))"></textarea>
                    <div class="mt-3 flex flex-wrap items-center gap-3">
                      <button type="button" (click)="saveNote()" [disabled]="noteSaving()" class="rounded-[10px] bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-70">Enregistrer</button>
                      @if (savedNote()) {
                        <button type="button" (click)="removeNote()" [disabled]="noteSaving()" class="text-sm font-semibold text-muted-foreground hover:text-destructive">Effacer mon suivi</button>
                      }
                      <span class="text-sm text-muted-foreground" role="status">{{ noteMessage() }}</span>
                    </div>
                  </div>
                </details>
              }

              @if (isBuyer() && hasDossier() && !isOwner()) {
                <section class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8" aria-labelledby="analyse-title" aria-live="polite">
                  <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 id="analyse-title" class="text-2xl text-primary">Analyse assistée par IA</h2>
                      <p class="mt-2 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
                        Synthèse, évolution du chiffre d'affaires, rentabilité, points de vigilance et questions à poser au cédant. Incluse dans votre déblocage
                      </p>
                    </div>
                    @if (!analysis()) {
                      <button type="button" (click)="analyse()" [disabled]="analysing()" class="flex-shrink-0 rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary disabled:cursor-wait disabled:opacity-60 text-sm">
                        {{ analysing() ? 'Analyse en cours…' : 'Voir l’analyse' }}
                      </button>
                    }
                  </div>

                  @if (analysisError()) {
                    <p class="mt-4 text-base text-destructive" role="alert">{{ analysisError() }}</p>
                  }

                  @if (analysis(); as result) {
                    <p class="mt-6 text-lg leading-relaxed text-foreground/85">{{ result.analysis.summary }}</p>

                    @if (analysisFigures().length > 0) {
                      <div class="mt-6 rounded-xl bg-secondary/60 p-4 sm:p-5">
                        <h3 class="font-semibold text-primary">Chiffres calculés par Foundeel</h3>
                        <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                          @for (figure of analysisFigures(); track figure.label) {
                            <div>
                              <dt class="text-sm text-muted-foreground">{{ figure.label }}</dt>
                              <dd class="tabular font-semibold text-primary">{{ figure.value }}</dd>
                            </div>
                          }
                        </dl>
                        <p class="mt-3 text-sm text-muted-foreground">Calculés à partir des chiffres déclarés par le cédant, puis commentés par l'IA</p>
                      </div>
                    }

                    <div class="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-2">
                      @for (block of analysisTexts(); track block.title) {
                        @if (block.text) {
                          <div>
                            <h3 class="font-semibold text-primary">{{ block.title }}</h3>
                            <p class="mt-2 text-base leading-relaxed text-foreground/85">{{ block.text }}</p>
                          </div>
                        }
                      }
                      @for (block of analysisBlocks(); track block.title) {
                        @if (block.items.length > 0) {
                          <div>
                            <h3 class="font-semibold text-primary">{{ block.title }}</h3>
                            <ul class="mt-2 list-disc space-y-1.5 pl-5 text-base leading-relaxed text-foreground/85">
                              @for (point of block.items; track point) {
                                <li>{{ point }}</li>
                              }
                            </ul>
                          </div>
                        }
                      }
                    </div>
                  }

                  <p class="mt-6 text-sm leading-relaxed text-muted-foreground">
                    Analyse indicative, générée automatiquement à partir des seules informations déclarées dans l'annonce. Elle ne remplace pas
                    le badge « Dossier vérifié » et ne constitue ni une valorisation, ni un conseil juridique, comptable ou financier : faites
                    vérifier le dossier par un expert-comptable et un avocat avant toute offre.
                  </p>
                </section>
              }

              @if (!isOwner()) {
                <a routerLink="/contact" [queryParams]="{ sujet: 'probleme' }" class="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-destructive">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/></svg>
                  Signaler cette annonce
                </a>
              }
            </div>

            <aside class="lg:order-none" aria-label="Contacter le cédant">
              <div class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8 lg:sticky lg:top-24">
                @if (!isOwner() && !hasDossier()) {
                  <!-- V3 : le dossier complet et son prix, avant les actions. -->
                  <p class="eyebrow">Pour aller plus loin</p>
                  <h2 class="mt-2 text-2xl text-primary">Découvrez le dossier complet</h2>
                  <p class="mt-3 text-base leading-relaxed text-muted-foreground">Les informations détaillées et le contact du cédant, après engagement de confidentialité</p>
                  <p class="tabular mt-6 flex items-baseline gap-2"><span class="text-[length:calc(2.6rem*var(--text-scale,1)*var(--title-scale,1))] font-extrabold leading-none tracking-[-0.04em] text-primary">{{ introPrice }}</span><span class="text-muted-foreground">TTC, paiement unique</span></p>
                } @else {
                  @if (unlockedForMe()) {
                    <p class="mb-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>Dossier débloqué</p>
                  }
                  <p class="text-sm text-muted-foreground">Prix demandé</p>
                  <p class="tabular mt-1 text-[length:calc(1.75rem*var(--text-scale,1)*var(--title-scale,1))] font-bold leading-tight text-accent"><span class="whitespace-nowrap">{{ item.priceMin }}</span> à <span class="whitespace-nowrap">{{ item.priceMax }}</span></p>
                  @if (metrics()?.multiple !== null && metrics()?.multiple !== undefined) {
                    <p class="tabular mt-1 text-base text-muted-foreground">Soit {{ multipleLabel(metrics()!.multiple) }} le bénéfice annuel</p>
                  }
                }

                @if (isOwner()) {
                  <p class="mt-5 border-t border-border pt-5 text-base text-foreground/85">C'est votre annonce. Les repreneurs voient la partie publique ; le dossier complet et vos coordonnées, une fois débloqués</p>
                  @if (item.contactInfo) {
                    <p class="mt-4 text-sm text-muted-foreground">Coordonnées transmises aux repreneurs</p>
                    <p class="mt-1 whitespace-pre-line break-words text-base font-medium text-primary">{{ item.contactInfo }}</p>
                  }
                  <a routerLink="/ma/statistiques" class="mt-5 block rounded-[10px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Voir les statistiques</a>
                  <a routerLink="/ma/deposer" [queryParams]="{ modifier: item.id }" class="mt-3 block rounded-[10px] border border-input bg-white px-4 py-2 text-center font-semibold text-primary transition-colors hover:bg-secondary text-sm">Modifier l'annonce</a>
                  <a routerLink="/ma/mes-annonces" class="mt-3 block text-center font-medium text-accent underline-offset-4 hover:underline">Gérer mes annonces</a>
                } @else if (canContact()) {
                  <a [routerLink]="'/messages'" [queryParams]="{ conversation: item.ownerId, annonce: item.id }" class="mt-5 block rounded-[10px] bg-accent px-4 py-2 font-semibold text-center font-medium text-white transition-colors hover:bg-[#173bc3] text-sm">Contacter le cédant</a>
                  @if (creditNote(); as note) {
                    <p class="mt-3 text-sm" [class]="note.css" role="status">{{ note.text }}</p>
                  }
                  @if (item.contactInfo) {
                    <div class="mt-5 border-t border-border pt-5">
                      <p class="text-sm text-muted-foreground">Coordonnées transmises par le cédant</p>
                      <p class="mt-1 whitespace-pre-line break-words text-base font-medium text-primary">{{ item.contactInfo }}</p>
                    </div>
                  }
                } @else if (sellerGone()) {
                  <div class="mt-5 border-t border-border pt-5">
                    <p class="text-base text-foreground/85">Le cédant a supprimé son compte : la messagerie est fermée, le dossier reste consultable</p>
                    @if (item.contactInfo) {
                      <p class="mt-4 text-sm text-muted-foreground">Coordonnées transmises par le cédant</p>
                      <p class="mt-1 whitespace-pre-line break-words text-base font-medium text-primary">{{ item.contactInfo }}</p>
                    }
                  </div>
                } @else if (canRequest()) {
                  <div class="mt-5 border-t border-border pt-5">
                    <p class="text-base font-semibold" [class]="requestStatusCss()">{{ requestStatusText() }}</p>
                    @if (needsInquiry()) {
                      <button type="button" (click)="scrollToInquiry()" class="mt-4 block w-full rounded-[10px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Demander l'accès</button>
                      <p class="mt-3 text-sm text-muted-foreground">Demande gratuite. {{ pricingNote }}</p>
                    } @else if (needsCommitment()) {
                      <button type="button" (click)="scrollToRequest()" class="mt-4 block w-full rounded-[10px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">Débloquer le dossier</button>
                    } @else if (needsUnlock()) {
                      <button type="button" (click)="buyAccess()" [disabled]="buying()" class="mt-4 block w-full rounded-[10px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-60 text-sm">{{ buying() ? 'Ouverture du paiement…' : unlockLabel }}</button>
                      @if (buyError()) {
                        <p class="mt-3 text-sm font-medium text-red-700" role="alert">{{ buyError() }}</p>
                      }
                    }
                    @if (needsCommitment() || needsUnlock()) {
                      <p class="mt-3 text-sm text-muted-foreground">{{ pricingNote }}</p>
                    }
                  </div>
                } @else if (!hasDossier()) {
                  <div class="mt-5 border-t border-border pt-5">
                    <p class="text-base text-foreground/85">{{ lockedMessage() }}</p>
                    @if (cta(); as action) {
                      @if (action.buy) {
                        <button type="button" (click)="buyAccess()" [disabled]="buying()" class="mt-4 block w-full rounded-[10px] bg-accent px-4 py-2 text-center font-semibold text-white transition-colors hover:bg-[#173bc3] disabled:cursor-wait disabled:opacity-60 text-sm">{{ buying() ? 'Ouverture du paiement…' : action.label }}</button>
                        @if (buyError()) {
                          <p class="mt-3 text-sm font-medium text-red-700" role="alert">{{ buyError() }}</p>
                        }
                        <a routerLink="/tarifs" fragment="repreneurs" class="mt-3 block text-center font-medium text-accent underline-offset-4 hover:underline">Ce que comprend l'accès</a>
                      } @else {
                        <a [routerLink]="action.link" [queryParams]="action.params" [fragment]="action.fragment" class="mt-4 block rounded-[10px] bg-accent px-4 py-2 font-semibold text-center font-medium text-white transition-colors hover:bg-[#173bc3] text-sm">{{ action.label }}</a>
                      }
                      @if (!isAuthenticated()) {
                        <a routerLink="/connexion" [queryParams]="{ returnUrl: currentUrl() }" class="mt-3 block text-center font-medium text-accent underline-offset-4 hover:underline">J'ai déjà un compte</a>
                      }
                    }
                  </div>
                }

                @if (!isOwner()) {
                <dl class="mt-6 divide-y divide-border border-t border-border text-sm">
                  <div class="flex items-center justify-between gap-4 py-3.5"><dt class="text-muted-foreground">Commission sur la vente</dt><dd class="font-medium text-primary">Aucune</dd></div>
                  <div class="flex items-center justify-between gap-4 py-3.5"><dt class="text-muted-foreground">Confidentialité</dt><dd class="font-medium text-primary">{{ isReinforced() ? 'Accord préalable du cédant' : 'Engagement préalable' }}</dd></div>
                  <div class="flex items-center justify-between gap-4 pt-3.5"><dt class="text-muted-foreground">Échanges</dt><dd class="font-medium text-primary">Messagerie confidentielle</dd></div>
                </dl>
                }
              </div>
            </aside>
          </div>

          @if (canContact() || cta() || needsInquiry() || needsCommitment() || needsUnlock()) {
            <div class="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-border bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
              <div class="min-w-0">
                <p class="text-sm text-muted-foreground">Prix demandé</p>
                <p class="tabular truncate text-lg font-semibold text-accent">{{ item.priceMin }} à {{ item.priceMax }}</p>
              </div>
              @if (canContact()) {
                <a [routerLink]="'/messages'" [queryParams]="{ conversation: item.ownerId, annonce: item.id }" class="flex-shrink-0 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">Contacter</a>
              } @else if (needsInquiry()) {
                <button type="button" (click)="scrollToInquiry()" class="flex-shrink-0 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">Demander l'accès</button>
              } @else if (needsCommitment()) {
                <button type="button" (click)="scrollToRequest()" class="flex-shrink-0 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">Débloquer le dossier</button>
              } @else if (needsUnlock()) {
                <button type="button" (click)="buyAccess()" [disabled]="buying()" class="flex-shrink-0 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] disabled:opacity-60 text-sm">{{ buying() ? 'Ouverture…' : 'Débloquer le dossier' }}</button>
              } @else if (cta()) {
                @if (cta()!.buy) {
                  <button type="button" (click)="buyAccess()" [disabled]="buying()" class="flex-shrink-0 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] disabled:opacity-60 text-sm">{{ buying() ? 'Ouverture…' : cta()!.short }}</button>
                } @else {
                  <a [routerLink]="cta()!.link" [queryParams]="cta()!.params" [fragment]="cta()!.fragment" class="flex-shrink-0 rounded-[10px] bg-accent px-4 py-2 font-semibold text-white hover:bg-[#173bc3] text-sm">{{ cta()!.short }}</a>
                }
              }
            </div>
          }
        } @else if (loaded()) {
          <div class="mt-10 rounded-2xl bg-white p-10 text-center shadow-lg">
            <p class="text-lg text-muted-foreground">Cette annonce n'existe pas ou n'est plus disponible</p>
            <a routerLink="/ma" class="mt-4 inline-block font-medium text-accent underline-offset-4 hover:underline">Voir les annonces en cours</a>
          </div>
        }
      </div>
    </div>
    @if (!isAuthenticated()) {
      <!-- Téléphones : place pour la barre fixe du prix, qui sinon couvre le bas du pied de page. -->
      <div class="bg-[#F8F9FD] pb-24 lg:pb-0"><app-footer /></div>
    }
  `
})
export class MaDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly maService = inject(MaService);
  private readonly ai = inject(AiService);
  private readonly auth = inject(AuthService);
  private readonly navState = inject(NavStateService);
  private readonly payment = inject(PaymentService);
  readonly buying = signal(false);
  readonly buyError = signal('');
  private readonly stats = inject(StatsService);
  private readonly access = inject(ListingAccessService);
  private readonly favorites = inject(FavoritesService);
  private readonly notes = inject(ListingNotesService);

  // Disponibilité confirmée par le cédant (tous les 30 jours) ; une date plus ancienne n'est pas affichée.
  readonly availabilityDate = computed(() => {
    const at = this.listing()?.availabilityConfirmedAt;
    if (!at || Date.now() - new Date(at).getTime() > 31 * 86400000) {
      return '';
    }
    return new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  });

  // « Mon suivi privé » : entreprise enregistrée, dossier débloqué ou suivi déjà commencé.
  readonly noteSteps = LISTING_NOTE_STEPS;
  readonly noteMax = LISTING_NOTE_MAX;
  readonly savedNote = signal<ListingNote | null>(null);
  readonly noteStep = signal<ListingNoteStep>('a_etudier');
  readonly noteText = signal('');
  readonly noteRemind = signal('');
  readonly noteSaving = signal(false);
  readonly noteMessage = signal('');
  readonly notesOpen = signal(false);
  readonly showNotes = computed(() => {
    const listing = this.listing();
    return !!listing && this.isAuthenticated() && !this.isOwner()
      && (this.hasDossier() || !!this.savedNote() || this.favorites.isFavorite(listing.id));
  });

  stepLabel(step: string): string {
    return listingNoteStepLabel(step);
  }

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  setNoteStep(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const step = LISTING_NOTE_STEPS.find(item => item.value === value)?.value;
    if (step) {
      this.noteStep.set(step);
    }
  }

  onNotesToggle(event: Event): void {
    this.notesOpen.set((event.target as HTMLDetailsElement).open);
  }

  private applyNote(note: ListingNote | null): void {
    this.savedNote.set(note);
    this.noteStep.set(note?.step ?? 'a_etudier');
    this.noteText.set(note?.note ?? '');
    this.noteRemind.set(note?.remindOn ?? '');
  }

  private async loadNote(listingId: string): Promise<void> {
    if (!this.auth.isAuthenticated()) {
      return;
    }
    await this.favorites.ensureLoaded();
    this.applyNote(await this.notes.get(listingId));
  }

  async saveNote(): Promise<void> {
    const listing = this.listing();
    if (!listing || this.noteSaving()) {
      return;
    }
    this.noteSaving.set(true);
    this.noteMessage.set('');
    try {
      const saved = await this.notes.save(listing.id, { step: this.noteStep(), note: this.noteText(), remindOn: this.noteRemind() || null });
      if (!saved) {
        this.noteMessage.set('Le suivi n’a pas pu être enregistré. Réessayez dans un instant');
        return;
      }
      this.applyNote(saved);
      this.noteMessage.set('Suivi enregistré');
    } finally {
      this.noteSaving.set(false);
    }
  }

  async removeNote(): Promise<void> {
    const listing = this.listing();
    if (!listing || this.noteSaving()) {
      return;
    }
    this.noteSaving.set(true);
    try {
      if (await this.notes.remove(listing.id)) {
        this.applyNote(null);
        this.noteMessage.set('Suivi effacé');
      }
    } finally {
      this.noteSaving.set(false);
    }
  }
  private readonly loadedListing = signal<MaListingData | undefined>(undefined);

  private readonly listingId = toSignal(
    this.route.params.pipe(map((params: Record<string, string>) => params['id'] ?? '')),
    { initialValue: '' }
  );

  readonly listing = computed(() => this.loadedListing());
  readonly loaded = signal(false);
  readonly metrics = computed(() => {
    const listing = this.listing();
    return listing ? listingMetrics(listing) : null;
  });
  readonly published = computed(() => publishedLabel(this.metrics()?.publishedAt ?? null));
  // « Île-de-France · 7 ans d'activité · Cession · Publiée hier » : seulement ce qui est renseigné.
  readonly headerLine = computed(() => {
    const listing = this.listing();
    if (!listing) {
      return '';
    }
    const age = (listing.age ?? '').trim();
    return [listing.region, age && /\d/.test(age) ? `${age} d'activité` : '', listing.type, this.published()].filter(Boolean).join(' · ');
  });
  readonly figures = computed(() => {
    const listing = this.listing();
    const metrics = this.metrics();

    if (!listing || !metrics) {
      return [];
    }

    return [
      { label: listing.revenueYear ? `CA ${listing.revenueYear}` : "Chiffre d'affaires", value: formatEuros(metrics.revenue) },
      { label: 'Bénéfice net', value: formatEuros(metrics.netProfit) },
      { label: 'Marge nette', value: listing.margin },
      { label: 'Multiple du bénéfice', value: formatMultiple(metrics.multiple) },
      { label: 'Ancienneté', value: listing.age },
      { label: 'Type de cession', value: listing.type },
    ];
  });
  readonly verifiedDate = computed(() => {
    const value = this.listing()?.verifiedAt;
    return value ? new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  });
  readonly verifiedChecks = computed(() => (this.listing()?.verifiedChecks ?? []).map(check => labelOf(VERIFIED_CHECKS, check)));
  readonly features = FEATURES;
  readonly multipleLabel = formatMultiple;
  readonly euros = formatEuros;

  // Annonce enrichie : évolution du chiffre d'affaires et activité (colonnes publiques).
  readonly series = computed(() => {
    const listing = this.listing();
    return listing ? revenueSeries(listing.revenueHistory, listing.revenueYear, this.metrics()?.revenue ?? null) : [];
  });
  readonly growth = computed(() => lastGrowth(this.series()));
  readonly hoveredYear = signal<number | null>(null);
  readonly hoveredRevenue = computed(() => {
    const point = this.series().find(entry => entry.year === this.hoveredYear());
    return point ? `${point.year} : ${formatEuros(point.revenue)}` : '';
  });
  readonly seriesSummary = computed(() =>
    "Chiffre d'affaires annuel : " + this.series().map(point => `${point.year}, ${formatEuros(point.revenue)}`).join(' ; ')
  );
  readonly activityKind = computed(() => {
    const listing = this.listing();
    return listing?.activityKind ?? guessActivityKind(listing?.sector);
  });
  readonly activityKindLabel = computed(() => ACTIVITY_KINDS.find(kind => kind.value === this.activityKind())?.label ?? '');
  readonly activityFacts = computed(() => {
    const listing = this.listing();

    if (!listing) {
      return [];
    }

    // Indicateurs propres au type d'activité d'abord (bail, couverts, MRR…).
    const facts: Array<{ label: string; value: string }> = metricFacts(this.activityKind(), listing.sectorMetrics ?? {})
      .map(fact => ({ label: fact.label, value: fact.value }));

    if (listing.teamSize !== null && listing.teamSize !== undefined) {
      facts.push({ label: 'Équipe (hors dirigeant)', value: listing.teamSize === 0 ? 'Aucune, le dirigeant seul' : `${listing.teamSize} ${listing.teamSize > 1 ? 'personnes' : 'personne'}` });
    }

    if (listing.ownerHoursPerWeek !== null && listing.ownerHoursPerWeek !== undefined) {
      facts.push({ label: 'Temps du dirigeant', value: `${listing.ownerHoursPerWeek} h par semaine` });
    }

    if (listing.monthlyVisitors !== null && listing.monthlyVisitors !== undefined) {
      facts.push({ label: 'Visiteurs par mois', value: listing.monthlyVisitors.toLocaleString('fr-FR') });
    }

    if (listing.acquisitionChannels?.length) {
      facts.push({ label: "Canaux d'acquisition", value: listing.acquisitionChannels.map(value => labelOf(ACQUISITION_CHANNELS, value as AcquisitionChannel)).join(', ') });
    }

    return facts;
  });
  readonly includedLabels = computed(() =>
    (this.listing()?.includedAssets ?? []).map(value => labelOf(INCLUDED_ASSETS, value as IncludedAsset))
  );

  barHeight(revenue: number): number {
    const max = Math.max(...this.series().map(point => point.revenue), 1);
    return (revenue / max) * 100;
  }
  ownerStatusNote(status: string | undefined): string {
    switch (status) {
      case 'draft': return 'Brouillon : visible par vous seul. Reprenez-le depuis « Mes annonces »';
      case 'changes_requested': return 'À corriger : notre équipe attend vos modifications avant de publier l’annonce';
      case 'refused': return 'Annonce refusée par la modération : elle n’est pas visible';
      case 'withdrawn': return 'Vous avez retiré cette annonce : elle n’est plus visible';
      case 'sold': return 'Annonce vendue : elle n’est plus visible';
      default: return 'En relecture : l’annonce sera visible après validation par notre équipe';
    }
  }

  readonly isOwner = computed(() => {
    const ownerId = this.listing()?.ownerId;
    return !!ownerId && ownerId === this.auth.currentUser()?.uid;
  });
  // Contact : acheteur (accès vérifié par le guard et par Supabase) face au propriétaire de l'annonce.
  readonly canContact = computed(() => this.hasDossier() && this.isBuyer() && !!this.listing()?.ownerId && !this.isOwner());
  // Annonce dont le cédant a supprimé son compte : le repreneur qui l'a débloquée garde le dossier, sans messagerie.
  readonly sellerGone = computed(() => this.hasDossier() && !!this.listing() && !this.listing()?.ownerId);

  // Dossier complet renvoyé par Supabase (acheteur avec accès, propriétaire, admin) ; sinon partie anonymisée.
  readonly hasDossier = signal(false);
  readonly isAuthenticated = computed(() => this.auth.isAuthenticated());
  readonly currentUrl = computed(() => `/ma/annonce/${this.listingId()}`);
  readonly skeleton = [92, 100, 85, 96, 70, 0, 88, 100, 64, 0, 95, 82, 100, 58];
  readonly demoDossierPath = DEMO_DOSSIER_PATH;
  readonly dossierContents = [
    "La présentation détaillée de l'activité",
    'Le motif de la cession et les pistes de croissance',
    'Les coordonnées du cédant et la messagerie',
    "L'analyse assistée par IA (rentabilité, points de vigilance, questions)",
  ];
  // Mise en relation à l'unité : engagement de confidentialité puis paiement, sans accord du cédant.
  readonly introPrice = OFFER_PRICES.INTRO.label.replace(/ /g, '\u00a0');
  readonly unlockLabel = "Débloquer le dossier";
  readonly pricingNote = `Paiement unique de ${this.introPrice} TTC pour cette entreprise, sans abonnement.`;
  readonly lockedMessage = computed(() => {
    if (!this.isAuthenticated()) {
      return `Créez votre compte (gratuit), puis débloquez le dossier complet et le contact du cédant pour ${this.introPrice}.`;
    }

    if (this.isBuyer()) {
      return `Débloquez le dossier complet et le contact du cédant pour ${this.introPrice}.`;
    }

    return 'Le dossier complet est réservé aux membres (hors comptes professionnels).';
  });
  readonly cta = computed(() => {
    if (this.hasDossier()) {
      return null;
    }

    if (!this.isAuthenticated()) {
      return { label: 'Créer un compte gratuit', short: 'Créer un compte', link: '/inscription', params: { profil: 'buyer', returnUrl: this.currentUrl() }, fragment: undefined, buy: false };
    }

    return null;
  });
  readonly unlockedForMe = computed(() => !this.isOwner() && this.hasDossier());
  readonly steps = computed(() => [
    this.isReinforced()
      ? { title: 'Demandez l’accès, puis débloquez', text: "Demande gratuite d'abord : le cédant répond sous 72 heures. S'il accepte, acceptez l'engagement de confidentialité et payez 50 € : le dossier complet, ses coordonnées et la messagerie s'ouvrent aussitôt" }
      : { title: 'Débloquez le dossier', text: "Acceptez l'engagement de confidentialité et payez 50 € : le dossier complet, les coordonnées du cédant et la messagerie s'ouvrent aussitôt, sans attendre son accord" },
    { title: 'Demandez les justificatifs', text: "Bilans des trois derniers exercices, relevés de chiffre d'affaires, accès en lecture aux outils (analytics, paiements, comptabilité)" },
    { title: 'Faites-vous accompagner', text: "Un expert-comptable et un avocat vérifient le dossier avant toute lettre d'intention. Foundeel n'intervient pas dans la négociation" },
  ]);

  // Tout membre (hors compte pro) peut débloquer un dossier : un cédant ou un porteur de projet paie aussi les 50 €.
  readonly isBuyer = computed(() => canBuyMaDossier(this.auth.currentUser()));

  // Mise en relation (50 €) : redirection vers le paiement, ou déblocage immédiat en paiement simulé.
  async buyAccess(): Promise<void> {
    const listing = this.listing();

    if (!listing) {
      return;
    }

    this.buyError.set('');
    this.buying.set(true);

    try {
      const result = this.useCredit() && this.creditBalance() > 0
        ? await this.access.unlockWithCredit(listing.id)
        : await this.payment.purchaseForListing('INTRO', listing.id);

      if (!result.success) {
        this.buyError.set(result.message);
        return;
      }

      // Paiement simulé : droits déjà accordés. Stripe : la page est quittée pour le paiement.
      await this.loadListing();
      this.navState.markDossier();
    } finally {
      this.buying.set(false);
    }
  }

  // Demande d'accès au dossier (repreneur avec accès en cours) et engagement de confidentialité.
  readonly myRequest = signal<MyAccessRequest | null>(null);
  readonly requestMessage = signal('');
  readonly ndaAccepted = signal(false);
  readonly ndaOpen = signal(false);
  readonly requestBusy = signal(false);
  readonly requestError = signal('');
  readonly ndaVersion = MA_NDA_VERSION;
  readonly canRequest = computed(() => this.isBuyer() && !this.hasDossier() && !this.isOwner() && !!this.listing());
  // Le cédant a accepté : reste à payer la mise en relation pour ouvrir le dossier et le contact.
  // Engagement de confidentialité déjà accepté : il ne reste qu'à payer pour ouvrir le dossier (pas d'accord du cédant).
  readonly needsUnlock = computed(() => this.canRequest() && this.approvalGranted() && !!this.myRequest() && this.myRequest()?.status !== 'refused' && !this.myRequest()?.unlocked);
  // Pas encore d'engagement accepté (ou ancienne demande refusée) : formulaire engagement + paiement.
  readonly needsCommitment = computed(() => this.canRequest() && this.approvalGranted() && (!this.myRequest() || this.myRequest()?.status === 'refused'));

  // Dossier renforcé : demande gratuite, puis accord du cédant avant l'engagement et le paiement.
  readonly isReinforced = computed(() => this.listing()?.confidentialityMode === 'reinforced');
  readonly myInquiry = signal<MyInquiry | null>(null);
  readonly approvalGranted = computed(() => !this.isReinforced() || this.myInquiry()?.status === 'approved');
  readonly inquiryWaiting = computed(() => this.canRequest() && this.isReinforced() && this.myInquiry()?.status === 'pending');
  readonly inquiryRefused = computed(() => this.canRequest() && this.isReinforced() && this.myInquiry()?.status === 'refused');
  // Pas de demande, ou demande expirée ou devenue caduque : formulaire de demande.
  readonly needsInquiry = computed(() => this.canRequest() && this.isReinforced() && !this.approvalGranted() && !this.inquiryWaiting() && !this.inquiryRefused());
  readonly budgetRanges = BUDGET_RANGES;
  readonly inquiryBudget = signal('');
  readonly inquiryProject = signal('');
  readonly inquiryConsent = signal(false);
  readonly inquiryBusy = signal(false);
  readonly inquiryError = signal('');
  readonly inquiryNotice = signal('');
  readonly inquiryReady = computed(() => !!this.inquiryBudget() && this.inquiryProject().trim().length >= 20 && this.inquiryConsent());
  readonly shareSummary = computed(() => {
    const user = this.auth.currentUser();
    const bio = (user?.bio ?? '').trim();
    return [user?.displayName || 'Votre nom', user?.location || 'ville non renseignée', bio ? (bio.length > 140 ? bio.slice(0, 140) + '…' : bio) : 'présentation non renseignée'].join(' · ');
  });
  scrollToInquiry(): void {
    document.getElementById('demande-prealable')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async sendInquiry(): Promise<void> {
    const listing = this.listing();
    if (!listing || this.inquiryBusy() || !this.inquiryReady()) {
      return;
    }
    this.inquiryBusy.set(true);
    this.inquiryError.set('');
    try {
      const result = await this.access.requestInquiry(listing.id, this.inquiryBudget(), this.inquiryProject().trim());
      if (!result.success) {
        this.inquiryError.set(result.message);
        return;
      }
      this.inquiryNotice.set(result.message);
      this.myInquiry.set(await this.access.getMyInquiry(listing.id));
    } finally {
      this.inquiryBusy.set(false);
    }
  }

  // Crédit de 50 € (cédant sans réponse 7 jours, après vérification) : remplace le paiement d'un autre dossier.
  readonly creditBalance = signal(0);
  readonly useCredit = signal(false);
  readonly dossierCredit = signal<DossierCredit | null>(null);
  readonly creditNote = computed<{ text: string; css: string } | null>(() => {
    const credit = this.dossierCredit();
    if (!credit || !credit.credit_eligible) {
      return null;
    }
    switch (credit.credit_status) {
      case 'review':
        return { text: 'Le cédant n’a pas répondu sous 7 jours : notre équipe vérifie votre dossier pour un crédit de 50 €', css: 'text-amber-800' };
      case 'granted':
        return { text: credit.credit_redeemed ? 'Crédit de 50 € accordé et utilisé' : 'Crédit de 50 € accordé : utilisez-le pour le dossier d’une autre entreprise', css: 'text-emerald-700' };
      case 'denied':
        return { text: `Crédit non accordé${credit.credit_reason ? ' : ' + credit.credit_reason : ''}`, css: 'text-muted-foreground' };
      default:
        break;
    }
    if (credit.answered) {
      return null;
    }
    if (credit.reply_due_at) {
      const due = new Date(credit.reply_due_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
      return { text: `Sans réponse du cédant à votre premier message d’ici le ${due}, un crédit de 50 € pourra vous être accordé après vérification`, css: 'text-muted-foreground' };
    }
    return { text: `Écrivez au cédant dans la messagerie : sans réponse sous ${CREDIT_REPLY_DAYS} jours, un crédit de 50 € pourra vous être accordé après vérification`, css: 'text-muted-foreground' };
  });
  readonly ndaArticles = computed(() => {
    const listing = this.listing();
    return maNdaArticles({
      buyerName: this.auth.currentUser()?.displayName || 'le Repreneur',
      listingLabel: listing ? `${listing.sector}, ${listing.region}` : 'cette annonce',
    }, listing?.ndaOptions);
  });
  readonly requestStatusText = computed(() =>
    this.needsInquiry()
      ? 'Dossier renforcé : envoyez d’abord une demande gratuite au cédant. Vous ne payez qu’après son accord.'
      : this.inquiryWaiting()
      ? `Demande envoyée. Le cédant répond d’ici le ${this.formatDeadline(this.myInquiry()?.deadline_at)}. Aucun montant n’a été débité.`
      : this.inquiryRefused()
      ? 'Le cédant n’a pas donné suite à votre demande. Aucun montant n’a été débité.'
      : this.needsUnlock()
      ? `Engagement de confidentialité accepté. Débloquez le dossier complet et le contact du cédant pour ${this.introPrice}.`
      : `Acceptez l’engagement de confidentialité, puis débloquez le dossier complet et le contact du cédant pour ${this.introPrice}.`
  );
  readonly requestStatusCss = computed(() => (this.needsUnlock() ? 'text-accent' : 'text-foreground/85'));
  private formatDeadline(value: string | undefined): string {
    return value ? new Date(value).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '';
  }

  scrollToRequest(): void {
    document.getElementById('demande-acces')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async sendRequest(): Promise<void> {
    const listing = this.listing();

    if (!listing || this.requestBusy()) {
      return;
    }

    this.requestBusy.set(true);
    this.requestError.set('');

    try {
      const result = await this.access.requestAccess(listing.id, this.requestMessage().trim());

      if (!result.success) {
        this.requestError.set(result.message);
        return;
      }

      // Engagement enregistré : on enchaîne directement sur le paiement (50 €).
      this.myRequest.set({ status: result.status ?? 'pending', created_at: new Date().toISOString(), decided_at: null, unlocked: false });
      await this.buyAccess();
    } finally {
      this.requestBusy.set(false);
    }
  }
  readonly analysis = signal<MaAnalysisResult | null>(null);
  readonly analysing = signal(false);
  readonly analysisError = signal('');
  readonly analysisTexts = computed(() => {
    const result = this.analysis()?.analysis;
    return result
      ? [
          { title: "Évolution du chiffre d'affaires", text: result.revenue_trend },
          { title: 'Rentabilité', text: result.profitability },
          { title: 'Dépendance aux principaux clients', text: result.client_dependency },
        ]
      : [];
  });
  readonly analysisBlocks = computed(() => {
    const result = this.analysis()?.analysis;
    return result
      ? [
          { title: 'Points forts', items: result.strengths },
          { title: 'Points de vigilance', items: result.risks },
          { title: 'Questions à poser au cédant', items: result.questions },
          { title: 'Informations manquantes', items: result.missing_info },
        ]
      : [];
  });
  // Chiffres du programme (backend/app/ma_ai.py, compute_metrics) : seulement ceux qui sont calculables.
  readonly analysisFigures = computed(() => {
    const metrics = this.analysis()?.metrics;
    if (!metrics) {
      return [];
    }
    const percent = (value: number) => `${value > 0 ? '+' : ''}${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
    const figures: Array<{ label: string; value: string | null }> = [
      { label: 'Croissance sur un an', value: metrics.growth_last_pct === null ? null : percent(metrics.growth_last_pct) },
      { label: 'Croissance annuelle moyenne', value: metrics.growth_yearly_pct === null ? null : percent(metrics.growth_yearly_pct) },
      { label: 'Bénéfice net estimé', value: metrics.net_profit === null ? null : formatEuros(metrics.net_profit) },
      { label: 'Prix / bénéfice', value: metrics.profit_multiple === null ? null : formatMultiple(metrics.profit_multiple) },
      { label: "Prix / chiffre d'affaires", value: metrics.revenue_multiple === null ? null : formatMultiple(metrics.revenue_multiple) },
      { label: 'Part du 1er client', value: metrics.top_client_pct === null ? null : `${metrics.top_client_pct.toLocaleString('fr-FR')} %` },
    ];
    return figures.filter((figure): figure is { label: string; value: string } => figure.value !== null);
  });

  async analyse(): Promise<void> {
    const listing = this.listing();

    if (!listing || this.analysing()) {
      return;
    }

    this.analysing.set(true);
    this.analysisError.set('');

    try {
      this.analysis.set(await this.ai.analyseMaListing(listing));
    } catch (error) {
      this.analysisError.set(error instanceof Error ? error.message : "L'analyse est indisponible pour le moment.");
    } finally {
      this.analysing.set(false);
    }
  }

  // Retour de Stripe sur la fiche : le webhook peut arriver quelques secondes après le paiement.
  readonly paymentNotice = signal('');

  ngOnInit(): void {
    void this.loadListing().then(() => this.handlePaymentReturn());
  }

  private async handlePaymentReturn(): Promise<void> {
    const outcome = this.route.snapshot.queryParamMap.get('paiement');

    if (outcome === 'annule') {
      this.paymentNotice.set('Paiement annulé : aucun montant n’a été prélevé.');
      return;
    }

    if (outcome !== 'merci' || this.hasDossier()) {
      return;
    }

    this.paymentNotice.set('Paiement reçu : ouverture du dossier en cours…');
    for (const delay of [2000, 3000, 5000, 8000]) {
      await new Promise(resolve => setTimeout(resolve, delay));
      await this.loadListing();
      if (this.hasDossier()) {
        this.paymentNotice.set('');
        return;
      }
    }
    this.paymentNotice.set('Paiement reçu. Le dossier s’ouvre dès que la confirmation de Stripe arrive : rechargez la page dans une minute.');
  }

  private readonly seo = inject(PageSeoService);

  private async loadListing(): Promise<void> {
    await this.auth.ensureSessionReady();
    const id = this.listingId();
    const dossier = this.auth.isAuthenticated() ? await this.maService.getListingDetail(id) : undefined;
    let listing = dossier ?? (await this.maService.getPublicListing(id));

    // Le dossier ne renvoie pas les points contrôlés : on les reprend des colonnes publiques.
    if (dossier?.verified && !dossier.verifiedChecks?.length) {
      const card = await this.maService.getPublicListing(id);
      listing = { ...dossier, verifiedAt: dossier.verifiedAt ?? card?.verifiedAt ?? null, verifiedChecks: card?.verifiedChecks ?? [] };
    }

    this.hasDossier.set(!!dossier);
    this.loadedListing.set(listing);
    this.loaded.set(true);
    this.seo.setListing(id, listing);
    if (listing) {
      void this.loadNote(listing.id);
    }

    if (listing && !dossier && this.isBuyer()) {
      const [request, inquiry, credits] = await Promise.all([
        this.access.getMyRequest(id),
        listing.confidentialityMode === 'reinforced' ? this.access.getMyInquiry(id) : Promise.resolve(null),
        this.access.getCreditBalance(),
      ]);
      this.myRequest.set(request);
      this.myInquiry.set(inquiry);
      this.creditBalance.set(credits);
    }
    if (dossier && listing && dossier.ownerId !== this.auth.currentUser()?.uid) {
      const credits = await this.access.listDossierCredits();
      this.dossierCredit.set(credits.find(credit => credit.listing_id === id) ?? null);
    }

    // Vue de la page pour tous ; consultation du dossier seulement quand il a réellement été ouvert.
    if (listing) {
      void this.stats.recordListingView(id, 'page');
      if (dossier) {
        void this.stats.recordListingView(id, 'dossier');
      }
    }
  }
}
