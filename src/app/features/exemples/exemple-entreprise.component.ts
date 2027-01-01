import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { OFFER_PRICES } from '../../core/config/offers';
import { CREDIT_REPLY_DAYS } from '../../core/ma/confidentiality';
import { DEMO_ANALYSIS, DEMO_DOSSIER_ID, DEMO_DOSSIER_PATH, EXAMPLE_LISTINGS } from '../../core/data/examples.data';
import { ACTIVITY_KINDS, metricFacts } from '../../core/ma/activity-kinds';
import { formatEuros, formatMultiple, listingMetrics } from '../../core/ma/listing-metrics';
import { INCLUDED_ASSETS, IncludedAsset, labelOf, lastGrowth, revenueSeries } from '../../core/ma/listing-options';
import { AuthService } from '../../core/services/auth.service';
import { FooterComponent } from '../../shared/components/footer/footer.component';
import { ListingCoverComponent } from '../../shared/components/listing-cover/listing-cover.component';

// Fiche d'une annonce fictive (core/data/examples.data.ts) : ni paiement, ni message, ni favori. Une seule montre le dossier
// complet, lisible gratuitement ; les autres y renvoient.
@Component({
  selector: 'app-exemple-entreprise',
  standalone: true,
  imports: [RouterLink, FooterComponent, ListingCoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary pb-16 pt-20">
      <div class="mx-auto max-w-[78rem] px-4 py-8 sm:px-6 lg:px-8">
        <a routerLink="/ma" class="text-base font-medium text-accent hover:underline">Retour aux entreprises</a>

        @if (listing(); as item) {
          <p class="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900" role="note">
            <strong>Exemple.</strong>
            {{ isDemo() ? 'Cette entreprise est fictive. Voici, gratuitement, tout ce que contient un dossier débloqué pour ' + introPrice + '.' : 'Cette entreprise est fictive : elle n’est pas à vendre, et personne ne peut être contacté.' }}
          </p>

          <header class="mt-5 overflow-hidden rounded-[1.125rem] bg-white ring-1 ring-border">
            <app-listing-cover class="aspect-[2/1] w-full sm:aspect-[3/1] lg:aspect-[4/1]" [listingId]="item.id" [sector]="item.sector" [eager]="true" />
            <div class="p-5 sm:p-8">
              <p class="flex flex-wrap items-center gap-3"><span class="rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">Exemple</span><span class="eyebrow">{{ item.sector }}</span></p>
              <h1 class="mt-2 text-[length:calc(1.9rem*var(--text-scale,1)*var(--title-scale,1))] leading-tight text-primary sm:text-[length:calc(2.6rem*var(--text-scale,1)*var(--title-scale,1))]">{{ item.title }}</h1>
              <p class="mt-2 text-base text-muted-foreground">{{ item.region }} · {{ item.age }} d'activité · {{ item.type }}</p>
            </div>
          </header>

          <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr),24rem]">
            <div class="min-w-0 space-y-6">
              <section [class]="card" aria-labelledby="ex-summary">
                <h2 id="ex-summary" class="text-2xl text-primary">L'activité</h2>
                <p class="mt-3 text-lg leading-relaxed text-foreground/80">{{ item.summary }}</p>
              </section>

              <section [class]="card" aria-labelledby="ex-figures">
                <h2 id="ex-figures" class="text-2xl text-primary">Les chiffres essentiels</h2>
                <dl class="tabular mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
                  @for (figure of figures(); track figure.label) {
                    <div>
                      <dt class="text-sm text-muted-foreground">{{ figure.label }}</dt>
                      <dd class="mt-0.5 text-xl font-bold text-primary">{{ figure.value }}</dd>
                    </div>
                  }
                </dl>
                <p class="mt-5 text-sm text-muted-foreground">Chiffres inventés pour cet exemple</p>
              </section>

              <section [class]="card" aria-labelledby="ex-revenue">
                <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <h2 id="ex-revenue" class="text-2xl text-primary">Évolution du chiffre d'affaires</h2>
                  @if (growth() !== null) {
                    <p class="tabular font-bold text-emerald-700">+{{ growth() }} % sur un an</p>
                  }
                </div>
                <div class="mt-5 flex h-48 items-end justify-around gap-2 border-b border-border px-2" role="img" [attr.aria-label]="seriesLabel()">
                  @for (point of series(); track point.year) {
                    <div class="flex h-full flex-1 flex-col items-center justify-end" aria-hidden="true">
                      <span class="tabular mb-1.5 text-sm font-semibold text-primary">{{ euros(point.revenue) }}</span>
                      <div class="w-7 rounded-t-[4px] bg-accent" [style.height.%]="barHeight(point.revenue)"></div>
                    </div>
                  }
                </div>
                <div class="mt-2 flex justify-around gap-2 px-2 text-sm text-muted-foreground" aria-hidden="true">
                  @for (point of series(); track point.year) { <span class="tabular flex-1 text-center">{{ point.year }}</span> }
                </div>
              </section>

              <section [class]="card" aria-labelledby="ex-activity">
                <h2 id="ex-activity" class="text-2xl text-primary">L'activité en bref</h2>
                <p class="mt-1 text-sm text-muted-foreground">{{ kindLabel() }}</p>
                <dl class="tabular mt-5 grid gap-4 sm:grid-cols-2">
                  @for (fact of facts(); track fact.label) {
                    <div class="rounded-xl bg-secondary px-4 py-3">
                      <dt class="text-sm text-muted-foreground">{{ fact.label }}</dt>
                      <dd class="mt-0.5 font-bold text-primary">{{ fact.value }}</dd>
                    </div>
                  }
                </dl>
                <h3 class="mt-7 text-lg font-bold text-primary">Inclus dans la vente</h3>
                <ul class="mt-3 grid gap-2.5 sm:grid-cols-2">
                  @for (label of included(); track label) {
                    <li class="flex gap-3 text-foreground/85">
                      <svg class="mt-1 flex-shrink-0 text-emerald-700" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                      {{ label }}
                    </li>
                  }
                </ul>
              </section>

              @if (isDemo()) {
                <p class="flex items-center gap-2.5 rounded-[14px] border border-dashed border-input px-4 py-3 text-sm text-muted-foreground">
                  <svg class="flex-shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                  Dossier complet : sur une vraie annonce, la suite s'ouvre après l'engagement de confidentialité et le paiement de {{ introPrice }}
                </p>
                @for (block of dossier(); track block.title) {
                  <section [class]="card">
                    <h2 class="text-2xl text-primary">{{ block.title }}</h2>
                    <p class="mt-3 whitespace-pre-line text-lg leading-relaxed text-foreground/85">{{ block.text }}</p>
                  </section>
                }
                <section [class]="card" aria-labelledby="ex-highlights">
                  <h2 id="ex-highlights" class="text-2xl text-primary">Points clés</h2>
                  <ul class="mt-4 list-disc space-y-2 pl-5 text-lg text-foreground/85">
                    @for (highlight of item.highlights; track highlight) { <li>{{ highlight }}</li> }
                  </ul>
                </section>
                <section [class]="card" aria-labelledby="ex-analysis">
                  <h2 id="ex-analysis" class="text-2xl text-primary">Analyse assistée par IA</h2>
                  <p class="mt-2 text-muted-foreground">Un exemple de ce que vous lisez après le déblocage. L'analyse est incluse dans les {{ introPrice }}</p>
                  <p class="mt-5 text-lg leading-relaxed text-foreground/85">{{ analysis.summary }}</p>
                  <div class="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-2">
                    @for (block of analysisTexts; track block.title) {
                      <div>
                        <h3 class="font-semibold text-primary">{{ block.title }}</h3>
                        <p class="mt-2 leading-relaxed text-foreground/85">{{ block.text }}</p>
                      </div>
                    }
                    @for (block of analysisLists; track block.title) {
                      <div>
                        <h3 class="font-semibold text-primary">{{ block.title }}</h3>
                        <ul class="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed text-foreground/85">
                          @for (point of block.items; track point) { <li>{{ point }}</li> }
                        </ul>
                      </div>
                    }
                  </div>
                  <p class="mt-6 text-sm leading-relaxed text-muted-foreground">Une analyse est indicative : elle ne constitue ni une valorisation, ni un conseil juridique, comptable ou financier</p>
                </section>
              }
            </div>

            <aside aria-label="Pour aller plus loin">
              <div class="rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8 lg:sticky lg:top-24">
                <p class="text-sm text-muted-foreground">Prix demandé (fictif)</p>
                <p class="tabular mt-1 text-[length:calc(1.75rem*var(--text-scale,1)*var(--title-scale,1))] font-bold leading-tight text-accent"><span class="whitespace-nowrap">{{ item.priceMin }}</span> à <span class="whitespace-nowrap">{{ item.priceMax }}</span></p>
                @if (isDemo()) {
                  <div class="mt-5 border-t border-border pt-5">
                    <h2 class="text-lg font-bold text-primary">Contact du cédant</h2>
                    <p class="mt-2 text-muted-foreground">Sur une vraie annonce, ses coordonnées s'affichent ici et vous lui écrivez depuis la messagerie. Il répond sous {{ replyDays }} jours</p>
                  </div>
                } @else {
                  <div class="mt-5 border-t border-border pt-5">
                    <h2 class="text-lg font-bold text-primary">Que contient un dossier complet ?</h2>
                    <p class="mt-2 text-muted-foreground">Nous en avons ouvert un, en entier et gratuitement</p>
                    <a [routerLink]="demoPath" class="mt-4 block rounded-[10px] bg-accent px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">Consulter le dossier démo</a>
                  </div>
                }
                <a routerLink="/ma" class="mt-4 block rounded-[10px] border border-input bg-white px-4 py-2 text-center text-sm font-semibold text-primary transition-colors hover:bg-secondary">Voir les entreprises</a>
                @if (canDeposit()) {
                  <a routerLink="/ma/deposer" class="mt-4 block text-center font-medium text-accent underline-offset-4 hover:underline">Déposer une annonce gratuitement</a>
                }
              </div>
            </aside>
          </div>
        } @else {
          <p class="mt-8 rounded-[1.125rem] bg-white p-10 text-center text-muted-foreground ring-1 ring-border">Cet exemple n'existe plus</p>
        }
      </div>
    </div>
    @if (!isMember()) { <app-footer /> }
  `,
})
export class ExempleEntrepriseComponent {
  private readonly auth = inject(AuthService);
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('id') ?? '')), { initialValue: '' });

  protected readonly card = 'rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8';
  protected readonly demoPath = DEMO_DOSSIER_PATH;
  protected readonly introPrice = OFFER_PRICES.INTRO.label.replace(/ /g, '\u00a0');
  protected readonly replyDays = CREDIT_REPLY_DAYS;
  protected readonly euros = formatEuros;
  protected readonly isMember = this.auth.isAuthenticated;
  protected readonly canDeposit = computed(() => this.auth.currentUser()?.profileType !== 'pro');

  protected readonly listing = computed(() => EXAMPLE_LISTINGS.find(item => item.id === this.id()));
  protected readonly isDemo = computed(() => this.listing()?.id === DEMO_DOSSIER_ID);
  protected readonly figures = computed(() => {
    const item = this.listing();
    if (!item) {
      return [];
    }
    const metrics = listingMetrics(item);
    return [
      { label: `CA ${item.revenueYear}`, value: formatEuros(metrics.revenue) },
      { label: 'Bénéfice net', value: formatEuros(metrics.netProfit) },
      { label: 'Marge nette', value: item.margin },
      { label: 'Multiple du bénéfice', value: formatMultiple(metrics.multiple) },
      { label: 'Ancienneté', value: item.age },
      { label: 'Type de cession', value: item.type },
    ];
  });
  protected readonly series = computed(() => {
    const item = this.listing();
    return item ? revenueSeries(item.revenueHistory, item.revenueYear, listingMetrics(item).revenue) : [];
  });
  protected readonly growth = computed(() => lastGrowth(this.series()));
  protected readonly seriesLabel = computed(() => this.series().map(point => `${point.year} : ${formatEuros(point.revenue)}`).join(', '));
  protected readonly kindLabel = computed(() => ACTIVITY_KINDS.find(kind => kind.value === this.listing()?.activityKind)?.label ?? '');
  protected readonly facts = computed(() => {
    const item = this.listing();
    if (!item) {
      return [];
    }
    const facts = metricFacts(item.activityKind ?? 'autre', item.sectorMetrics ?? {}).map(fact => ({ label: fact.label, value: fact.value }));
    facts.push({ label: 'Équipe (hors dirigeant)', value: `${item.teamSize} ${(item.teamSize ?? 0) > 1 ? 'personnes' : 'personne'}` });
    facts.push({ label: 'Temps du dirigeant', value: `${item.ownerHoursPerWeek} h par semaine` });
    if (item.monthlyVisitors) {
      facts.push({ label: 'Visiteurs par mois', value: item.monthlyVisitors.toLocaleString('fr-FR') });
    }
    return facts;
  });
  protected readonly included = computed(() => (this.listing()?.includedAssets ?? []).map(value => labelOf(INCLUDED_ASSETS, value as IncludedAsset)));
  protected readonly dossier = computed(() => {
    const item = this.listing();
    return [
      { title: "Présentation de l'activité", text: item?.description ?? '' },
      { title: "Pourquoi c'est à vendre", text: item?.reason ?? '' },
      { title: 'Pistes de croissance', text: item?.growthNotes ?? '' },
    ].filter(block => block.text);
  });
  protected readonly analysis = DEMO_ANALYSIS;
  protected readonly analysisTexts = [
    { title: "Évolution du chiffre d'affaires", text: DEMO_ANALYSIS.revenue_trend },
    { title: 'Rentabilité', text: DEMO_ANALYSIS.profitability },
    { title: 'Dépendance aux principaux clients', text: DEMO_ANALYSIS.client_dependency },
  ];
  protected readonly analysisLists = [
    { title: 'Points forts', items: DEMO_ANALYSIS.strengths },
    { title: 'Points de vigilance', items: DEMO_ANALYSIS.risks },
    { title: 'Questions à poser au cédant', items: DEMO_ANALYSIS.questions },
    { title: 'Informations manquantes', items: DEMO_ANALYSIS.missing_info },
  ];

  constructor() {
    // Une fiche fictive n'a rien à faire dans les moteurs de recherche.
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }

  protected barHeight(revenue: number): number {
    return (revenue / Math.max(...this.series().map(point => point.revenue), 1)) * 85;
  }
}
