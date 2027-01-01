import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

// Référencement (Google, Bing) : titre, description et adresse officielle de chaque page publique.
// Toute page absente de cette liste (espace membre, connexion, exemples, page 404) est marquée « noindex ».
// Page publique ajoutée ou retirée : mettre aussi à jour src/public/sitemap.xml.
const SITE_URL = 'https://foundeel.com';
const DEFAULT_TITLE = "Foundeel, reprise et cession d'entreprises";

interface PageSeo {
  title: string;
  description: string;
}

const PUBLIC_PAGES: Record<string, PageSeo> = {
  '/': {
    title: 'Foundeel · Reprendre une entreprise ou trouver un associé',
    description: 'Reprenez une entreprise, cédez la vôtre ou trouvez votre associé. Annonces anonymisées, publication gratuite pour les cédants, dossier et contact direct pour les repreneurs.',
  },
  '/ma': {
    title: 'Entreprises à reprendre, commerces et sociétés à vendre · Foundeel',
    description: 'Commerces, restaurants, artisans, services, sites en ligne : consultez les annonces anonymisées d’entreprises à reprendre en France, ou déposez la vôtre gratuitement.',
  },
  '/associes': {
    title: 'Trouver un associé ou rejoindre un projet · Foundeel',
    description: 'Présentez votre projet et trouvez l’associé qui vous manque, ou rejoignez un projet avec vos compétences, un financement, ou les deux.',
  },
  '/pros': {
    title: 'Professionnels de la cession et de la reprise · Foundeel',
    description: 'L’annuaire des experts-comptables, avocats, notaires et cabinets qui accompagnent les cessions et les reprises d’entreprise.',
  },
  '/tarifs': {
    title: 'Tarifs pour céder, reprendre ou s’associer · Foundeel',
    description: 'Publication gratuite pour les cédants, paiement par dossier pour les repreneurs, offres pour trouver un associé : tous les tarifs de Foundeel.',
  },
  '/estimation': {
    title: 'Estimer la valeur de son entreprise gratuitement · Foundeel',
    description: 'Combien vaut votre entreprise ? Obtenez une première fourchette de prix à partir de vos chiffres. Estimation indicative, non contractuelle.',
  },
  '/faq': {
    title: 'Questions fréquentes sur la reprise et la cession · Foundeel',
    description: 'Confidentialité, paiement, contact avec le cédant, recherche d’associés : les réponses aux questions les plus posées sur Foundeel.',
  },
  '/contact': {
    title: 'Contacter Foundeel',
    description: 'Une question sur une annonce, votre compte ou un paiement ? Écrivez à l’équipe de Foundeel.',
  },
  '/inscription': {
    title: 'Créer un compte gratuit · Foundeel',
    description: 'Créez votre compte Foundeel pour reprendre une entreprise, céder la vôtre, trouver un associé ou rejoindre un projet.',
  },
  '/conditions-generales': {
    title: 'Conditions générales · Foundeel',
    description: 'Conditions générales d’utilisation et de vente de Foundeel.',
  },
  '/confidentialite': {
    title: 'Politique de confidentialité · Foundeel',
    description: 'Les données que Foundeel utilise, pourquoi, pendant combien de temps, et vos droits.',
  },
  '/mentions-legales': {
    title: 'Mentions légales · Foundeel',
    description: 'Éditeur et hébergeur du site Foundeel.',
  },
};

@Injectable({ providedIn: 'root' })
export class PageSeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  /** Page publique : ses textes et son adresse officielle, sans paramètres. */
  setPublic(path: string, page: PageSeo): void {
    this.title.setTitle(page.title);
    this.meta.updateTag({ name: 'description', content: page.description });
    this.meta.removeTag('name="robots"');
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = SITE_URL + path;
  }

  /** Fiche d'une annonce publiée : titre et résumé anonymisés. Annonce introuvable ou non publiée : page masquée. */
  setListing(id: string, listing: { title?: string; sector: string; region: string; summary: string; isPublished?: boolean } | undefined): void {
    const path = `/ma/annonce/${id}`;
    if (this.document.location.pathname !== path) {
      return; // La personne a déjà changé de page pendant le chargement.
    }
    if (!listing || listing.isPublished === false) {
      this.setHidden();
      return;
    }
    const summary = listing.summary.trim().replace(/\s+/g, ' ');
    this.setPublic(path, {
      title: `${listing.title || listing.sector} à reprendre, ${listing.region} · Foundeel`,
      description: summary.length > 160 ? `${summary.slice(0, 157).trimEnd()}…` : summary || `${listing.sector}, ${listing.region} : entreprise à reprendre.`,
    });
  }

  /** Page privée, d'exemple ou inconnue : à ne pas montrer dans les moteurs de recherche. */
  setHidden(title = DEFAULT_TITLE): void {
    this.title.setTitle(title);
    this.meta.removeTag('name="description"');
    this.meta.updateTag({ name: 'robots', content: 'noindex' });
    this.document.head.querySelector('link[rel="canonical"]')?.remove();
  }
}

/** Réglages appliqués à chaque changement de page ; une fiche d'annonce les précise ensuite avec ses propres textes. */
export function applySeoOnPageChange(): void {
  const seo = inject(PageSeoService);
  let previousPath: string | null = null;

  inject(Router).events
    .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
    .subscribe(event => {
      const path = event.urlAfterRedirects.split(/[?#]/)[0] || '/';
      if (path === previousPath) {
        return;
      }
      previousPath = path;
      const page = PUBLIC_PAGES[path];
      if (page) {
        seo.setPublic(path, page);
      } else {
        seo.setHidden();
      }
    });
}
