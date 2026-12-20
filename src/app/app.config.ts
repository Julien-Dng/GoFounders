import { ApplicationConfig } from '@angular/core';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { QueryParamReuseStrategy } from './core/routing/query-param-reuse.strategy';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      routes,
      withComponentInputBinding(),
      // scrollPositionRestoration reste désactivé : voir core/routing/scroll-to-top.ts
      withInMemoryScrolling({ anchorScrolling: 'enabled' })
    ),
    { provide: RouteReuseStrategy, useClass: QueryParamReuseStrategy },
    provideHttpClient(withInterceptors([authInterceptor])),
  ]
};
