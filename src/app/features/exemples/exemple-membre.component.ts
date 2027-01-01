import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { PROJECT_STAGES } from '../../core/config/project-details';
import { EXAMPLE_ENTRIES, ExampleAssociate, ExampleProject } from '../../core/data/examples.data';
import { usesTeamMarketplace } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { FooterComponent } from '../../shared/components/footer/footer.component';
import { SectorIconComponent } from '../../shared/components/sector-icon/sector-icon.component';

// Fiche d'un projet fictif ou d'un profil type d'associé (core/data/examples.data.ts) : ni message, ni favori, et
// jamais de nom ni de photo pour un profil, qui ne correspond à personne.
@Component({
  selector: 'app-exemple-membre',
  standalone: true,
  imports: [RouterLink, FooterComponent, SectorIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary pb-16 pt-20">
      <div class="mx-auto max-w-[78rem] px-4 py-8 sm:px-6 lg:px-8">
        <a [routerLink]="listPath()" [queryParams]="project() ? { onglet: 'projets' } : null" class="text-base font-medium text-accent hover:underline">{{ project() ? 'Retour aux projets' : 'Retour aux associés' }}</a>

        @if (entry(); as item) {
          <p class="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900" role="note">
            <strong>Exemple.</strong>
            {{ project() ? 'Ce projet est fictif : personne ne peut être contacté.' : 'Ce profil type ne correspond à personne : il ne peut pas être contacté.' }}
          </p>

          <header [class]="card + ' mt-5 flex items-start gap-4 sm:items-center sm:gap-6'">
            @if (project() && item.photo_url) {
              <img [src]="item.photo_url" alt="" class="h-16 w-16 flex-shrink-0 rounded-2xl object-cover ring-1 ring-border sm:h-20 sm:w-20" />
            } @else if (project()) {
              <app-sector-icon [sector]="item.sector" />
            } @else {
              <span class="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-accent/10 text-accent" aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
              </span>
            }
            <div class="min-w-0">
              <span class="rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900">Exemple</span>
              <h1 class="mt-2 text-[length:calc(1.9rem*var(--text-scale,1)*var(--title-scale,1))] leading-tight text-primary sm:text-[length:calc(2.6rem*var(--text-scale,1)*var(--title-scale,1))]">{{ item.title }}</h1>
              @if (item.tagline) { <p class="mt-2 text-lg text-foreground/80">{{ item.tagline }}</p> }
              <p class="mt-1 text-muted-foreground">{{ meta() }}</p>
            </div>
          </header>

          <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr),24rem]">
            <div class="min-w-0 space-y-6">
              <section [class]="card">
                <h2 class="text-2xl text-primary">{{ project() ? 'Le projet' : 'Ce que ce profil peut apporter' }}</h2>
                <p class="mt-3 text-lg leading-relaxed text-foreground/85">{{ item.about }}</p>
                @if (associate() && item.skills.length > 0) {
                  <ul class="mt-5 flex flex-wrap gap-2" aria-label="Compétences">
                    @for (skill of item.skills; track skill) { <li class="rounded-full bg-accent/10 px-3 py-1 text-sm font-semibold text-accent">{{ skill }}</li> }
                  </ul>
                }
              </section>
              @if (project(); as projectEntry) {
                <section [class]="card">
                  <h2 class="text-2xl text-primary">Où nous en sommes</h2>
                  <p class="mt-3 text-lg leading-relaxed text-foreground/85">{{ projectEntry.progress }}</p>
                </section>
                <section [class]="card">
                  <h2 class="text-2xl text-primary">{{ projectEntry.roles.length > 1 ? 'Les associés recherchés' : 'Associé recherché' }}</h2>
                  <ul class="mt-4 divide-y divide-border">
                    @for (role of projectEntry.roles; track role.role) {
                      <li class="py-4 first:pt-0 last:pb-0">
                        <h3 class="text-lg font-bold text-primary">{{ role.role }}</h3>
                        <p class="mt-1 text-foreground/85">{{ role.mission }}</p>
                        @if (role.skills.length > 0) { <p class="mt-1 text-sm text-muted-foreground">{{ role.skills.join(' · ') }}</p> }
                      </li>
                    }
                  </ul>
                </section>
              }
              @if (associate(); as associateEntry) {
                <section [class]="card">
                  <h2 class="text-2xl text-primary">Le projet recherché</h2>
                  <p class="mt-3 text-lg leading-relaxed text-foreground/85">{{ associateEntry.wanted }}</p>
                </section>
              }
            </div>

            <aside aria-label="En pratique">
              <div [class]="card + ' lg:sticky lg:top-24'">
                <h2 class="text-xl text-primary">En pratique</h2>
                <dl class="mt-4 space-y-3">
                  @if (item.availability) {
                    <div><dt class="text-sm text-muted-foreground">Disponibilité</dt><dd class="font-semibold text-primary">{{ item.availability }}</dd></div>
                  }
                  @for (fact of item.aside; track fact.label) {
                    <div><dt class="text-sm text-muted-foreground">{{ fact.label }}</dt><dd class="font-semibold text-primary">{{ fact.value }}</dd></div>
                  }
                </dl>
                @if (!isPro()) {
                  <div class="mt-5 border-t border-border pt-5">
                    <p class="text-muted-foreground">{{ project() ? 'Votre projet peut être présenté de la même façon, gratuitement' : 'Votre profil peut être présenté de la même façon, gratuitement' }}</p>
                    <a [routerLink]="action().path" [queryParams]="action().params" class="mt-4 block rounded-[10px] bg-accent px-4 py-2 text-center text-sm font-semibold text-white transition-colors hover:bg-[#173bc3]">{{ project() ? 'Présenter mon projet' : 'Proposer mon profil' }}</a>
                  </div>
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
export class ExempleMembreComponent {
  private readonly auth = inject(AuthService);
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('id') ?? '')), { initialValue: '' });

  protected readonly card = 'rounded-[1.125rem] bg-white p-6 ring-1 ring-border sm:p-8';
  protected readonly isMember = this.auth.isAuthenticated;
  protected readonly isPro = computed(() => this.auth.currentUser()?.profileType === 'pro');
  protected readonly listPath = computed(() => (usesTeamMarketplace(this.auth.currentUser()) ? '/recherche' : '/associes'));

  protected readonly entry = computed(() => EXAMPLE_ENTRIES.find(item => item.profile_id === this.id()));
  protected readonly project = computed<ExampleProject | null>(() => {
    const item = this.entry();
    return item?.kind === 'project' ? item : null;
  });
  protected readonly associate = computed<ExampleAssociate | null>(() => {
    const item = this.entry();
    return item?.kind === 'talent' ? item : null;
  });
  protected readonly meta = computed(() => {
    const item = this.project();
    return item ? [item.sector, PROJECT_STAGES.find(stage => stage.value === item.stage)?.label].filter(Boolean).join(' · ') : 'Profil type';
  });
  protected readonly action = computed<{ path: string; params: Record<string, string> | null }>(() => {
    const project = !!this.project();
    return this.isMember()
      ? { path: project ? '/mon-projet' : '/profil/associe', params: null }
      : { path: '/inscription', params: { profil: project ? 'entrepreneur' : 'talent' } };
  });

  constructor() {
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }
}
