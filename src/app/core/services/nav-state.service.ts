import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { MemberNavFlags } from '../config/member-nav';
import { AuthService } from './auth.service';
import { FavoritesService } from './favorites.service';
import { ListingAccessService } from './listing-access.service';
import { MaService } from './ma.service';
import { ProjectService } from './project.service';
import { SupabaseService } from './supabase.service';

export type NavStatus = 'loading' | 'ready' | 'error';

interface NavFlagsRow {
  has_project: boolean;
  has_listing: boolean;
  has_dossier: boolean;
  has_favorite: boolean;
}

const NO_FLAGS: MemberNavFlags = { project: false, listing: false, dossier: false, favorite: false };
// Au-delà, le menu passe en erreur (rubriques communes et « Réessayer ») plutôt que de rester vide.
const LOAD_TIMEOUT_MS = 8000;

// Menu de l'espace membre : les contenus du membre connecté qui justifient une rubrique (projet, annonce, dossier,
// favori), chargés ensemble avant d'afficher le menu (get_my_nav_flags, 2026-12-17-menu-membre.sql). Personnalise la
// navigation, n'ouvre aucun droit. Les pages signalent leurs créations (markProject, markListing…) pour que la
// rubrique apparaisse aussitôt, sans rechargement.
@Injectable({ providedIn: 'root' })
export class NavStateService {
  private readonly auth = inject(AuthService);
  private readonly supabase = inject(SupabaseService);
  private readonly favorites = inject(FavoritesService);
  private readonly projects = inject(ProjectService);
  private readonly ma = inject(MaService);
  private readonly listingAccess = inject(ListingAccessService);

  readonly status = signal<NavStatus>('loading');
  private readonly loaded = signal<MemberNavFlags>(NO_FLAGS);
  private readonly favoritesKnown = signal(false);
  private loadedFor: string | null = null;
  private attempt = 0;

  // Favoris : la liste chargée fait foi dès qu'elle est connue (ajout ou retrait immédiat).
  readonly flags = computed<MemberNavFlags>(() => ({
    ...this.loaded(),
    favorite: this.favoritesKnown() ? this.favorites.count() > 0 : this.loaded().favorite,
  }));

  constructor() {
    effect(() => {
      const uid = this.auth.currentUser()?.uid ?? null;
      untracked(() => {
        if (uid !== this.loadedFor) {
          this.loadedFor = uid;
          void this.load();
        }
      });
    });
  }

  retry(): void {
    void this.load();
  }

  // Relecture discrète (après un paiement, par exemple) : le menu reste affiché pendant ce temps.
  async refresh(): Promise<void> {
    const uid = this.loadedFor;
    if (!uid) {
      return;
    }
    const flags = await this.fetchFlags(uid).catch(() => null);
    if (flags && uid === this.loadedFor) {
      this.loaded.set(flags);
      this.status.set('ready');
    }
  }

  markProject(): void {
    this.loaded.update(flags => ({ ...flags, project: true }));
  }

  markListing(): void {
    this.loaded.update(flags => ({ ...flags, listing: true }));
  }

  markDossier(): void {
    this.loaded.update(flags => ({ ...flags, dossier: true }));
  }

  private async load(): Promise<void> {
    const uid = this.loadedFor;
    const attempt = ++this.attempt;
    this.status.set('loading');
    this.favoritesKnown.set(false);

    if (!uid) {
      this.loaded.set(NO_FLAGS);
      this.status.set('ready');
      return;
    }

    const timeout = new Promise<null>(resolve => setTimeout(() => resolve(null), LOAD_TIMEOUT_MS));
    const flags = await Promise.race([this.fetchFlags(uid), timeout]).catch(() => null);
    if (attempt !== this.attempt) {
      return;
    }

    if (!flags) {
      this.loaded.set(NO_FLAGS);
      this.status.set('error');
      return;
    }

    this.loaded.set(flags);
    this.status.set('ready');
    // Liste des favoris en arrière-plan : elle tient ensuite l'entrée « Mes favoris » à jour.
    void this.favorites.ensureLoaded().then(() => {
      if (attempt === this.attempt) {
        this.favoritesKnown.set(true);
      }
    });
  }

  private async fetchFlags(uid: string): Promise<MemberNavFlags | null> {
    if (this.supabase.isConfigured) {
      const { data, error } = await this.supabase.client.rpc('get_my_nav_flags');
      if (!error) {
        const row = ((data ?? []) as NavFlagsRow[])[0];
        return row
          ? { project: row.has_project, listing: row.has_listing, dossier: row.has_dossier, favorite: row.has_favorite }
          : NO_FLAGS;
      }
      // Fonction absente (migration pas encore passée) : mêmes vérifications en parallèle. Autre erreur : échec.
      if (!['PGRST202', '42883'].includes(error.code ?? '')) {
        return null;
      }
    }

    const [project, listings, dossiers] = await Promise.all([
      this.projects.getOwnedProject(uid),
      this.ma.getMyListings(),
      this.listingAccess.listMyUnlocked(),
      this.favorites.ensureLoaded(),
    ]);
    this.favoritesKnown.set(true);
    return { project: !!project, listing: listings.length > 0, dossier: dossiers.length > 0, favorite: this.favorites.count() > 0 };
  }
}
