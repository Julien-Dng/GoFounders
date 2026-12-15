import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

// Barre fixée au défilement (classe .sticky-bar) : pose is-stuck quand elle colle au haut de l'écran,
// pour afficher le filet de séparation.
@Directive({
  selector: '[appStickyBar]',
  standalone: true,
  host: { class: 'sticky-bar' },
})
export class StickyBarDirective {
  constructor() {
    const element = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    // Colle juste sous la barre du haut fixe (site ou espace membre), dont la hauteur varie selon l'écran.
    const update = () => {
      const bars = Array.from(document.querySelectorAll<HTMLElement>('nav.fixed, header.fixed'))
        .map(bar => bar.getBoundingClientRect())
        .filter(rect => rect.top <= 0 && rect.height > 0 && rect.height < 160);
      const top = bars.length ? Math.max(...bars.map(rect => rect.bottom)) : 0;
      element.style.top = `${top}px`;
      element.classList.toggle('is-stuck', element.getBoundingClientRect().top <= top + 0.5 && window.scrollY > 0);
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    queueMicrotask(update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    });
  }
}
