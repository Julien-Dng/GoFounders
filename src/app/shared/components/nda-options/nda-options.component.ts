import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { NDA_DURATION_CHOICES, NdaDurationYears, NdaOptions } from '../../../core/legal/nda';

// Options de l'engagement de confidentialité, choisies par celui qui protège ses informations (porteur de projet
// quand il exige le NDA, cédant au dépôt de son annonce). Liste fermée : voir core/legal/nda.ts.
@Component({
  selector: 'app-nda-options',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="rounded-xl border border-border bg-white px-4 py-4">
      <legend class="px-1 text-sm font-semibold text-primary">Options de l'engagement de confidentialité</legend>
      <p class="text-sm text-muted-foreground">
        Le texte type s'adapte à vos choix. {{ otherParty }} le lit en entier avant de l'accepter
      </p>

      <p id="nda-duration-label" class="mt-4 text-sm font-semibold">Durée de la confidentialité après vos derniers échanges</p>
      <div class="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-labelledby="nda-duration-label">
        @for (years of durations; track years) {
          <button type="button" role="radio" [attr.aria-checked]="options.durationYears === years" (click)="set({ durationYears: years })"
            class="rounded-lg border px-4 py-2 text-sm font-semibold transition-colors"
            [class]="options.durationYears === years ? 'border-accent bg-accent/10 text-accent' : 'border-border text-foreground hover:border-accent'">
            {{ years }} ans
          </button>
        }
      </div>

      <label class="mt-4 flex cursor-pointer items-start gap-3">
        <input type="checkbox" [checked]="options.nonSolicitation" (change)="set({ nonSolicitation: $any($event.target).checked })" class="mt-0.5 h-4 w-4 flex-shrink-0 accent-accent">
        <span class="text-sm">
          <span class="font-semibold">Non-sollicitation</span>
          <span class="mt-0.5 block text-muted-foreground">{{ nonSolicitationHelp }}</span>
        </span>
      </label>

      <label class="mt-3 flex cursor-pointer items-start gap-3">
        <input type="checkbox" [checked]="options.mutual" (change)="set({ mutual: $any($event.target).checked })" class="mt-0.5 h-4 w-4 flex-shrink-0 accent-accent">
        <span class="text-sm">
          <span class="font-semibold">Engagement réciproque</span>
          <span class="mt-0.5 block text-muted-foreground">{{ mutualHelp }}</span>
        </span>
      </label>
    </fieldset>
  `,
})
export class NdaOptionsComponent {
  @Input({ required: true }) options!: NdaOptions;
  @Input() context: 'projet' | 'annonce' = 'projet';
  @Output() readonly optionsChange = new EventEmitter<NdaOptions>();

  readonly durations = NDA_DURATION_CHOICES;

  get otherParty(): string {
    return this.context === 'annonce' ? 'Le repreneur' : "L'associé";
  }

  get nonSolicitationHelp(): string {
    return this.context === 'annonce'
      ? "Pendant cette durée, le repreneur ne peut pas débaucher vos salariés ni démarcher vos clients et fournisseurs, sauf si la cession se fait avec lui"
      : "Pendant cette durée, l'associé ne peut pas démarcher les clients, partenaires et collaborateurs de votre projet";
  }

  get mutualHelp(): string {
    return this.context === 'annonce'
      ? 'Vous vous engagez aussi à garder confidentiel ce que le repreneur vous confie (identité, financement, projet)'
      : "Vous vous engagez aussi à garder confidentiel ce que l'associé vous confie (parcours, projets, situation)";
  }

  set(change: Partial<NdaOptions> & { durationYears?: NdaDurationYears }): void {
    this.optionsChange.emit({ ...this.options, ...change });
  }
}
