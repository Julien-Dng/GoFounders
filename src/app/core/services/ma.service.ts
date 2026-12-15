import { ProDetailsRow } from '../config/pro-details';
import { Injectable, inject } from '@angular/core';
import { Timestamp } from '@angular/fire/firestore';
import { MA_LISTINGS, MaListingData, findMaListingById } from '../data/mock-platform.data';
import { NdaOptions, ndaOptionsToRow, parseNdaOptions } from '../legal/nda';
import { MaListing } from '../models/ma-listing.model';
import { SupabaseMaListingInsert, SupabaseMaListingRow } from '../models/supabase-database.model';
import { ProCategory, canBuyMaDossier } from '../models/user.model';
import { AuthService } from './auth.service';
import { ListingAccessService } from './listing-access.service';
import { SupabaseService } from './supabase.service';

// Colonnes anonymisées lisibles par tous ; le dossier complet passe par get_ma_listing_detail (Supabase).
const BASE_LISTING_COLUMNS =
  'id, sector, region, type, revenue, margin, age, price_min, price_max, public_summary, public_title, status, featured_until, verified, created_at, updated_at';
const PUBLIC_LISTING_COLUMNS =
  'id, sector, region, type, revenue, margin, age, price_min, price_max, public_summary, public_title, status, featured_until, verified, created_at, updated_at, revenue_year, revenue_history, included_assets, monthly_visitors, acquisition_channels, team_size, owner_hours_per_week, nda_options';

// Photos publiques (2026-12-15b-photos-publiques.sql) ; repli sans elles tant que la migration n'est pas passée.
const PHOTO_LISTING_COLUMNS = `${PUBLIC_LISTING_COLUMNS}, public_photo_paths`;

const EARLY_ACCESS_MS = 48 * 3600 * 1000;
// Photos du dossier confidentiel (2026-12-15-photos-annonces.sql) : bucket privé, adresses signées pour une heure.
const PHOTO_BUCKET = 'listing-photos';
const PHOTO_URL_SECONDS = 3600;
export const LISTING_PHOTOS_MAX = 8;
export const LISTING_PUBLIC_PHOTOS_MAX = 3;

// Photo du formulaire de dépôt : déjà enregistrée (path) ou nouvelle (blob, envoyée à l'enregistrement).
export interface ListingPhoto {
  key: string;
  url: string;
  path?: string;
  blob?: Blob;
}

// Photos d'une annonce : publiques (vues par tous une fois l'annonce publiée) et du dossier (après déblocage).
export interface ListingPhotoSet<T> {
  public: T;
  dossier: T;
}
const LOCAL_MY_LISTINGS_KEY = 'gofounders.mock.my-listings';

type ListingPayload = Omit<MaListing, 'id' | 'createdAt' | 'ownerId' | 'status'> & { publicSummary?: string; publicTitle?: string; enrichment?: ListingEnrichment };

// Informations facultatives des annonces enrichies (supabase/2026-10-26-annonces-enrichies.sql).
export interface ListingEnrichment {
  revenueYear: number | null;
  revenueHistory: Array<{ year: number; revenue: number }>;
  includedAssets: string[];
  monthlyVisitors: number | null;
  acquisitionChannels: string[];
  teamSize: number | null;
  ownerHoursPerWeek: number | null;
  growthNotes: string;
}

type PublicListingRow = Omit<SupabaseMaListingRow, 'owner_id' | 'sale_reason' | 'confidential_description' | 'contact_info'>;

export interface VerificationRequest {
  id: string;
  listing_id: string;
  status: 'pending' | 'approved' | 'rejected';
  evidence: string;
  admin_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface ProDirectoryEntry {
  id: string;
  display_name: string;
  title: string | null;
  pro_category: ProCategory | null;
  location: string | null;
  bio: string | null;
  website_url: string | null;
  linkedin_url: string | null;
  photo_url: string | null;
  has_pro_account: boolean;
  // Fiche détaillée (2026-12-10b-fiche-pro.sql), absente avant cette migration.
  pro_details?: ProDetailsRow | null;
}

// Mode démo (sans Supabase) : exemples de fiches pour visualiser l'annuaire.
export const DEMO_PRO_DIRECTORY: ProDirectoryEntry[] = [
  { id: 'demo-pro-1', display_name: 'Claire Dubois', title: 'Transmission Conseil', pro_category: 'cabinet_cession', location: 'Lyon', bio: 'Accompagnement de cessions de TPE et PME, de la valorisation à la signature.', website_url: 'https://exemple.fr', linkedin_url: 'https://www.linkedin.com/', photo_url: null, has_pro_account: true,
    pro_details: { tagline: 'Conseil en cession et reprise de TPE et PME', services: ['preparer_cession', 'valoriser', 'rechercher_repreneur', 'negociation'], client_types: ['tpe', 'pme', 'cession', 'reprise'], coverage: 'national', on_site: true, remote: true } },
  { id: 'demo-pro-2', display_name: 'Karim Benali', title: 'Cabinet Benali Expertise', pro_category: 'expert_comptable', location: 'Paris', bio: 'Expert-comptable spécialisé dans l’audit d’acquisition et la reprise de TPE.', website_url: null, linkedin_url: null, photo_url: null, has_pro_account: false,
    // Démo : seulement les choix rapides de l'inscription (domaines, à distance).
    pro_details: { services: ['audit', 'valoriser', 'fiscalite', 'financement'], on_site: true, remote: true } },
  { id: 'demo-pro-3', display_name: 'Maître Sophie Laurent', title: 'Laurent Avocats', pro_category: 'avocat', location: 'Bordeaux', bio: 'Droit des sociétés, protocoles de cession et garanties d’actif et de passif.', website_url: null, linkedin_url: null, photo_url: null, has_pro_account: false }, // Démo : fiche sans informations complémentaires
];

export interface MaSearchFilters {
  sector?: string;
  region?: string;
  priceMin?: number;
  priceMax?: number;
  type?: string;
}

@Injectable({ providedIn: 'root' })
export class MaService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);

  async getListings(filters?: MaSearchFilters): Promise<MaListing[]> {
    if (!this.supabase.isConfigured) {
      return [];
    }

    let query = this.supabase.client
      .from('ma_listings')
      .select(PUBLIC_LISTING_COLUMNS)
      .order('created_at', { ascending: false });

    if (filters?.sector && filters.sector !== 'Tous') {
      query = query.eq('sector', filters.sector);
    }

    if (filters?.region) {
      query = query.ilike('region', `%${filters.region}%`);
    }

    if (filters?.type && filters.type !== 'Tous') {
      query = query.eq('type', filters.type);
    }

    if (typeof filters?.priceMin === 'number') {
      query = query.gte('price_min', filters.priceMin);
    }

    if (typeof filters?.priceMax === 'number') {
      query = query.lte('price_max', filters.priceMax);
    }

    const { data, error } = await query;

    if (error) {
      return [];
    }

    return ((data ?? []) as PublicListingRow[]).map(row => this.mapRowToListing(row));
  }

  async getListingById(id: string): Promise<MaListing | null> {
    const row = await this.fetchListingDetailRow(id);
    return row ? this.mapRowToListing(row) : null;
  }

  // --- Offres « reprise » : vérification des dossiers et annuaire des pros -------------------------

  // Demandes de vérification de l'utilisateur connecté (les plus récentes d'abord).
  async getMyVerificationRequests(): Promise<VerificationRequest[]> {
    if (!this.supabase.isConfigured) {
      return [];
    }

    const { data, error } = await this.supabase.client
      .from('ma_verification_requests')
      .select('id, listing_id, status, evidence, admin_note, created_at, decided_at')
      .order('created_at', { ascending: false });

    return error ? [] : ((data ?? []) as VerificationRequest[]);
  }

  // Admins : demandes en attente, avec le secteur et la région de l'annonce.
  async getPendingVerifications(): Promise<Array<VerificationRequest & { listing?: MaListingData }>> {
    if (!this.supabase.isConfigured) {
      return [];
    }

    const { data, error } = await this.supabase.client
      .from('ma_verification_requests')
      .select('id, listing_id, status, evidence, admin_note, created_at, decided_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    if (error) {
      return [];
    }

    const requests = (data ?? []) as VerificationRequest[];
    return Promise.all(requests.map(async request => ({ ...request, listing: await this.getListingDetail(request.listing_id) })));
  }

  async decideVerification(requestId: string, approve: boolean, note: string): Promise<boolean> {
    const { error } = await this.supabase.client.rpc('decide_listing_verification', {
      p_request_id: requestId,
      p_approve: approve,
      p_note: note.trim() || null,
    });
    return !error;
  }

  async listProDirectory(category?: ProCategory): Promise<ProDirectoryEntry[]> {
    if (!this.supabase.isConfigured) {
      return DEMO_PRO_DIRECTORY.filter(entry => !category || entry.pro_category === category);
    }

    const { data, error } = await this.supabase.client.rpc('list_pro_directory', { p_category: category ?? null });
    return error ? [] : ((data ?? []) as ProDirectoryEntry[]);
  }

  // Fiche d'un professionnel de l'annuaire (/pros/:id) : seulement les pros listés, comme l'annuaire.
  async getProDirectoryEntry(proId: string): Promise<ProDirectoryEntry | null> {
    const entries = await this.listProDirectory();
    return entries.find(entry => entry.id === proId) ?? null;
  }

  // Annonces du vendeur connecté, y compris les champs confidentiels.
  async getMyListings(): Promise<MaListing[]> {
    if (!this.supabase.isConfigured) {
      const uid = this.auth.currentUser()?.uid;
      return this.readLocalListings().filter(row => row.owner_id === uid).map(row => this.mapRowToListing(row));
    }

    const { data, error } = await this.supabase.client.rpc('get_my_ma_listings');

    if (error) {
      return [];
    }

    return ((data ?? []) as SupabaseMaListingRow[]).map(row => this.mapRowToListing(row));
  }

  async getListingCards(): Promise<MaListingData[]> {
    if (!this.supabase.isConfigured) {
      return MA_LISTINGS.map(listing => ({ ...listing, photos: undefined }));
    }

    // Repli sur les colonnes d'avant si une migration (2026-10-26, 2026-12-15b) n'est pas encore passée.
    const rows = (await this.fetchActiveRows(PHOTO_LISTING_COLUMNS))
      ?? (await this.fetchActiveRows(PUBLIC_LISTING_COLUMNS))
      ?? (await this.fetchActiveRows(BASE_LISTING_COLUMNS));

    if (!rows) {
      return [];
    }

    // Couverture des cartes : la première photo publique, en un seul appel pour toutes les annonces.
    const covers = await this.photoUrls(rows.map(row => row.public_photo_paths?.[0] ?? '').filter(Boolean));
    let coverIndex = 0;

    // Annonces en vedette d'abord, puis les plus récentes.
    const listings = rows
      .map(row => {
        const card = this.mapCardRow(row);
        const cover = row.public_photo_paths?.[0] ? covers[coverIndex++] : '';
        return cover ? { ...card, publicPhotos: [cover] } : card;
      })
      .sort((a, b) => Number(b.featured ?? false) - Number(a.featured ?? false));
    return listings.length === 0 && this.auth.isAdmin() ? MA_LISTINGS.map(listing => ({ ...listing, photos: undefined })) : listings;
  }

  async getListingDetail(listingId: string): Promise<MaListingData | undefined> {
    if (!this.supabase.isConfigured) {
      // Mode démo : même règle que Supabase (membre dont le dossier est débloqué, ou admin).
      const allowed = (canBuyMaDossier(this.auth.currentUser()) && ListingAccessService.demoUnlocked(listingId)) || this.auth.isAdmin();
      return allowed ? findMaListingById(listingId) : undefined;
    }

    const row = await this.fetchListingDetailRow(listingId);

    if (!row) {
      return this.auth.isAdmin() ? findMaListingById(listingId) : undefined;
    }

    const [photos, publicPhotos] = await Promise.all([this.photoUrls(row.photo_paths ?? []), this.photoUrls(row.public_photo_paths ?? [])]);
    return { ...this.mapDetailRow(row), photos: photos.filter(Boolean), publicPhotos: publicPhotos.filter(Boolean) };
  }

  // --- Photos du dossier ---------------------------------------------------------------------------------------

  // Réencodage avant l'envoi : plus léger en mode démo, où les photos restent dans le navigateur.
  photoSize(): { maxSide: number; quality: number } {
    return this.supabase.isConfigured ? { maxSide: 1600, quality: 0.82 } : { maxSide: 900, quality: 0.7 };
  }

  // Photos enregistrées d'une annonce de l'utilisateur, pour le formulaire de dépôt.
  async getMyListingPhotos(row: SupabaseMaListingRow): Promise<ListingPhotoSet<ListingPhoto[]>> {
    const load = async (paths: string[]): Promise<ListingPhoto[]> => {
      const urls = await this.photoUrls(paths);
      return paths.map((path, index) => ({ key: path, path, url: urls[index] ?? '' })).filter(photo => photo.url);
    };
    const [publicPhotos, dossier] = await Promise.all([load(row.public_photo_paths ?? []), load(row.photo_paths ?? [])]);
    return { public: publicPhotos, dossier };
  }

  // Envoie les nouvelles photos, enregistre les deux listes dans l'annonce (nouvelle relecture si elles changent) et
  // efface les fichiers qui ne servent plus. Mode démo : les photos sont gardées dans le navigateur.
  async saveListingPhotos(
    listingId: string,
    photos: ListingPhotoSet<ListingPhoto[]>,
    previous: ListingPhotoSet<string[]>,
  ): Promise<ListingPhotoSet<string[]> | null> {
    const kept = { public: photos.public.slice(0, LISTING_PUBLIC_PHOTOS_MAX), dossier: photos.dossier.slice(0, LISTING_PHOTOS_MAX) };
    const changed = (paths: ListingPhotoSet<string[]>): boolean =>
      paths.public.join('|') !== previous.public.join('|') || paths.dossier.join('|') !== previous.dossier.join('|');

    if (!this.supabase.isConfigured) {
      const paths = { public: kept.public.map(photo => photo.path ?? photo.url), dossier: kept.dossier.map(photo => photo.path ?? photo.url) };
      const rows = this.readLocalListings();
      const row = rows.find(entry => entry.id === listingId && entry.owner_id === this.auth.currentUser()?.uid);
      if (!row) {
        return null;
      }
      if (changed(paths)) {
        row.public_photo_paths = paths.public;
        row.photo_paths = paths.dossier;
        row.reviewed_at = null;
        row.updated_at = new Date().toISOString();
      }
      return this.writeLocalListings(rows) ? paths : null;
    }

    const bucket = this.supabase.client.storage.from(PHOTO_BUCKET);
    const upload = async (list: ListingPhoto[]): Promise<string[] | null> => {
      const paths: string[] = [];
      for (const photo of list) {
        if (photo.path) {
          paths.push(photo.path);
          continue;
        }
        if (!photo.blob) {
          continue;
        }
        const path = `${listingId}/${crypto.randomUUID()}.jpg`;
        const { error } = await bucket.upload(path, photo.blob, { contentType: 'image/jpeg', upsert: false });
        if (error) {
          return null;
        }
        paths.push(path);
      }
      return paths;
    };
    const publicPaths = await upload(kept.public);
    const dossierPaths = publicPaths ? await upload(kept.dossier) : null;
    if (!publicPaths || !dossierPaths) {
      return null;
    }
    const paths = { public: publicPaths, dossier: dossierPaths };

    if (changed(paths)) {
      // Sans la migration 2026-12-15b, seules les photos du dossier peuvent être enregistrées.
      const update = paths.public.length || previous.public.length
        ? { photo_paths: paths.dossier, public_photo_paths: paths.public }
        : { photo_paths: paths.dossier };
      const { error } = await this.supabase.client
        .from('ma_listings')
        .update({ ...update, updated_at: new Date().toISOString() })
        .eq('id', listingId);
      if (error) {
        return null;
      }
    }

    await this.removeListingFiles(listingId, [...paths.public, ...paths.dossier]);
    return paths;
  }

  // Admins : photos des annonces de la page de modération, en un appel.
  async getAdminListingPhotos(listingIds: string[]): Promise<Record<string, ListingPhotoSet<string[]>>> {
    if (!this.supabase.isConfigured || listingIds.length === 0) {
      return {};
    }
    const { data, error } = await this.supabase.client.rpc('admin_listing_photo_paths', { p_ids: listingIds });
    if (error || !data) {
      return {};
    }
    const rows = data as Array<{ listing_id: string; photo_paths: string[]; public_photo_paths?: string[] }>;
    const all = rows.flatMap(row => [...(row.public_photo_paths ?? []), ...row.photo_paths]);
    const urls = await this.photoUrls(all);
    const result: Record<string, ListingPhotoSet<string[]>> = {};
    let index = 0;
    for (const row of rows) {
      const publicCount = row.public_photo_paths?.length ?? 0;
      result[row.listing_id] = {
        public: urls.slice(index, index + publicCount).filter(Boolean),
        dossier: urls.slice(index + publicCount, index + publicCount + row.photo_paths.length).filter(Boolean),
      };
      index += publicCount + row.photo_paths.length;
    }
    return result;
  }

  // Suppression du compte : photos des annonces qui seront effacées (celles débloquées par un repreneur restent).
  async removePhotosBeforeAccountDeletion(): Promise<void> {
    if (!this.supabase.isConfigured) {
      return;
    }
    const { data, error } = await this.supabase.client.rpc('my_deletable_listing_ids');
    if (error || !data) {
      return;
    }
    for (const listingId of data as string[]) {
      await this.removeListingFiles(listingId, []);
    }
  }

  // Adresses affichables, dans l'ordre ; '' pour une photo illisible. Mode démo : les adresses sont déjà utilisables.
  private async photoUrls(paths: string[]): Promise<string[]> {
    if (paths.length === 0) {
      return [];
    }
    if (!this.supabase.isConfigured) {
      return paths;
    }
    const { data, error } = await this.supabase.client.storage.from(PHOTO_BUCKET).createSignedUrls(paths, PHOTO_URL_SECONDS);
    if (error || !data) {
      return paths.map(() => '');
    }
    return paths.map(path => data.find(entry => entry.path === path)?.signedUrl ?? '');
  }

  // Efface les fichiers du dossier de l'annonce qui ne sont pas dans keep ; un échec n'empêche pas l'action en cours.
  private async removeListingFiles(listingId: string, keep: string[]): Promise<void> {
    const bucket = this.supabase.client.storage.from(PHOTO_BUCKET);
    const { data, error } = await bucket.list(listingId, { limit: 100 });
    if (error || !data) {
      return;
    }
    const unused = data.map(file => `${listingId}/${file.name}`).filter(path => !keep.includes(path));
    if (unused.length > 0) {
      const { error: removeError } = await bucket.remove(unused);
      if (removeError) {
        console.warn('Photos d’annonce non supprimées :', removeError.message);
      }
    }
  }

  // Partie anonymisée d'une annonce, lisible par tous (y compris les visiteurs).
  async getPublicListing(listingId: string): Promise<MaListingData | undefined> {
    if (!this.supabase.isConfigured) {
      const listing = findMaListingById(listingId);
      return listing ? { ...listing, description: listing.summary, reason: '', highlights: [], ownerId: undefined, contactInfo: undefined, photos: undefined } : undefined;
    }

    const rows = (await this.fetchActiveRows(PHOTO_LISTING_COLUMNS, listingId))
      ?? (await this.fetchActiveRows(PUBLIC_LISTING_COLUMNS, listingId))
      ?? (await this.fetchActiveRows(BASE_LISTING_COLUMNS, listingId));
    if (!rows?.[0]) {
      return undefined;
    }
    const publicPhotos = (await this.photoUrls(rows[0].public_photo_paths ?? [])).filter(Boolean);
    return { ...this.mapCardRow(rows[0]), publicPhotos };
  }

  // Annonces actives (colonnes anonymisées), toutes ou une seule ; null si la requête échoue.
  private async fetchActiveRows(columns: string, listingId?: string): Promise<PublicListingRow[] | null> {
    let query = this.supabase.client.from('ma_listings').select(columns).eq('status', 'active');

    if (listingId) {
      query = query.eq('id', listingId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    return error ? null : ((data ?? []) as unknown as PublicListingRow[]);
  }

  // Le serveur ne renvoie le dossier qu'à un acheteur avec accès M&A, au propriétaire ou à un admin.
  private async fetchListingDetailRow(listingId: string): Promise<SupabaseMaListingRow | null> {
    if (!this.supabase.isConfigured) {
      return null;
    }

    const { data, error } = await this.supabase.client
      .rpc('get_ma_listing_detail', { listing_id: listingId })
      .maybeSingle();

    return error || !data ? null : (data as SupabaseMaListingRow);
  }

  // Annonce complète de son propriétaire, pour la modifier (get_my_ma_listings renvoie toutes les colonnes).
  async getMyListingRow(listingId: string): Promise<SupabaseMaListingRow | null> {
    if (!this.supabase.isConfigured) {
      const uid = this.auth.currentUser()?.uid;
      return this.readLocalListings().find(row => row.id === listingId && row.owner_id === uid) ?? null;
    }

    const { data, error } = await this.supabase.client.rpc('get_my_ma_listings');
    const rows = error ? [] : ((data ?? []) as SupabaseMaListingRow[]);
    return rows.find(row => row.id === listingId) ?? null;
  }

  // Modification par le propriétaire : l'annonce repasse en relecture (trigger enforce_ma_listing_moderation).
  // status « active » : envoi d'un brouillon ou renvoi après corrections (nouvelle relecture).
  async updateListing(listingId: string, data: ListingPayload, status?: 'active'): Promise<boolean> {
    const fields = this.listingFields(data);

    if (!this.supabase.isConfigured) {
      const rows = this.readLocalListings();
      const row = rows.find(entry => entry.id === listingId && entry.owner_id === this.auth.currentUser()?.uid);
      if (!row || row.status === 'refused') {
        return false;
      }
      Object.assign(row, fields, { updated_at: new Date().toISOString(), reviewed_at: null });
      if (status === 'active' && (row.status === 'draft' || row.status === 'changes_requested')) {
        row.status = 'active';
        row.submitted_at = new Date().toISOString();
      }
      this.writeLocalListings(rows);
      return true;
    }

    const { error } = await this.supabase.client
      .from('ma_listings')
      .update({ ...fields, ...(status ? { status } : {}), updated_at: new Date().toISOString() })
      .eq('id', listingId);

    return !error;
  }

  // Nouvelle annonce : brouillon privé (champs libres) ou envoi direct en relecture.
  async createListing(data: ListingPayload & { ownerId: string; status: 'draft' | 'active' }): Promise<string> {
    // Id généré côté client : l'insert ne relit pas la ligne, dont les colonnes confidentielles ne sont pas lisibles.
    const id = crypto.randomUUID();
    const insert: SupabaseMaListingInsert = { id, owner_id: data.ownerId, status: data.status, ...this.listingFields(data) };

    if (!this.supabase.isConfigured) {
      const now = new Date().toISOString();
      const rows = this.readLocalListings();
      rows.unshift({
        ...(insert as SupabaseMaListingRow),
        owner_id: data.ownerId,
        status: data.status,
        created_at: now,
        updated_at: now,
        reviewed_at: null,
        moderation_note: null,
        submitted_at: data.status === 'active' ? now : null,
      });
      this.writeLocalListings(rows);
      return id;
    }

    const { error } = await this.supabase.client.from('ma_listings').insert(insert);
    return error ? '' : id;
  }

  // Brouillon supprimé par son auteur ; une annonce déjà débloquée par un repreneur se retire, elle ne se supprime pas.
  // Le cédant retire son annonce (envoyée ou publiée) ou la remet en ligne. Elle revient dans l'état où elle était :
  // publiée si elle a été relue et pas modifiée depuis, sinon en relecture. Les repreneurs qui ont débloqué le dossier
  // le gardent dans tous les cas.
  async setListingWithdrawn(listingId: string, withdrawn: boolean): Promise<{ success: boolean; message: string }> {
    const from = withdrawn ? 'active' : 'withdrawn';
    const to = withdrawn ? 'withdrawn' : 'active';
    const done = withdrawn
      ? 'Annonce retirée : elle n’est plus visible des repreneurs'
      : 'Annonce remise en ligne';
    if (!this.supabase.isConfigured) {
      const rows = this.readLocalListings();
      const row = rows.find(entry => entry.id === listingId && entry.owner_id === this.auth.currentUser()?.uid);
      if (!row || row.status !== from) {
        return { success: false, message: 'Cette annonce ne peut pas changer d’état pour le moment.' };
      }
      row.status = to;
      row.updated_at = new Date().toISOString();
      this.writeLocalListings(rows);
      return { success: true, message: done };
    }
    const { data, error } = await this.supabase.client
      .from('ma_listings')
      .update({ status: to, updated_at: new Date().toISOString() })
      .eq('id', listingId)
      .eq('status', from)
      .select('id');
    if (error || !data?.length) {
      return { success: false, message: 'Cette annonce ne peut pas changer d’état pour le moment.' };
    }
    return { success: true, message: done };
  }

  async deleteListing(listingId: string): Promise<{ success: boolean; message: string }> {
    if (!this.supabase.isConfigured) {
      this.writeLocalListings(this.readLocalListings().filter(row => row.id !== listingId));
      return { success: true, message: 'Brouillon supprimé' };
    }
    // Brouillon : jamais débloqué, ses photos partent avec lui (avant, tant que l'annonce rattache les fichiers au cédant).
    await this.removeListingFiles(listingId, []);
    const { error } = await this.supabase.client.from('ma_listings').delete().eq('id', listingId);
    if (error) {
      return {
        success: false,
        message: error.message.includes('ANNONCE_DEBLOQUEE')
          ? 'Des repreneurs ont déjà ouvert ce dossier : retirez l’annonce au lieu de la supprimer.'
          : 'Impossible de supprimer cette annonce pour le moment.',
      };
    }
    return { success: true, message: 'Brouillon supprimé' };
  }

  private listingFields(data: ListingPayload): Omit<SupabaseMaListingInsert, 'id' | 'owner_id' | 'status'> {
    return {
      sector: data.sector,
      region: data.region,
      type: data.type,
      revenue: data.revenue,
      margin: data.margin,
      age: data.age,
      price_min: data.priceMin,
      price_max: data.priceMax,
      public_summary: (data.publicSummary ?? data.description).slice(0, 220),
      public_title: data.publicTitle?.trim().slice(0, 80) || null,
      sale_reason: data.saleReason,
      confidential_description: data.description,
      contact_info: data.contactInfo,
      revenue_year: data.enrichment?.revenueYear ?? null,
      revenue_history: data.enrichment?.revenueHistory ?? [],
      included_assets: data.enrichment?.includedAssets ?? [],
      monthly_visitors: data.enrichment?.monthlyVisitors ?? null,
      acquisition_channels: data.enrichment?.acquisitionChannels ?? [],
      team_size: data.enrichment?.teamSize ?? null,
      owner_hours_per_week: data.enrichment?.ownerHoursPerWeek ?? null,
      growth_notes: data.enrichment?.growthNotes || null,
      ...(data.ndaOptions ? { nda_options: ndaOptionsToRow(data.ndaOptions) } : {}),
    };
  }

  // Mode démo : annonces du membre gardées dans le navigateur (brouillons compris).
  private readLocalListings(): Array<SupabaseMaListingRow & { owner_id: string }> {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_MY_LISTINGS_KEY) ?? '[]') as Array<SupabaseMaListingRow & { owner_id: string }>;
    } catch {
      return [];
    }
  }

  // false si le navigateur manque de place (photos du mode démo).
  private writeLocalListings(rows: Array<SupabaseMaListingRow & { owner_id: string }>): boolean {
    try {
      localStorage.setItem(LOCAL_MY_LISTINGS_KEY, JSON.stringify(rows));
      return true;
    } catch {
      return false;
    }
  }

  // Mode démo : brouillon créé à l'inscription d'un cédant (en base, route_signup_ma_fields s'en charge).
  createLocalSignupDraft(ownerId: string, sector: string, region: string, budget: string): void {
    if (this.supabase.isConfigured || !(sector.trim() || region.trim() || budget.trim())) {
      return;
    }
    void this.createListing({
      ownerId, status: 'draft', sector: sector.trim(), region: region.trim(), type: 'cession',
      revenue: 0, margin: 0, age: 0, priceMin: 0, priceMax: 0, saleReason: '', publicSummary: '',
      description: budget.trim() ? `Ordre de grandeur indiqué à l'inscription : ${budget.trim()}` : '', contactInfo: '',
    });
  }

  private mapRowToListing(row: PublicListingRow & Partial<SupabaseMaListingRow>): MaListing {
    return {
      id: row.id,
      ownerId: row.owner_id ?? '',
      sector: row.sector,
      region: row.region,
      type: row.type,
      revenue: row.revenue ?? 0,
      margin: row.margin ?? 0,
      age: row.age ?? 0,
      priceMin: row.price_min ?? 0,
      priceMax: row.price_max ?? 0,
      saleReason: row.sale_reason ?? '',
      description: row.confidential_description ?? row.public_summary,
      contactInfo: row.contact_info ?? '',
      status: row.status,
      createdAt: Timestamp.fromDate(new Date(row.created_at)),
      featuredUntil: row.featured_until ?? undefined,
      verified: row.verified ?? false,
      title: (row.public_title ?? '').trim() || [row.sector, row.region].filter(value => value?.trim()).join(', ') || 'Annonce sans titre',
      reviewedAt: row.reviewed_at ?? null,
      moderationNote: row.moderation_note ?? null,
      hasFinancials: (row.revenue ?? 0) > 0 && row.margin !== null && row.margin !== undefined,
      hasDossier: !!row.confidential_description?.trim() && !!row.contact_info?.trim(),
      ndaOptions: parseNdaOptions(row.nda_options),
    };
  }

  private mapCardRow(row: Partial<SupabaseMaListingRow> & Pick<SupabaseMaListingRow, 'id' | 'sector' | 'region' | 'type' | 'public_summary'>): MaListingData {
    return {
      id: row.id,
      sector: row.sector,
      region: row.region,
      type: this.listingTypeLabel(row.type),
      revenue: this.formatMoney(row.revenue ?? null),
      margin: row.margin === null || row.margin === undefined ? 'À préciser' : `${row.margin} %`,
      age: row.age === null || row.age === undefined ? 'À préciser' : `${row.age} ans`,
      reason: 'Réservé au dossier complet',
      priceMin: this.formatMoney(row.price_min ?? null),
      priceMax: this.formatMoney(row.price_max ?? null),
      summary: row.public_summary,
      title: row.public_title || undefined,
      description: row.public_summary,
      highlights: [],
      featured: !!row.featured_until && new Date(row.featured_until).getTime() > Date.now(),
      verified: row.verified ?? false,
      isNew: !!row.created_at && Date.now() - new Date(row.created_at).getTime() < EARLY_ACCESS_MS,
      revenueValue: row.revenue ?? null,
      marginValue: row.margin ?? null,
      ageValue: row.age ?? null,
      priceMinValue: row.price_min ?? null,
      priceMaxValue: row.price_max ?? null,
      publishedAt: row.created_at ?? undefined,
      revenueYear: row.revenue_year ?? null,
      revenueHistory: row.revenue_history ?? [],
      includedAssets: row.included_assets ?? [],
      monthlyVisitors: row.monthly_visitors ?? null,
      acquisitionChannels: row.acquisition_channels ?? [],
      teamSize: row.team_size ?? null,
      ownerHoursPerWeek: row.owner_hours_per_week ?? null,
      ndaOptions: parseNdaOptions(row.nda_options),
    };
  }

  private mapDetailRow(row: SupabaseMaListingRow): MaListingData {
    return {
      ...this.mapCardRow(row),
      reason: row.sale_reason ?? 'Raison communiquée après qualification.',
      description: row.confidential_description ?? row.public_summary,
      ownerId: row.owner_id ?? '',
      contactInfo: row.contact_info ?? undefined,
      growthNotes: row.growth_notes ?? undefined,
      listingStatus: row.status,
      isPublished: row.status === 'active' && !!row.reviewed_at,
    };
  }

  private listingTypeLabel(value: string): string {
    switch (value) {
      case 'fonds_commerce':
        return 'Fonds de commerce';
      case 'parts_sociales':
        return 'Parts sociales';
      default:
        return 'Cession';
    }
  }

  private formatMoney(value: number | null): string {
    if (value === null) {
      return 'À préciser';
    }

    if (value >= 1_000_000) {
      return `${(value / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M€`;
    }

    return `${Math.round(value / 1_000).toLocaleString('fr-FR')} k€`;
  }
}
