import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { hasUsage } from './core/models/user.model';
import { AuthService } from './core/services/auth.service';
import { authGuard } from './core/guards/auth.guard';
import { featureGuard } from './core/guards/feature.guard';
import { planGuard } from './core/guards/plan.guard';

export const routes: Routes = [
  // Routes publiques (avec navbar)
  {
    path: '',
    loadComponent: () => import('./shared/components/root-layout/root-layout.component').then(m => m.RootLayoutComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./features/landing/landing.component').then(m => m.LandingComponent)
      },
      // Tableau de bord : même mise en page et même menu que les autres pages.
      {
        path: 'dashboard',
        canActivate: [authGuard],
        loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent)
      },
      {
        path: 'tarifs',
        loadComponent: () => import('./features/tarifs/tarifs.component').then(m => m.TarifsComponent)
      },
      {
        path: 'paiement/merci',
        canActivate: [authGuard],
        loadComponent: () => import('./features/paiement/paiement-merci.component').then(m => m.PaiementMerciComponent)
      },
      {
        path: 'estimation',
        loadComponent: () => import('./features/estimation/estimation.component').then(m => m.EstimationComponent)
      },
      {
        path: 'conditions-generales',
        loadComponent: () => import('./features/legal/cgu.component').then(m => m.CguComponent)
      },
      {
        path: 'confidentialite',
        loadComponent: () => import('./features/legal/confidentialite.component').then(m => m.ConfidentialiteComponent)
      },
      {
        path: 'mentions-legales',
        loadComponent: () => import('./features/legal/mentions-legales.component').then(m => m.MentionsLegalesComponent)
      },
      {
        path: 'contact',
        loadComponent: () => import('./features/contact/contact.component').then(m => m.ContactComponent)
      },
      {
        path: 'associes',
        canActivate: [featureGuard('associates')],
        loadComponent: () => import('./features/associes/associes.component').then(m => m.AssociesComponent)
      },
      {
        path: 'faq',
        loadComponent: () => import('./features/faq/faq.component').then(m => m.FaqComponent)
      },
      {
        path: 'inscription',
        loadComponent: () => import('./features/inscription/inscription.component').then(m => m.InscriptionComponent)
      },
      {
        path: 'connexion',
        loadComponent: () => import('./features/auth/connexion/connexion.component').then(m => m.ConnexionComponent)
      },
      {
        path: 'confirmer-email',
        loadComponent: () => import('./features/auth/confirmer-email/confirmer-email.component').then(m => m.ConfirmerEmailComponent)
      },
      {
        path: 'reinitialiser-mot-de-passe',
        loadComponent: () => import('./features/auth/reinitialiser/reinitialiser.component').then(m => m.ReinitialiserComponent)
      },
      {
        path: 'ma',
        loadComponent: () => import('./features/ma/ma-home/ma-home.component').then(m => m.MaHomeComponent)
      },
      {
        // Annuaire public des professionnels (refonte « reprise »).
        path: 'pros',
        canActivate: [featureGuard('pros')],
        loadComponent: () => import('./features/pros/pros.component').then(m => m.ProsComponent)
      },
      {
        // Fiche d'un professionnel de l'annuaire : membres connectés (le visiteur passe par la connexion, puis revient ici).
        path: 'pros/:id',
        canActivate: [featureGuard('pros'), authGuard],
        loadComponent: () => import('./features/pros/pro-fiche.component').then(m => m.ProFicheComponent)
      },
      // Routes protégées (auth requise)
      {
        path: 'recherche',
        // Ouverte à tous les membres : ce qu'on y voit dépend de ses actions (projet publié, profil d'associé).
        canActivate: [featureGuard('associates'), authGuard],
        loadComponent: () => import('./features/recherche/recherche.component').then(m => m.RechercheComponent)
      },
      {
        path: 'profil/modifier',
        canActivate: [authGuard],
        loadComponent: () => import('./features/profil/modifier/modifier.component').then(m => m.ModifierComponent)
      },
      // « Mon projet » et « Mon profil d'associé » : le même formulaire, réduit à ce qui sert (mode).
      {
        path: 'mon-projet',
        canActivate: [featureGuard('associates'), authGuard],
        data: { mode: 'projet' },
        loadComponent: () => import('./features/profil/modifier/modifier.component').then(m => m.ModifierComponent)
      },
      {
        path: 'profil/associe',
        canActivate: [featureGuard('associates'), authGuard],
        data: { mode: 'associe' },
        loadComponent: () => import('./features/profil/modifier/modifier.component').then(m => m.ModifierComponent)
      },
      {
        path: 'profil/:id',
        canActivate: [authGuard],
        loadComponent: () => import('./features/profil/profil.component').then(m => m.ProfilComponent)
      },
      {
        path: 'messages',
        canActivate: [authGuard],
        loadComponent: () => import('./features/messages/messages.component').then(m => m.MessagesComponent)
      },
      {
        path: 'messages/:id',
        redirectTo: '/messages',
        pathMatch: 'full'
      },
      {
        path: 'coaching-ia',
        canActivate: [featureGuard('assistant'), authGuard, planGuard],
        data: { requiredPlan: 'PRO' },
        loadComponent: () => import('./features/coaching-ia/coaching-ia.component').then(m => m.CoachingIaComponent)
      },
      {
        path: 'ma/deposer',
        // Tout membre peut publier ; pros : compte pro en cours vérifié dans la page et par Supabase (enforce_ma_listing_owner).
        canActivate: [authGuard],
        // ?modifier=<id> : une autre annonce s'ouvre dans une page neuve (sinon le formulaire précédent resterait).
        data: { recreateOnQueryParams: ['modifier'] },
        loadComponent: () => import('./features/ma/ma-deposer/ma-deposer.component').then(m => m.MaDeposerComponent)
      },
      // Mes favoris : entreprises, projets et associés enregistrés (ancienne adresse /ma/favoris redirigée).
      {
        path: 'favoris',
        canActivate: [authGuard],
        loadComponent: () => import('./features/favoris/favoris.component').then(m => m.FavorisComponent)
      },
      { path: 'ma/favoris', redirectTo: 'favoris', pathMatch: 'full' },
      // Mes entreprises : les cédants arrivent sur leurs annonces, les autres sur leurs dossiers débloqués.
      {
        path: 'mes-entreprises',
        canActivate: [authGuard, () => inject(Router).parseUrl(hasUsage(inject(AuthService).currentUser(), 'cession') ? '/ma/mes-annonces' : '/ma/dossiers')],
        children: [],
      },
      {
        path: 'ma/dossiers',
        canActivate: [authGuard],
        loadComponent: () => import('./features/ma/ma-dossiers/ma-dossiers.component').then(m => m.MaDossiersComponent)
      },
      {
        path: 'ma/mes-annonces',
        canActivate: [authGuard],
        loadComponent: () => import('./features/ma/ma-mes-annonces/ma-mes-annonces.component').then(m => m.MaMesAnnoncesComponent)
      },
      {
        path: 'admin/verifications',
        canActivate: [authGuard],
        loadComponent: () => import('./features/admin/verifications.component').then(m => m.VerificationsComponent)
      },
      {
        path: 'ma/statistiques',
        canActivate: [authGuard],
        loadComponent: () => import('./features/ma/ma-statistiques/ma-statistiques.component').then(m => m.MaStatistiquesComponent)
      },
      {
        path: 'ma/vendue/:id',
        canActivate: [authGuard],
        loadComponent: () => import('./features/ma/ma-vente/ma-vente.component').then(m => m.MaVenteComponent)
      },
      {
        path: 'admin/credits',
        canActivate: [authGuard],
        loadComponent: () => import('./features/admin/admin-credits.component').then(m => m.AdminCreditsComponent)
      },
      {
        path: 'admin/temoignages',
        canActivate: [authGuard],
        loadComponent: () => import('./features/admin/admin-temoignages.component').then(m => m.AdminTemoignagesComponent)
      },
      {
        path: 'admin/messages',
        canActivate: [authGuard],
        loadComponent: () => import('./features/admin/admin-messages.component').then(m => m.AdminMessagesComponent)
      },
      {
        path: 'admin/annonces',
        canActivate: [authGuard],
        loadComponent: () => import('./features/admin/admin-annonces.component').then(m => m.AdminAnnoncesComponent)
      },
      {
        path: 'admin/profils',
        canActivate: [authGuard],
        loadComponent: () => import('./features/admin/admin-profils.component').then(m => m.AdminProfilsComponent)
      },
      {
        // Publique : partie anonymisée pour tous, dossier complet chargé seulement si Supabase l'autorise.
        path: 'ma/annonce/:id',
        loadComponent: () => import('./features/ma/ma-detail/ma-detail.component').then(m => m.MaDetailComponent)
      },
      // Exemples du lancement (core/data/examples.data.ts) : fiches fictives, sans compte, paiement ni messagerie.
      {
        path: 'exemples/entreprise/:id',
        loadComponent: () => import('./features/exemples/exemple-entreprise.component').then(m => m.ExempleEntrepriseComponent)
      },
      {
        path: 'exemples/projet/:id',
        canActivate: [featureGuard('associates')],
        loadComponent: () => import('./features/exemples/exemple-membre.component').then(m => m.ExempleMembreComponent)
      },
      {
        path: 'exemples/associe/:id',
        canActivate: [featureGuard('associates')],
        loadComponent: () => import('./features/exemples/exemple-membre.component').then(m => m.ExempleMembreComponent)
      },
      {
        path: 'abonnement',
        canActivate: [authGuard],
        loadComponent: () => import('./features/abonnement/abonnement.component').then(m => m.AbonnementComponent)
      },
      {
        path: 'parametres',
        canActivate: [authGuard],
        loadComponent: () => import('./features/parametres/parametres.component').then(m => m.ParametresComponent)
      },
      {
        // Adresse inconnue : page 404, avec la barre de navigation.
        path: '**',
        loadComponent: () => import('./features/not-found/not-found.component').then(m => m.NotFoundComponent)
      },
    ]
  }
];
