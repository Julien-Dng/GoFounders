import { Injectable, inject } from '@angular/core';
import { MA_NDA_VERSION } from '../legal/nda';
import { MaListingData, findMaListingById } from '../data/mock-platform.data';
import { SupabaseService } from './supabase.service';

// Demandes d'accès aux dossiers et relecture des annonces (supabase/2026-10-28-lancement.sql).
export type AccessRequestStatus = 'pending' | 'approved' | 'refused';

export interface MyAccessRequest {
  status: AccessRequestStatus;
  created_at: string;
  decided_at: string | null;
  // Mise en relation payée (dossier et contact débloqués) : supabase/2026-11-05b-mise-en-relation.sql.
  unlocked: boolean;
}

export interface ReceivedAccessRequest {
  id: string;
  listing_id: string;
  listing_label: string;
  buyer_id: string | null;
  buyer_name: string | null;
  buyer_title: string | null;
  buyer_location: string | null;
  buyer_budget: string | null;
  buyer_sector: string | null;
  buyer_verified: boolean;
  message: string | null;
  status: AccessRequestStatus;
  nda_accepted_at: string;
  created_at: string;
  decided_at: string | null;
  unlocked: boolean;
}

export interface AccessResult {
  success: boolean;
  message: string;
  status?: AccessRequestStatus;
}

// Demande préalable des dossiers renforcés (2026-12-20-dossiers-renforces-delais-credit.sql).
export type InquiryStatus = 'pending' | 'approved' | 'refused' | 'expired' | 'obsolete' | 'paid';

export interface MyInquiry {
  id: string;
  status: InquiryStatus;
  created_at: string;
  deadline_at: string;
  decided_at: string | null;
}

export interface ReceivedInquiry {
  id: string;
  listing_id: string;
  listing_label: string;
  buyer_name: string;
  buyer_location: string | null;
  buyer_bio: string | null;
  budget: string;
  project: string;
  created_at: string;
  deadline_at: string;
  reminded_at: string | null;
}

// Réponse du cédant et crédit, pour un dossier débloqué.
export interface DossierCredit {
  listing_id: string;
  credit_eligible: boolean;
  paid_with_credit: boolean;
  first_message_at: string | null;
  reply_due_at: string | null;
  answered: boolean;
  credit_status: 'review' | 'granted' | 'denied' | null;
  credit_reason: string | null;
  credit_redeemed: boolean;
}

export interface CreditReview {
  id: string;
  listing_id: string | null;
  listing_label: string;
  buyer_name: string;
  owner_name: string;
  unlocked_at: string;
  first_message_at: string;
  reply_due_at: string;
  late_reply_at: string | null;
  flagged_at: string;
}

export interface UnlockedListing {
  listing_id: string;
  title: string;
  sector: string;
  region: string;
  status: string;
  unlocked_at: string;
}

@Injectable({ providedIn: 'root' })
export class ListingAccessService {
  private readonly supabase = inject(SupabaseService);
  // Mode démo (sans Supabase) : la demande est acceptée tout de suite ; la mise en relation se débloque
  // ensuite par un paiement simulé, pour parcourir tout le parcours.
  static readonly DEMO_KEY = 'gofounders.demo.access';
  static readonly DEMO_UNLOCK_KEY = 'gofounders.demo.unlocked';
  static readonly DEMO_INQUIRY_KEY = 'gofounders.demo.inquiries';

  // Mode démo : le cédant des annonces d'exemple n'existe pas ; la demande préalable est acceptée aussitôt.
  private static readInquiries(): Record<string, MyInquiry> {
    try {
      return JSON.parse(localStorage.getItem(ListingAccessService.DEMO_INQUIRY_KEY) ?? '{}') as Record<string, MyInquiry>;
    } catch {
      return {};
    }
  }

  private static demoReinforcedWithoutApproval(listingId: string): boolean {
    return findMaListingById(listingId)?.confidentialityMode === 'reinforced'
      && ListingAccessService.readInquiries()[listingId]?.status !== 'approved';
  }

  private static readIds(key: string): string[] {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
    } catch {
      return [];
    }
  }

  private static addId(key: string, listingId: string): void {
    try {
      localStorage.setItem(key, JSON.stringify([...new Set([...ListingAccessService.readIds(key), listingId])]));
    } catch {
      // Stockage indisponible : la démo reste sans accès.
    }
  }

  static demoApproved(listingId: string): boolean {
    return ListingAccessService.readIds(ListingAccessService.DEMO_KEY).includes(listingId);
  }

  static demoUnlocked(listingId: string): boolean {
    return ListingAccessService.readIds(ListingAccessService.DEMO_UNLOCK_KEY).includes(listingId);
  }

  static demoUnlock(listingId: string): boolean {
    if (!ListingAccessService.demoApproved(listingId) || ListingAccessService.demoReinforcedWithoutApproval(listingId)) {
      return false;
    }
    ListingAccessService.addId(ListingAccessService.DEMO_UNLOCK_KEY, listingId);
    return true;
  }

  private demoApprove(listingId: string): void {
    ListingAccessService.addId(ListingAccessService.DEMO_KEY, listingId);
  }

  async requestAccess(listingId: string, message: string): Promise<AccessResult> {
    if (!this.supabase.isConfigured) {
      if (ListingAccessService.demoReinforcedWithoutApproval(listingId)) {
        return { success: false, message: this.readableError('ACCORD_PREALABLE_REQUIS') };
      }
      this.demoApprove(listingId);
      return { success: true, status: 'approved', message: 'Mode démo : demande acceptée automatiquement.' };
    }

    const { data, error } = await this.supabase.client.rpc('request_listing_access', {
      p_listing_id: listingId,
      p_message: message,
      p_accept_nda: true,
      p_nda_version: MA_NDA_VERSION,
    });

    if (error) {
      return { success: false, message: this.readableError(error.message) };
    }

    const status = data as AccessRequestStatus;
    return {
      success: true,
      status,
      message: status === 'approved' ? 'Le cédant a déjà accepté votre demande.' : 'Demande envoyée. Le cédant vous répond depuis son espace ; vous serez prévenu.',
    };
  }

  async getMyRequest(listingId: string): Promise<MyAccessRequest | null> {
    if (!this.supabase.isConfigured) {
      return ListingAccessService.demoApproved(listingId)
        ? { status: 'approved', created_at: new Date().toISOString(), decided_at: null, unlocked: ListingAccessService.demoUnlocked(listingId) }
        : null;
    }

    const { data, error } = await this.supabase.client.rpc('get_my_access_request', { p_listing_id: listingId });
    const rows = (data ?? []) as MyAccessRequest[];
    return error || rows.length === 0 ? null : rows[0];
  }

  // Dossiers que le membre a débloqués (50 € chacun), du plus récent au plus ancien.
  async listMyUnlocked(): Promise<UnlockedListing[]> {
    if (!this.supabase.isConfigured) {
      // Mode démo : dossiers débloqués dans ce navigateur, avec les annonces de démonstration.
      const now = new Date().toISOString();
      return ListingAccessService.readIds(ListingAccessService.DEMO_UNLOCK_KEY)
        .map(id => findMaListingById(id))
        .filter((listing): listing is MaListingData => !!listing)
        .map(listing => ({ listing_id: listing.id, title: listing.title || `${listing.sector}, ${listing.region}`, sector: listing.sector, region: listing.region, status: 'active', unlocked_at: now }));
    }

    const { data, error } = await this.supabase.client.rpc('list_my_unlocked_listings');
    return error ? [] : ((data ?? []) as UnlockedListing[]);
  }

  async listReceived(): Promise<ReceivedAccessRequest[]> {
    if (!this.supabase.isConfigured) {
      return [];
    }

    const { data, error } = await this.supabase.client.rpc('list_my_access_requests');
    return error ? [] : ((data ?? []) as ReceivedAccessRequest[]);
  }

  async decide(requestId: string, approve: boolean): Promise<AccessResult> {
    if (!this.supabase.isConfigured) {
      return { success: true, message: approve ? 'Accès accepté (mode démo).' : 'Demande refusée (mode démo).' };
    }

    const { error } = await this.supabase.client.rpc('decide_listing_access', { p_request_id: requestId, p_approve: approve, p_note: null });
    return error
      ? { success: false, message: this.readableError(error.message) }
      : { success: true, message: approve ? 'Demande acceptée : le repreneur est invité à débloquer la mise en relation pour lire votre dossier et vous écrire.' : 'Demande refusée. Le repreneur en est informé.' };
  }

  // --- Dossiers renforcés : demande gratuite avant le paiement -----------------------------------------------------

  async requestInquiry(listingId: string, budget: string, project: string): Promise<AccessResult> {
    if (!this.supabase.isConfigured) {
      const now = new Date();
      const inquiries = ListingAccessService.readInquiries();
      inquiries[listingId] = {
        id: crypto.randomUUID(), status: 'approved', created_at: now.toISOString(),
        deadline_at: new Date(now.getTime() + 72 * 3_600_000).toISOString(), decided_at: now.toISOString(),
      };
      try {
        localStorage.setItem(ListingAccessService.DEMO_INQUIRY_KEY, JSON.stringify(inquiries));
      } catch {
        // Stockage indisponible : la démo reste sans demande.
      }
      return { success: true, message: 'Mode démo : demande acceptée aussitôt par le cédant fictif. Vous pouvez débloquer le dossier' };
    }

    const { error } = await this.supabase.client.rpc('request_listing_inquiry', {
      p_listing_id: listingId, p_budget: budget, p_project: project, p_consent: true,
    });
    return error
      ? { success: false, message: this.readableError(error.message) }
      : { success: true, message: 'Demande envoyée. Le cédant a 72 heures pour répondre ; vous serez prévenu. Aucun montant n’est débité' };
  }

  async getMyInquiry(listingId: string): Promise<MyInquiry | null> {
    if (!this.supabase.isConfigured) {
      return ListingAccessService.readInquiries()[listingId] ?? null;
    }
    const { data, error } = await this.supabase.client.rpc('get_my_listing_inquiry', { p_listing_id: listingId });
    const rows = (data ?? []) as MyInquiry[];
    return error || rows.length === 0 ? null : rows[0];
  }

  async listReceivedInquiries(): Promise<ReceivedInquiry[]> {
    if (!this.supabase.isConfigured) {
      return [];
    }
    const { data, error } = await this.supabase.client.rpc('list_received_inquiries');
    return error ? [] : ((data ?? []) as ReceivedInquiry[]);
  }

  async decideInquiry(inquiryId: string, approve: boolean): Promise<AccessResult> {
    const { error } = await this.supabase.client.rpc('decide_listing_inquiry', { p_inquiry_id: inquiryId, p_approve: approve });
    if (error) {
      return { success: false, message: this.readableError(error.message) };
    }
    return {
      success: true,
      message: approve
        ? 'Demande acceptée : le repreneur peut maintenant débloquer votre dossier s’il le souhaite. Vous serez prévenu'
        : 'Demande refusée. Le repreneur en est informé, sans débit',
    };
  }

  // --- Crédit après 7 jours sans réponse du cédant ------------------------------------------------------------------

  async getCreditBalance(): Promise<number> {
    if (!this.supabase.isConfigured) {
      return 0;
    }
    const { data, error } = await this.supabase.client.rpc('get_my_credit_balance');
    return error ? 0 : Number(data ?? 0);
  }

  async listDossierCredits(): Promise<DossierCredit[]> {
    if (!this.supabase.isConfigured) {
      return [];
    }
    const { data, error } = await this.supabase.client.rpc('list_my_dossier_credits');
    return error ? [] : ((data ?? []) as DossierCredit[]);
  }

  // Engagement de confidentialité accepté juste avant : le crédit remplace le paiement.
  async unlockWithCredit(listingId: string): Promise<AccessResult> {
    const { error } = await this.supabase.client.rpc('unlock_listing_with_credit', { p_listing_id: listingId });
    return error
      ? { success: false, message: this.readableError(error.message) }
      : { success: true, message: 'Dossier débloqué avec votre crédit : aucun paiement' };
  }

  async listCreditReviews(): Promise<CreditReview[]> {
    if (!this.supabase.isConfigured) {
      return [];
    }
    const { data, error } = await this.supabase.client.rpc('admin_list_credit_reviews');
    return error ? [] : ((data ?? []) as CreditReview[]);
  }

  async decideCreditReview(requestId: string, grant: boolean, reason: string): Promise<AccessResult> {
    const { error } = await this.supabase.client.rpc('decide_credit_review', {
      p_request_id: requestId, p_grant: grant, p_reason: reason.trim() || null,
    });
    return error
      ? { success: false, message: this.readableError(error.message) }
      : { success: true, message: grant ? 'Crédit de 50 € accordé : le repreneur est prévenu' : 'Crédit refusé : le repreneur reçoit le motif' };
  }

  private readableError(message: string): string {
    const known: Record<string, string> = {
      ACCES_REPRENEUR_REQUIS: 'Les comptes professionnels ne peuvent pas débloquer de dossier.',
      ANNONCE_INDISPONIBLE: 'Cette annonce n’est plus disponible.',
      NDA_REQUIS: 'Acceptez l’engagement de confidentialité pour envoyer votre demande.',
      PRESENTATION_REQUISE: 'Présentez-vous en quelques phrases (au moins 20 caractères).',
      DEMANDE_REFUSEE: 'Le cédant n’a pas donné suite à votre demande.',
      DEMANDE_INTROUVABLE: 'Demande introuvable.',
      DEMANDE_DEJA_TRAITEE: 'Cette demande a déjà été traitée.',
      ACCORD_PREALABLE_REQUIS: 'Ce dossier est renforcé : attendez l’accord du cédant avant de le débloquer.',
      ACCORD_PARTAGE_REQUIS: 'Acceptez de partager votre présentation avec le cédant.',
      BUDGET_REQUIS: 'Choisissez votre budget dans la liste.',
      PROJET_REQUIS: 'Présentez votre projet de reprise (20 à 1 200 caractères).',
      DEMANDE_EXISTANTE: 'Une demande est déjà en cours pour cette annonce.',
      DOSSIER_DEJA_OUVERT: 'Vous avez déjà ouvert ce dossier.',
      TROP_DE_DEMANDES: 'Vous avez envoyé beaucoup de demandes aujourd’hui : réessayez demain.',
      DEMANDE_INDISPONIBLE: 'Cette demande a déjà été traitée, a expiré ou n’est plus valable.',
      CREDIT_INDISPONIBLE: 'Ce crédit n’est plus disponible. Aucun paiement effectué.',
      DEBLOCAGE_INDISPONIBLE: 'Ce dossier ne peut pas être débloqué pour le moment.',
      VERIFICATION_INDISPONIBLE: 'Cette vérification a déjà été traitée.',
      MOTIF_REQUIS: 'Indiquez un motif de refus (au moins 5 caractères).',
    };
    const code = Object.keys(known).find(key => message.includes(key));
    return code ? known[code] : 'L’opération a échoué. Réessayez dans quelques instants.';
  }
}
