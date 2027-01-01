import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DEMO_DOSSIER_PATH } from '../../../core/data/examples.data';
import { OFFER_PRICES } from '../../../core/config/offers';

// « Comment se passe une reprise » : les quatre étapes telles qu'elles existent sur la plateforme.
@Component({
  selector: 'app-reprise-steps',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  host: { class: 'block' },
  template: `
    <section class="bg-white px-4 py-14 sm:px-6 lg:px-8 lg:py-16" aria-labelledby="reprise-steps-title">
      <div class="mx-auto max-w-[78rem]">
        <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <h2 id="reprise-steps-title" class="text-3xl text-primary sm:text-4xl">Comment se passe une reprise</h2>
          <a [routerLink]="demoPath" class="text-sm font-semibold text-accent hover:underline">Voir un dossier de démonstration</a>
        </div>
        <ol class="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          @for (step of steps; track step.title; let index = $index) {
            <li class="border-t-2 border-accent pt-4">
              <p class="tabular text-sm font-bold text-accent">{{ index + 1 }}</p>
              <h3 class="mt-1 text-lg font-bold text-primary">{{ step.title }}</h3>
              <p class="mt-2 leading-relaxed text-muted-foreground">{{ step.text }}</p>
            </li>
          }
        </ol>
      </div>
    </section>
  `,
})
export class RepriseStepsComponent {
  protected readonly demoPath = DEMO_DOSSIER_PATH;
  protected readonly steps = [
    { title: 'Une annonce anonyme', text: 'Secteur, région, chiffres et prix demandé se consultent gratuitement, sans le nom de l’entreprise' },
    { title: 'Un engagement de confidentialité', text: 'Vous l’acceptez en ligne avant d’ouvrir un dossier. Certains cédants valident d’abord votre demande' },
    { title: 'Le dossier complet', text: `Pour ${OFFER_PRICES.INTRO.label}, vous lisez la présentation détaillée, le motif de la vente et l’analyse du dossier` },
    { title: 'L’échange avec le cédant', text: 'Vous lui écrivez directement. Foundeel n’intervient pas dans la négociation' },
  ];
}
