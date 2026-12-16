import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { A_DISTANCE, DEPARTMENTS_BY_REGION, FRANCE_ENTIERE, LOCATIONS, REGION_CHOICES } from '../../../core/config/places';
import { BUDGET_RANGES, SECTORS } from '../../../core/config/sectors';

/** Listes fermées (2026-12-17b-listes-fermees.sql) : secteur, localisation (département), région, tranche. */
export type ClosedListKind = 'sector' | 'location' | 'region' | 'budget';

/**
 * Liste déroulante sur une liste fermée. Une ancienne saisie libre, absente de la liste, reste affichée
 * (« Ancienne saisie : … ») : enregistrer sans y toucher la conserve, Supabase ne la refuse que si elle change.
 */
@Component({
  selector: 'app-closed-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ClosedSelectComponent), multi: true }],
  template: `
    <select
      [id]="inputId()"
      [class]="selectClass()"
      [disabled]="disabled()"
      [attr.aria-required]="required() ? 'true' : null"
      [attr.aria-describedby]="describedBy() || null"
      (change)="choose($any($event.target).value)"
      (blur)="onTouched()"
    >
      <option value="" [selected]="!value()">{{ placeholder() || defaultPlaceholder() }}</option>
      @if (legacy()) {
        <option [value]="value()" selected>Ancienne saisie : {{ value() }}</option>
      }
      @switch (kind()) {
        @case ('location') {
          <option [value]="franceEntiere" [selected]="value() === franceEntiere">{{ franceEntiere }}</option>
          <option [value]="aDistance" [selected]="value() === aDistance">{{ aDistance }}</option>
          @for (group of departmentsByRegion; track group.region) {
            <optgroup [label]="group.region">
              @for (department of group.departments; track department.code) {
                <option [value]="department.label" [selected]="value() === department.label">{{ department.label }}</option>
              }
            </optgroup>
          }
        }
        @default {
          @for (option of options(); track option) {
            <option [value]="option" [selected]="value() === option">{{ option }}</option>
          }
        }
      }
    </select>
  `,
})
export class ClosedSelectComponent implements ControlValueAccessor {
  readonly kind = input.required<ClosedListKind>();
  readonly inputId = input<string>('');
  readonly placeholder = input<string>('');
  readonly required = input<boolean>(false);
  readonly describedBy = input<string>('');
  readonly selectClass = input<string>(
    'w-full rounded-lg border border-border bg-secondary px-4 py-3 outline-none transition-colors focus:border-accent',
  );

  readonly franceEntiere = FRANCE_ENTIERE;
  readonly aDistance = A_DISTANCE;
  readonly departmentsByRegion = DEPARTMENTS_BY_REGION;

  readonly value = signal('');
  readonly disabled = signal(false);

  readonly options = computed<ReadonlyArray<string>>(() => {
    switch (this.kind()) {
      case 'sector': return SECTORS;
      case 'budget': return BUDGET_RANGES;
      case 'region': return REGION_CHOICES;
      default: return LOCATIONS;
    }
  });

  readonly defaultPlaceholder = computed(() => {
    switch (this.kind()) {
      case 'sector': return 'Choisir un secteur';
      case 'budget': return 'Choisir une tranche';
      case 'region': return 'Choisir une région';
      default: return 'Choisir un département';
    }
  });

  /** Valeur enregistrée avant les listes fermées. */
  readonly legacy = computed(() => {
    const current = this.value();
    if (!current) return false;
    return this.kind() === 'location' ? !LOCATIONS.includes(current) : !this.options().includes(current);
  });

  private onChange: (value: string) => void = () => undefined;
  onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  choose(value: string): void {
    this.value.set(value);
    this.onChange(value);
  }
}
