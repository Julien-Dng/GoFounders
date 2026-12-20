import { NdaOptions } from '../legal/nda';
import { ConfidentialityMode } from '../ma/confidentiality';

export type MaListingType = 'cession' | 'fonds_commerce' | 'parts_sociales';
// Cycle de vie (2026-12-05-annonces-brouillons-corrections.sql) : brouillon privé, envoyée (en relecture puis
// publiée), à corriger, refusée (définitif), retirée par le cédant, vendue.
export type MaListingStatus = 'draft' | 'active' | 'changes_requested' | 'refused' | 'withdrawn' | 'sold';

export interface MaListing {
  id: string;
  ownerId: string;
  sector: string;
  region: string;
  type: MaListingType;
  revenue: number;
  margin: number;
  age: number;
  priceMin: number;
  priceMax: number;
  saleReason: string;
  description: string;
  contactInfo: string;
  status: MaListingStatus;
  createdAt: Date;
  // Offres « reprise » : mise en avant et badge « dossier vérifié ».
  featuredUntil?: string;
  verified?: boolean;
  // Annonces de leur propriétaire (get_my_ma_listings) : relecture et complétude du dossier.
  title?: string;
  reviewedAt?: string | null;
  moderationNote?: string | null;
  hasFinancials?: boolean;
  hasDossier?: boolean;
  // Options du NDA (2026-12-09b-options-nda.sql).
  ndaOptions?: NdaOptions;
  // Dossier standard ou renforcé, disponibilité confirmée tous les 30 jours (2026-12-20-dossiers-renforces-delais-credit.sql).
  confidentialityMode?: ConfidentialityMode;
  coverPhotoUrl?: string | null;
  availabilityConfirmedAt?: string | null;
  availabilitySuspendedAt?: string | null;
}
