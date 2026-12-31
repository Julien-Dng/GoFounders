import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

// Par défaut, Angular garde la même page quand seuls les paramètres d'adresse changent. Deux exceptions :
// - un autre identifiant dans le chemin (/ma/annonce/:id, /pros/:id…) = une autre fiche : page recréée, pour ne jamais
//   laisser à l'écran le contenu ou les saisies de la fiche précédente (recherche de l'espace membre, retour / avancer) ;
// - une route peut demander à être recréée quand certains paramètres changent (data.recreateOnQueryParams) :
//   ex. /ma/deposer?modifier=… ouvre une autre annonce, /ma/deposer une nouvelle.
@Injectable()
export class QueryParamReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot): boolean {
    if (future.routeConfig !== current.routeConfig) {
      return false;
    }
    const pathKeys = (future.routeConfig?.path ?? '')
      .split('/')
      .filter(segment => segment.startsWith(':'))
      .map(segment => segment.slice(1));
    if (pathKeys.some(key => future.paramMap.get(key) !== current.paramMap.get(key))) {
      return false;
    }
    const keys: string[] = future.routeConfig?.data?.['recreateOnQueryParams'] ?? [];
    return keys.every(key => future.queryParamMap.get(key) === current.queryParamMap.get(key));
  }
}
