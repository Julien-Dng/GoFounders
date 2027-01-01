import { ViewportScroller } from '@angular/common';
import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, Scroll } from '@angular/router';
import { filter } from 'rxjs';

// Chaque nouvelle page s'ouvre en haut. Exceptions : retour / avancer du navigateur (position précédente rendue),
// lien vers une ancre (#pros, géré par le routeur) et changement des seuls paramètres d'adresse sur la même page
// (onglets, filtres, conversation ouverte), pour ne pas faire sauter la page.
export function scrollToTopOnPageChange(): void {
  const router = inject(Router);
  const scroller = inject(ViewportScroller);
  // Ancres : la barre du haut, fixe, ne doit pas couvrir le titre visé.
  scroller.setOffset([0, 88]);
  let previousPath: string | null = null;

  router.events
    .pipe(filter((event): event is Scroll => event instanceof Scroll), takeUntilDestroyed(inject(DestroyRef)))
    .subscribe(event => {
      const routerEvent = event.routerEvent;
      const path = ('urlAfterRedirects' in routerEvent ? routerEvent.urlAfterRedirects : routerEvent.url).split(/[?#]/)[0];
      const pageChanged = path !== previousPath;
      previousPath = path;
      if (event.position) {
        scroller.scrollToPosition(event.position);
      } else if (!event.anchor && pageChanged) {
        scroller.scrollToPosition([0, 0]);
      }
    });
}
