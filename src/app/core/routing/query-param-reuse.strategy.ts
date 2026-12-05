import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

// Par défaut, Angular garde la même page quand seuls les paramètres d'adresse changent. Une route peut demander à être
// recréée quand certains d'entre eux changent (data.recreateOnQueryParams) : ex. /ma/deposer?modifier=… ouvre une
// autre annonce, /ma/deposer une nouvelle.
@Injectable()
export class QueryParamReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot): boolean {
    if (future.routeConfig !== current.routeConfig) {
      return false;
    }
    const keys: string[] = future.routeConfig?.data?.['recreateOnQueryParams'] ?? [];
    return keys.every(key => future.queryParamMap.get(key) === current.queryParamMap.get(key));
  }
}
