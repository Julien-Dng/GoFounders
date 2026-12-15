import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

// Barre fixée au défilement (classe .sticky-bar) : pose is-stuck quand elle colle au haut de l'écran, pour afficher
// le filet de séparation. Émet dismiss au défilement de la page, à un clic hors de la barre et avec Échap, pour
// refermer le panneau des filtres qu'elle contient.
@Directive({
  selector: '[appStickyBar]',
  standalone: true,
  host: { class: 'sticky-bar' },
})
export class StickyBarDirective {
  readonly dismiss = output<void>();

  constructor() {
    const element = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    // Position de la page au dernier geste dans la barre : un petit tressautement ne ferme rien.
    let anchorY = window.scrollY;

    // Colle juste sous la barre du haut fixe (site ou espace membre), dont la hauteur varie selon l'écran.
    const update = () => {
      const bars = Array.from(document.querySelectorAll<HTMLElement>('nav.fixed, header.fixed'))
        .map(bar => bar.getBoundingClientRect())
        .filter(rect => rect.top <= 0 && rect.height > 0 && rect.height < 160);
      const top = bars.length ? Math.max(...bars.map(rect => rect.bottom)) : 0;
      element.style.top = `${top}px`;
      element.classList.toggle('is-stuck', element.getBoundingClientRect().top <= top + 0.5 && window.scrollY > 0);
    };
    const onScroll = () => {
      update();
      if (Math.abs(window.scrollY - anchorY) > 12) {
        anchorY = window.scrollY;
        this.dismiss.emit();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (element.contains(event.target as Node)) {
        anchorY = window.scrollY;
      } else {
        this.dismiss.emit();
      }
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        this.dismiss.emit();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', update);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeydown);
    queueMicrotask(update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', update);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeydown);
    });
  }
}
