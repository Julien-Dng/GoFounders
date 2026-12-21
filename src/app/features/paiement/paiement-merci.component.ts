import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { User, isActiveUntil } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { NavStateService } from '../../core/services/nav-state.service';

interface ThanksLink {
  label: string;
  path: string[];
}

interface ThanksContent {
  title: string;
  text: string;
  primary: ThanksLink;
  secondary?: ThanksLink;
}

// Retour de Stripe Checkout. Les droits sont accordés par le webhook Stripe, qui peut arriver
// quelques secondes après : le profil est relu plusieurs fois avant d'afficher la suite.
// ?produit= et ?annonce= (posés par backend/app/payments.py) disent seulement quoi afficher : aucun droit n'en dépend.
@Component({
  selector: 'app-paiement-merci',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-secondary px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
      <div class="mx-auto max-w-[40rem] rounded-[1.125rem] bg-white p-6 text-center ring-1 ring-border sm:p-10">
        @if (checking()) {
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF0FF]" aria-hidden="true">
            <span class="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent"></span>
          </div>
          <h1 class="mt-5 text-2xl font-semibold text-primary sm:text-3xl" role="status">Paiement reçu, activation en cours…</h1>
          <p class="mt-3 text-base text-muted-foreground">Nous attendons la confirmation de Stripe. Cela prend en général quelques secondes</p>
        } @else {
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h1 class="mt-5 text-2xl font-semibold text-primary sm:text-3xl">{{ content().title }}</h1>
          <p class="mx-auto mt-3 max-w-[46ch] text-base leading-relaxed text-muted-foreground">{{ content().text }}</p>
          <div class="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <a [routerLink]="content().primary.path" class="rounded-[10px] bg-accent px-4 py-2 font-semibold text-white transition-colors hover:bg-[#173bc3] text-sm">{{ content().primary.label }}</a>
            @if (content().secondary; as secondary) {
              <a [routerLink]="secondary.path" class="rounded-[10px] border border-input bg-white px-4 py-2 font-semibold text-primary transition-colors hover:bg-secondary text-sm">{{ secondary.label }}</a>
            }
          </div>
          <p class="mt-6 text-sm text-muted-foreground">
            Reçu envoyé par e-mail par Stripe, paiements dans <a routerLink="/abonnement" class="font-semibold text-accent hover:underline">Offre et facturation</a>.
            Rien n'a changé ? Rechargez la page dans une minute ou <a routerLink="/contact" class="font-semibold text-accent hover:underline">écrivez-nous</a>
          </p>
        }
      </div>
    </div>
  `,
})
export class PaiementMerciComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly navState = inject(NavStateService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap.pipe(
    map(params => ({ product: params.get('produit') ?? '', listing: params.get('annonce') ?? '' })),
  ), { initialValue: { product: '', listing: '' } });

  readonly checking = signal(true);

  readonly content = computed<ThanksContent>(() => {
    const { product, listing } = this.query();
    const myListings: ThanksLink = { label: 'Mes annonces', path: ['/ma/mes-annonces'] };
    const listingLink: ThanksLink | undefined = listing ? { label: "Voir l'annonce", path: ['/ma/annonce', listing] } : undefined;
    const billing: ThanksLink = { label: 'Offre et facturation', path: ['/abonnement'] };
    switch (product) {
      case 'PRO':
        return {
          title: 'Votre offre PRO est active',
          text: 'Contacts illimités, recherche avancée, raisons de chaque score et projet mis en avant dans les résultats',
          primary: { label: 'Trouver des associés', path: ['/recherche'] },
          secondary: billing,
        };
      case 'PREMIUM':
        return {
          title: 'Votre accompagnement PREMIUM est actif',
          text: 'Notre équipe revient vers vous pour organiser la suite',
          primary: { label: 'Aller au tableau de bord', path: ['/dashboard'] },
          secondary: billing,
        };
      case 'PRO_DIRECTORY':
      case 'PRO_ACCOUNT':
        return {
          title: product === 'PRO_ACCOUNT' ? 'Votre compte pro est actif' : "Votre fiche est dans l'annuaire",
          text: 'Complétez votre fiche (accroche, domaines, types de projets) pour être trouvé par les cédants, les repreneurs et les porteurs de projet',
          primary: { label: 'Compléter ma fiche', path: ['/profil/modifier'] },
          secondary: { label: "Voir l'annuaire", path: ['/pros'] },
        };
      case 'FEATURE_7D':
      case 'FEATURE_30D':
        return {
          title: 'Votre annonce est mise en avant',
          text: `Elle apparaît dans «\u00a0À la une\u00a0» avec le badge «\u00a0En vedette\u00a0» pendant ${product === 'FEATURE_7D' ? '7' : '30'}\u00a0jours`,
          primary: myListings,
          secondary: listingLink,
        };
      case 'VERIFICATION':
        return {
          title: 'Demande de vérification enregistrée',
          text: "L'équipe contrôle vos justificatifs sous 3 jours ouvrés. Vous serez prévenu du résultat",
          primary: myListings,
          secondary: listingLink,
        };
      default:
        return {
          title: 'Merci, votre paiement est confirmé',
          text: 'Votre achat est enregistré',
          primary: { label: 'Aller au tableau de bord', path: ['/dashboard'] },
          secondary: billing,
        };
    }
  });

  ngOnInit(): void {
    void this.refreshProfile();
  }

  private async refreshProfile(): Promise<void> {
    for (const delay of [0, 2000, 4000, 8000]) {
      await new Promise(resolve => setTimeout(resolve, delay));
      await this.auth.reloadCurrentProfile();
      if (this.isApplied(this.auth.currentUser())) {
        break;
      }
    }
    // Dossier débloqué : « Mes entreprises » apparaît dans le menu.
    await this.navState.refresh();

    this.checking.set(false);
  }

  // Offres visibles sur le profil : inutile d'attendre davantage une fois le webhook passé.
  private isApplied(user: User | null): boolean {
    switch (this.query().product) {
      case 'PRO':
      case 'PREMIUM':
        return user?.plan === this.query().product;
      case 'PRO_DIRECTORY':
        return isActiveUntil(user?.proDirectoryUntil);
      case 'PRO_ACCOUNT':
        return isActiveUntil(user?.proAccountUntil);
      default:
        return false;
    }
  }
}
