// Listes déroulantes du site : sur ordinateur, la liste ouverte est la nôtre (police, couleurs, recherche dans les
// longues listes) ; sur mobile, le sélecteur natif du téléphone reste (plus confortable).
// Le <select> natif reste en place : il affiche la valeur, porte le formulaire (formControlName, (change)…) et
// l'accessibilité de base. Seule sa liste est remplacée : clic ou Espace / Entrée / flèches → notre panneau, et un
// choix met la valeur du <select> puis déclenche « input » et « change », comme un choix natif.
// Non concernés : listes multiples, listes avec size, et celles marquées data-native.

const DESKTOP = '(min-width: 640px) and (pointer: fine)';
const SEARCH_FROM = 10;

interface Entry {
  value: string;
  label: string;
  group: string | null;
  disabled: boolean;
}

let open: OpenPanel | null = null;
let counter = 0;

class OpenPanel {
  private readonly panel = document.createElement('div');
  private readonly list = document.createElement('ul');
  private readonly search: HTMLInputElement | null = null;
  private readonly entries: Entry[];
  private visible: Entry[] = [];
  private active = -1;
  private readonly listId = `gf-dropdown-${++counter}`;
  private readonly onWindowChange = (event: Event): void => {
    if (event.type === 'scroll' && event.target instanceof Node && this.panel.contains(event.target)) return;
    this.close(false);
  };
  private readonly onOutside = (event: MouseEvent): void => {
    const target = event.target as Node;
    if (!this.panel.contains(target) && target !== this.select) this.close(false);
  };

  constructor(private readonly select: HTMLSelectElement) {
    this.entries = Array.from(select.options).map(option => ({
      value: option.value,
      label: option.label || option.text,
      group: option.parentElement instanceof HTMLOptGroupElement ? option.parentElement.label : null,
      disabled: option.disabled,
    }));

    this.panel.className = 'gf-dropdown';
    this.list.className = 'gf-dropdown-list';
    this.list.id = this.listId;
    this.list.setAttribute('role', 'listbox');
    const label = select.labels?.[0]?.textContent?.trim() || select.getAttribute('aria-label') || '';
    if (label) this.list.setAttribute('aria-label', label.replace(/\s*\*$/, ''));

    if (this.entries.length > SEARCH_FROM) {
      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'gf-dropdown-search';
      search.placeholder = 'Rechercher…';
      search.setAttribute('aria-label', 'Rechercher dans la liste');
      search.setAttribute('aria-controls', this.listId);
      search.autocomplete = 'off';
      search.addEventListener('input', () => this.render(search.value));
      search.addEventListener('keydown', event => this.onKey(event));
      this.panel.appendChild(search);
      this.search = search;
    }
    this.list.addEventListener('keydown', event => this.onKey(event));
    this.list.tabIndex = -1;
    this.panel.appendChild(this.list);
    document.body.appendChild(this.panel);

    select.setAttribute('aria-expanded', 'true');
    select.setAttribute('aria-controls', this.listId);
    this.render('');
    this.place();
    (this.search ?? this.list).focus({ preventScroll: true });
    this.scrollActiveIntoView();

    window.addEventListener('resize', this.onWindowChange);
    window.addEventListener('scroll', this.onWindowChange, true);
    document.addEventListener('mousedown', this.onOutside, true);
  }

  isFor(select: HTMLSelectElement): boolean {
    return select === this.select;
  }

  close(refocus: boolean): void {
    window.removeEventListener('resize', this.onWindowChange);
    window.removeEventListener('scroll', this.onWindowChange, true);
    document.removeEventListener('mousedown', this.onOutside, true);
    this.panel.remove();
    this.select.setAttribute('aria-expanded', 'false');
    this.select.removeAttribute('aria-controls');
    if (refocus) this.select.focus({ preventScroll: true });
    if (open === this) open = null;
  }

  private render(query: string): void {
    const key = normalize(query);
    // Le libellé d'abord (« rhô » → Rhône) ; le nom du groupe seulement si aucun libellé ne correspond (« bretagne »).
    const byLabel = this.entries.filter(entry => !key || normalize(entry.label).includes(key));
    this.visible = byLabel.length > 0 ? byLabel : this.entries.filter(entry => normalize(entry.group ?? '').includes(key));
    this.list.replaceChildren();
    let group: string | null = null;
    this.visible.forEach((entry, index) => {
      if (entry.group !== group && entry.group) {
        const header = document.createElement('li');
        header.className = 'gf-dropdown-group';
        header.setAttribute('role', 'presentation');
        header.textContent = entry.group;
        this.list.appendChild(header);
      }
      group = entry.group;
      const item = document.createElement('li');
      item.className = entry.value === '' ? 'gf-dropdown-option is-placeholder' : 'gf-dropdown-option';
      item.id = `${this.listId}-${index}`;
      item.setAttribute('role', 'option');
      const selected = entry.value === this.select.value;
      item.setAttribute('aria-selected', String(selected));
      if (entry.disabled) item.setAttribute('aria-disabled', 'true');
      item.textContent = entry.label;
      item.addEventListener('mousedown', event => event.preventDefault());
      item.addEventListener('click', () => this.choose(entry));
      item.addEventListener('mousemove', () => this.setActive(index, false));
      this.list.appendChild(item);
    });
    if (this.visible.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'gf-dropdown-empty';
      empty.textContent = 'Aucun résultat';
      this.list.appendChild(empty);
    }
    const current = this.visible.findIndex(entry => entry.value === this.select.value);
    this.setActive(key ? this.firstEnabled(0, 1) : (current >= 0 ? current : this.firstEnabled(0, 1)), false);
  }

  private place(): void {
    const box = this.select.getBoundingClientRect();
    const width = Math.max(box.width, 220);
    const left = Math.min(box.left, window.innerWidth - width - 8);
    const below = window.innerHeight - box.bottom - 8;
    const above = box.top - 8;
    const height = Math.min(this.panel.scrollHeight, 360);
    this.panel.style.width = `${width}px`;
    this.panel.style.left = `${Math.max(8, left)}px`;
    if (below < Math.min(height, 240) && above > below) {
      this.panel.style.bottom = `${window.innerHeight - box.top + 6}px`;
      this.panel.style.maxHeight = `${Math.min(360, above)}px`;
    } else {
      this.panel.style.top = `${box.bottom + 6}px`;
      this.panel.style.maxHeight = `${Math.min(360, Math.max(below, 160))}px`;
    }
  }

  private firstEnabled(from: number, step: 1 | -1): number {
    for (let index = from; index >= 0 && index < this.visible.length; index += step) {
      if (!this.visible[index].disabled) return index;
    }
    return -1;
  }

  private setActive(index: number, scroll = true): void {
    this.active = index;
    this.list.querySelectorAll('.gf-dropdown-option').forEach((item, position) => item.classList.toggle('is-active', position === index));
    const id = index >= 0 ? `${this.listId}-${index}` : '';
    (this.search ?? this.list).setAttribute('aria-activedescendant', id);
    if (scroll) this.scrollActiveIntoView();
  }

  private scrollActiveIntoView(): void {
    this.list.querySelector('.gf-dropdown-option.is-active')?.scrollIntoView({ block: 'nearest' });
  }

  private onKey(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const next = this.firstEnabled(this.active + 1, 1);
        if (next >= 0) this.setActive(next);
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const previous = this.firstEnabled(this.active - 1, -1);
        if (previous >= 0) this.setActive(previous);
        break;
      }
      case 'Home':
      case 'End':
        if (event.target === this.search) break;
        event.preventDefault();
        this.setActive(event.key === 'Home' ? this.firstEnabled(0, 1) : this.firstEnabled(this.visible.length - 1, -1));
        break;
      case 'Enter':
        event.preventDefault();
        if (this.active >= 0) this.choose(this.visible[this.active]);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        break;
      case 'Tab':
        this.close(false);
        break;
      default:
        // Sans champ de recherche : la première lettre saute au choix correspondant.
        if (!this.search && event.key.length === 1) {
          const letter = normalize(event.key);
          const start = this.active + 1;
          const order = [...this.visible.keys()].map(offset => (start + offset) % this.visible.length);
          const match = order.find(index => !this.visible[index].disabled && normalize(this.visible[index].label).startsWith(letter));
          if (match !== undefined) this.setActive(match);
        }
    }
  }

  private choose(entry: Entry): void {
    if (entry.disabled) return;
    const changed = this.select.value !== entry.value;
    this.select.value = entry.value;
    this.close(true);
    if (changed) {
      this.select.dispatchEvent(new Event('input', { bubbles: true }));
      this.select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function enhanced(target: EventTarget | null): HTMLSelectElement | null {
  if (!(target instanceof HTMLSelectElement)) return null;
  if (target.multiple || target.size > 1 || target.disabled || target.hasAttribute('data-native')) return null;
  return window.matchMedia(DESKTOP).matches ? target : null;
}

function toggle(select: HTMLSelectElement): void {
  if (open?.isFor(select)) {
    open.close(true);
    return;
  }
  open?.close(false);
  open = new OpenPanel(select);
}

/** À appeler une fois au démarrage du site (AppComponent). */
export function installDropdownEnhancer(): void {
  if (typeof document === 'undefined') return;
  document.addEventListener('mousedown', event => {
    const select = enhanced(event.target);
    if (!select || event.button !== 0) return;
    event.preventDefault();
    select.focus({ preventScroll: true });
    toggle(select);
  }, true);
  document.addEventListener('keydown', event => {
    const select = enhanced(event.target);
    if (!select || open?.isFor(select)) return;
    if ([' ', 'Enter', 'F4', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      toggle(select);
    }
  }, true);
}
