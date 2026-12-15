import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

// Barre fixée au défilement (classe .sticky-bar) : pose is-stuck quand elle colle au haut de l'écran, pour afficher
// le filet de séparation. Émet dismiss quand l'utilisateur fait défiler la page (molette ou doigt, y compris au-dessus du panneau),
// clique ailleurs ou appuie sur Échap, pour refermer le panneau des filtres qu'elle contient. Les décalages de la page
// dus à la mise en page (liste filtrée plus courte, panneau ouvert) ne referment rien.
@Directive({
  selector: '[appStickyBar]',
  standalone: true,
  host: { class: 'sticky-bar' },
})
export class StickyBarDirective {
  readonly dismiss = output<void>();

  constructor() {
    const element = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const outside = (event: Event) => !element.contains(event.target as Node);

    // Colle juste sous la barre du haut fixe (site ou espace membre), dont la hauteur varie selon l'écran.
    const update = () => {
      const bars = Array.from(document.querySelectorAll<HTMLElement>('nav.fixed, header.fixed'))
        .map(bar => bar.getBoundingClientRect())
        .filter(rect => rect.top <= 0 && rect.height > 0 && rect.height < 160);
      const top = bars.length ? Math.max(...bars.map(rect => rect.bottom)) : 0;
      element.style.top = `${top}px`;
      element.classList.toggle('is-stuck', element.getBoundingClientRect().top <= top + 0.5 && window.scrollY > 0);
    };
    // Un vrai défilement (environ 80 px de molette ou 40 px de doigt), pas un simple effleurement.
    let wheelDistance = 0;
    let touchStartY: number | null = null;
    // Défilement qui fait bouger un élément de la barre (panneau des filtres plus haut que l'écran) : on le laisse faire.
    const scrollsInside = (target: EventTarget | null, deltaY: number) => {
      for (let node = target as HTMLElement | null; node && node !== element; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
          const atTop = node.scrollTop <= 0;
          const atBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
          if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
            return true;
          }
        }
      }
      return false;
    };
    const onWheel = (event: WheelEvent) => {
      if (!outside(event) && scrollsInside(event.target, event.deltaY)) {
        return;
      }
      wheelDistance += Math.abs(event.deltaY);
      if (wheelDistance > 80) {
        wheelDistance = 0;
        this.dismiss.emit();
      }
    };
    let touchTarget: EventTarget | null = null;
    const onTouchStart = (event: TouchEvent) => {
      touchStartY = event.touches[0]?.clientY ?? null;
      touchTarget = outside(event) ? null : event.target;
    };
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY;
      if (touchStartY === null || y === undefined) {
        return;
      }
      if (touchTarget && scrollsInside(touchTarget, touchStartY - y)) {
        return;
      }
      if (Math.abs(y - touchStartY) > 40) {
        touchStartY = null;
        this.dismiss.emit();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      wheelDistance = 0;
      if (outside(event)) {
        this.dismiss.emit();
      }
    };
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        this.dismiss.emit();
      } else if (['PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key) && outside(event)) {
        this.dismiss.emit();
      }
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeydown);
    queueMicrotask(update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeydown);
    });
  }
}
