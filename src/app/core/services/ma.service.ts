import { ProDetailsRow } from '../config/pro-details';
import { Injectable, inject } from '@angular/core';
import { MA_LISTINGS, MaListingData, findMaListingById } from '../data/mock-platform.data';
import { NdaOptions, ndaOptionsToRow, parseNdaOptions } from '../legal/nda';
import { VerifiedCheck, parseVerifiedChecks } from '../ma/listing-options';
import { ActivityKind, SectorMetrics, guessActivityKind, isActivityKind, parseSectorMetrics } from '../ma/activity-kinds';
import { isConfidentialityMode } from '../ma/confidentiality';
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
// Points contrôlés et date du contrôle (2026-12-15d-verification-explicite.sql), puis type d'activité et
// indicateurs propres (2026-12-15e-indicateurs-secteur.sql).
const VERIFIED_LISTING_COLUMNS = `${PUBLIC_LISTING_COLUMNS}, verified_at, verified_checks`;
const SECTOR_LISTING_COLUMNS = `${VERIFIED_LISTING_COLUMNS}, activity_kind, sector_metrics`;
// Dossier standard ou renforcé (2026-12-20-dossiers-renforces-delais-credit.sql).
const MODE_LISTING_COLUMNS = `${SECTOR_LISTING_COLUMNS}, confidentiality_mode`;
// Photo publique de l'annonce (2026-12-20b-photo-annonce.sql).
const COVER_LISTING_COLUMNS = `${MODE_LISTING_COLUMNS}, cover_photo_url`;
// Date de disponibilité confirmée, lisible de tous (2026-12-21-suivi-prive-disponibilite.sql).
const AVAILABILITY_LISTING_COLUMNS = `${COVER_LISTING_COLUMNS}, availability_confirmed_at`;
// Du plus complet au plus ancien : repli si une migration n'est pas encore passée.
const LISTING_COLUMN_SETS = [AVAILABILITY_LISTING_COLUMNS, COVER_LISTING_COLUMNS, MODE_LISTING_COLUMNS, SECTOR_LISTING_COLUMNS, VERIFIED_LISTING_COLUMNS, PUBLIC_LISTING_COLUMNS, BASE_LISTING_COLUMNS];

const EARLY_ACCESS_MS = 48 * 3600 * 1000;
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
  activityKind?: ActivityKind;
  sectorMetrics?: SectorMetrics;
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
  // Nouvelle demande gratuite après un refus (2026-12-15c-verification-nouvel-essai.sql).
  free_retry?: boolean;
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
  { id: 'demo-pro-1', display_name: 'Claire Dubois', title: 'Transmission Conseil', pro_category: 'cabinet_cession', location: 'Rhône (69)', bio: 'Accompagnement de cessions de TPE et PME, de la valorisation à la signature', website_url: 'https://exemple.fr', linkedin_url: 'https://www.linkedin.com/', photo_url: null, has_pro_account: true,
    pro_details: { tagline: 'Conseil en cession et reprise de TPE et PME', services: ['preparer_cession', 'valoriser', 'rechercher_repreneur', 'negociation'], client_types: ['tpe', 'pme', 'cession', 'reprise'], coverage: 'national', on_site: true, remote: true } },
  { id: 'demo-pro-2', display_name: 'Karim Benali', title: 'Cabinet Benali Expertise', pro_category: 'expert_comptable', location: 'Paris (75)', bio: 'Expert-comptable spécialisé dans l’audit d’acquisition et la reprise de TPE', website_url: null, linkedin_url: null, photo_url: null, has_pro_account: false,
    // Démo : seulement les choix rapides de l'inscription (domaines, à distance).
    pro_details: { services: ['audit', 'valoriser', 'fiscalite', 'financement'], on_site: true, remote: true } },
  { id: 'demo-pro-3', display_name: 'Maître Sophie Laurent', title: 'Laurent Avocats', pro_category: 'avocat', location: 'Gironde (33)', bio: 'Droit des sociétés, protocoles de cession et garanties d’actif et de passif', website_url: null, linkedin_url: null, photo_url: null, has_pro_account: false }, // Démo : fiche sans informations complémentaires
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

    const columns = 'id, listing_id, status, evidence, admin_note, created_at, decided_at';
    const read = (select: string) => this.supabase.client
      .from('ma_verification_requests')
      .select(select)
      .order('created_at', { ascending: false });
    // free_retry vient de 2026-12-15c ; sans elle, on lit les demandes sans le nouvel essai.
    let { data, error } = await read(columns + ', free_retry');
    if (error) {
      ({ data, error } = await read(columns));
    }

    return error ? [] : ((data ?? []) as unknown as VerificationRequest[]);
  }

  // Après un refus : une nouvelle demande gratuite avec des justificatifs corrigés (une fois par paiement).
  async resubmitVerification(listingId: string, evidence: string): Promise<{ success: boolean; message: string }> {
    if (!this.supabase.isConfigured) {
      return { success: true, message: 'Nouvelle demande envoyée (mode démo)' };
    }

    const { error } = await this.supabase.client.rpc('resubmit_listing_verification', { p_listing_id: listingId, p_evidence: evidence });
    if (!error) {
      return { success: true, message: 'Nouvelle demande envoyée : un membre de l’équipe examine vos justificatifs' };
    }
    return {
      success: false,
      message: error.message.includes('NOUVEL_ESSAI_INDISPONIBLE')
        ? 'Le nouvel essai gratuit a déjà été utilisé pour cette annonce'
        : 'Impossible d’envoyer la demande pour le moment',
    };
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

  async decideVerification(requestId: string, approve: boolean, note: string, checks: VerifiedCheck[]): Promise<boolean> {
    const { error } = await this.supabase.client.rpc('decide_listing_verification', {
      p_request_id: requestId,
      p_approve: approve,
      p_note: note.trim() || null,
      p_checks: approve ? checks : null,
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
      return MA_LISTINGS;
    }

    // Repli sur les colonnes d'avant si la migration 2026-10-26 n'est pas encore passée.
    const rows = await this.fetchActiveRowsWithFallback();

    if (!rows) {
      return [];
    }

    // Annonces en vedette d'abord, puis les plus récentes.
    const listings = rows
      .map(row => this.mapCardRow(row))
      .sort((a, b) => Number(b.featured ?? false) - Number(a.featured ?? false));
    return listings.length === 0 && this.auth.isAdmin() ? MA_LISTINGS : listings;
  }

  async getListingDetail(listingId: string): Promise<MaListingData | undefined> {
    if (!this.supabase.isConfigured) {
      // Mode démo : même règle que Supabase (membre dont le dossier est débloqué, propriétaire ou admin).
      // Propriétaire compris, comme get_ma_listing_detail.
      const uid = this.auth.currentUser()?.uid;
      const own = uid ? this.readLocalListings().find(row => row.id === listingId && row.owner_id === uid) : undefined;
      if (own) {
        return this.mapDetailRow(own);
      }
      const isOwner = !!uid && findMaListingById(listingId)?.ownerId === uid;
      const allowed = (canBuyMaDossier(this.auth.currentUser()) && ListingAccessService.demoUnlocked(listingId)) || this.auth.isAdmin() || isOwner;
      return allowed ? findMaListingById(listingId) : undefined;
    }

    const row = await this.fetchListingDetailRow(listingId);

    if (!row) {
      return this.auth.isAdmin() ? findMaListingById(listingId) : undefined;
    }

    return this.mapDetailRow(row);
  }

  // Partie anonymisée d'une annonce, lisible par tous (y compris les visiteurs).
  async getPublicListing(listingId: string): Promise<MaListingData | undefined> {
    if (!this.supabase.isConfigured) {
      const listing = findMaListingById(listingId);
      // Mode démo : disponibilité confirmée il y a quelques jours.
      return listing ? { ...listing, description: listing.summary, reason: '', highlights: [], ownerId: undefined, contactInfo: undefined, availabilityConfirmedAt: listing.availabilityConfirmedAt ?? new Date(Date.now() - 6 * 86400000).toISOString() } : undefined;
    }

    const rows = await this.fetchActiveRowsWithFallback(listingId);
    return rows?.[0] ? this.mapCardRow(rows[0]) : undefined;
  }

  // Annonces actives (colonnes anonymisées), toutes ou une seule ; null si la requête échoue.
  private async fetchActiveRowsWithFallback(listingId?: string): Promise<PublicListingRow[] | null> {
    for (const columns of LISTING_COLUMN_SETS) {
      const rows = await this.fetchActiveRows(columns, listingId);
      if (rows) {
        return rows;
      }
    }
    return null;
  }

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

    const update = async (values: typeof fields) => this.supabase.client
      .from('ma_listings')
      .update({ ...values, ...(status ? { status } : {}), updated_at: new Date().toISOString() })
      .eq('id', listingId);
    let { error } = await update(fields);

    // Repli tant que 2026-12-20b (photo), 2026-12-20 (mode de confidentialité) puis 2026-12-15e (indicateurs) ne sont pas passées.
    for (const fallback of this.fieldFallbacks(fields)) {
      if (!error) {
        break;
      }
      ({ error } = await update(fallback));
    }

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
        availability_confirmed_at: now,
      });
      this.writeLocalListings(rows);
      return id;
    }

    let { error } = await this.supabase.client.from('ma_listings').insert(insert);

    // Repli tant que 2026-12-20b (photo), 2026-12-20 (mode de confidentialité) puis 2026-12-15e (indicateurs) ne sont pas passées.
    for (const fallback of this.fieldFallbacks(insert)) {
      if (!error) {
        break;
      }
      ({ error } = await this.supabase.client.from('ma_listings').insert(fallback));
    }

    return error ? '' : id;
  }

  /**
   * Envoie la photo de l'annonce (bucket public listing-covers, dossier <id du cédant>/, 2026-12-20b-photo-annonce.sql).
   * La photo arrive déjà réencodée (sans les métadonnées du fichier d'origine). En démo, elle reste en data URL.
   * Renvoie null en cas d'échec.
   */
  async uploadCover(ownerId: string, dataUrl: string): Promise<string | null> {
    if (!this.supabase.isConfigured) {
      return dataUrl;
    }
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const filePath = `${ownerId}/photo-${Date.now()}.jpg`;
      const bucket = this.supabase.client.storage.from('listing-covers');
      const { error } = await bucket.upload(filePath, blob, { contentType: 'image/jpeg', upsert: false });
      return error ? null : bucket.getPublicUrl(filePath).data.publicUrl;
    } catch {
      return null;
    }
  }

  // Efface les photos du cédant qu'aucune de ses annonces n'utilise plus (un échec n'empêche rien).
  async removeUnusedCovers(ownerId: string): Promise<void> {
    if (!this.supabase.isConfigured) {
      return;
    }
    try {
      const bucket = this.supabase.client.storage.from('listing-covers');
      const [{ data: files }, { data: rows, error }] = await Promise.all([
        bucket.list(ownerId, { limit: 100 }),
        this.supabase.client.rpc('get_my_ma_listings'),
      ]);
      if (error || !files?.length) {
        return;
      }
      const used = new Set(((rows ?? []) as SupabaseMaListingRow[]).map(row => row.cover_photo_url ?? '').filter(Boolean));
      const unused = files
        .map(file => `${ownerId}/${file.name}`)
        .filter(path => ![...used].some(url => url.endsWith(`/listing-covers/${path}`)));
      if (unused.length > 0) {
        await bucket.remove(unused);
      }
    } catch {
      // Nettoyage seulement : rien à signaler.
    }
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
      if (to === 'active') {
        row.availability_confirmed_at = row.updated_at;
        row.availability_suspended_at = null;
      }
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

  // Disponibilité confirmée (tous les 30 jours) ou annonce réactivée après un retrait automatique.
  async confirmAvailability(listingId: string): Promise<{ success: boolean; message: string }> {
    const messages: Record<string, string> = {
      confirmed: 'Disponibilité confirmée pour 30 jours',
      reactivated: 'Disponibilité confirmée : votre annonce est de nouveau en ligne',
      review: 'Disponibilité confirmée : votre annonce modifiée repasse en relecture avant d’être remise en ligne',
    };
    if (!this.supabase.isConfigured) {
      const rows = this.readLocalListings();
      const row = rows.find(entry => entry.id === listingId && entry.owner_id === this.auth.currentUser()?.uid);
      if (!row || !(row.status === 'active' || (row.status === 'withdrawn' && row.availability_suspended_at))) {
        return { success: false, message: 'Cette annonce n’attend pas de confirmation.' };
      }
      const outcome = row.status === 'active' ? 'confirmed' : row.reviewed_at ? 'reactivated' : 'review';
      row.status = 'active';
      row.availability_confirmed_at = new Date().toISOString();
      row.availability_reminded_at = null;
      row.availability_suspended_at = null;
      this.writeLocalListings(rows);
      return { success: true, message: messages[outcome] };
    }
    const { data, error } = await this.supabase.client.rpc('confirm_listing_availability', { p_listing_id: listingId });
    return error
      ? { success: false, message: 'Impossible de confirmer la disponibilité pour le moment.' }
      : { success: true, message: messages[String(data)] ?? messages['confirmed'] };
  }

  // « J'ai vendu » sans témoignage : une annonce en ligne ou retirée passe en « vendue » (règle Supabase :
  // enforce_ma_listing_moderation laisse le propriétaire poser ce statut, sauf sur un brouillon ou une annonce refusée).
  async markListingSold(listingId: string): Promise<{ success: boolean; message: string }> {
    const done = 'Vente déclarée : l’annonce n’apparaît plus dans les résultats. Les repreneurs qui ont débloqué le dossier le gardent';
    const refused = 'Cette annonce ne peut pas être déclarée vendue pour le moment.';
    if (!this.supabase.isConfigured) {
      const rows = this.readLocalListings();
      const row = rows.find(entry => entry.id === listingId && entry.owner_id === this.auth.currentUser()?.uid);
      if (!row || !['active', 'withdrawn'].includes(row.status)) {
        return { success: false, message: refused };
      }
      row.status = 'sold';
      row.updated_at = new Date().toISOString();
      this.writeLocalListings(rows);
      return { success: true, message: done };
    }
    const { data, error } = await this.supabase.client
      .from('ma_listings')
      .update({ status: 'sold', updated_at: new Date().toISOString() })
      .eq('id', listingId)
      .in('status', ['active', 'withdrawn'])
      .select('id');
    return error || !data?.length ? { success: false, message: refused } : { success: true, message: done };
  }

  async deleteListing(listingId: string): Promise<{ success: boolean; message: string }> {
    if (!this.supabase.isConfigured) {
      this.writeLocalListings(this.readLocalListings().filter(row => row.id !== listingId));
      return { success: true, message: 'Brouillon supprimé' };
    }
    // Lignes supprimées relues : une suppression ignorée par les règles d'accès ne renvoie pas d'erreur.
    const { data, error } = await this.supabase.client.from('ma_listings').delete().eq('id', listingId).select('id');
    if (error || !data?.length) {
      return {
        success: false,
        message: error?.message.includes('ANNONCE_DEBLOQUEE')
          ? 'Des repreneurs ont déjà ouvert ce dossier : retirez l’annonce au lieu de la supprimer.'
          : 'Impossible de supprimer cette annonce pour le moment.',
      };
    }
    return { success: true, message: 'Brouillon supprimé' };
  }

  // Versions de plus en plus anciennes des champs envoyés, sans ceux des migrations récentes.
  private fieldFallbacks<T extends { cover_photo_url?: string | null; confidentiality_mode?: string | null; activity_kind?: string | null; sector_metrics?: Record<string, unknown> }>(fields: T): T[] {
    const withoutCover = this.withoutCoverField(fields);
    const withoutMode = this.withoutModeField(withoutCover);
    return [withoutCover, withoutMode, this.withoutSectorFields(withoutMode)];
  }

  private withoutCoverField<T extends { cover_photo_url?: string | null }>(fields: T): T {
    const { cover_photo_url: _cover, ...rest } = fields;
    return rest as T;
  }

  private withoutModeField<T extends { confidentiality_mode?: string | null }>(fields: T): T {
    const { confidentiality_mode: _mode, ...rest } = fields;
    return rest as T;
  }

  private withoutSectorFields<T extends { activity_kind?: string | null; sector_metrics?: Record<string, unknown> }>(fields: T): T {
    const { activity_kind: _kind, sector_metrics: _metrics, ...rest } = fields;
    return rest as T;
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
      // Envoyés seulement s'ils sont choisis (la migration 2026-12-15e doit être passée).
      ...(data.enrichment?.activityKind
        ? { activity_kind: data.enrichment.activityKind, sector_metrics: data.enrichment.sectorMetrics ?? {} }
        : {}),
      ...(data.ndaOptions ? { nda_options: ndaOptionsToRow(data.ndaOptions) } : {}),
      ...(data.confidentialityMode ? { confidentiality_mode: data.confidentialityMode } : {}),
      // Envoyée seulement si elle a été touchée (undefined = inchangée ; null = retirée).
      ...(data.coverPhotoUrl !== undefined ? { cover_photo_url: data.coverPhotoUrl } : {}),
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

  private writeLocalListings(rows: Array<SupabaseMaListingRow & { owner_id: string }>): void {
    localStorage.setItem(LOCAL_MY_LISTINGS_KEY, JSON.stringify(rows));
  }

  // Mode démo : brouillon créé à l'inscription d'un cédant (en base, route_signup_ma_fields s'en charge).
  // Renvoie true si un brouillon a été créé (le menu ajoute alors « Mes entreprises »).
  async createLocalSignupDraft(ownerId: string, sector: string, region: string, budget: string): Promise<boolean> {
    if (this.supabase.isConfigured || !(sector.trim() || region.trim() || budget.trim())) {
      return false;
    }
    await this.createListing({
      ownerId, status: 'draft', sector: sector.trim(), region: region.trim(), type: 'cession',
      revenue: 0, margin: 0, age: 0, priceMin: 0, priceMax: 0, saleReason: '', publicSummary: '',
      description: budget.trim() ? `Ordre de grandeur indiqué à l'inscription : ${budget.trim()}` : '', contactInfo: '',
    });
    return true;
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
      createdAt: new Date(row.created_at),
      featuredUntil: row.featured_until ?? undefined,
      verified: row.verified ?? false,
      title: (row.public_title ?? '').trim() || [row.sector, row.region].filter(value => value?.trim()).join(', ') || 'Annonce sans titre',
      reviewedAt: row.reviewed_at ?? null,
      moderationNote: row.moderation_note ?? null,
      hasFinancials: (row.revenue ?? 0) > 0 && row.margin !== null && row.margin !== undefined,
      hasDossier: !!row.confidential_description?.trim() && !!row.contact_info?.trim(),
      ndaOptions: parseNdaOptions(row.nda_options),
      confidentialityMode: isConfidentialityMode(row.confidentiality_mode) ? row.confidentiality_mode : 'standard',
      coverPhotoUrl: row.cover_photo_url ?? null,
      availabilityConfirmedAt: row.availability_confirmed_at ?? null,
      availabilitySuspendedAt: row.availability_suspended_at ?? null,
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
      verifiedAt: row.verified_at ?? null,
      verifiedChecks: parseVerifiedChecks(row.verified_checks),
      isNew: !!row.created_at && Date.now() - new Date(row.created_at).getTime() < EARLY_ACCESS_MS,
      revenueValue: row.revenue ?? null,
      marginValue: row.margin ?? null,
      ageValue: row.age ?? null,
      priceMinValue: row.price_min ?? null,
      priceMaxValue: row.price_max ?? null,
      publishedAt: row.created_at ?? undefined,
      revenueYear: row.revenue_year ?? null,
      activityKind: isActivityKind(row.activity_kind) ? row.activity_kind : guessActivityKind(row.sector),
      sectorMetrics: parseSectorMetrics(row.sector_metrics),
      revenueHistory: row.revenue_history ?? [],
      includedAssets: row.included_assets ?? [],
      monthlyVisitors: row.monthly_visitors ?? null,
      acquisitionChannels: row.acquisition_channels ?? [],
      teamSize: row.team_size ?? null,
      ownerHoursPerWeek: row.owner_hours_per_week ?? null,
      ndaOptions: parseNdaOptions(row.nda_options),
      confidentialityMode: isConfidentialityMode(row.confidentiality_mode) ? row.confidentiality_mode : 'standard',
      coverPhotoUrl: row.cover_photo_url ?? null,
      availabilityConfirmedAt: row.availability_confirmed_at ?? null,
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
