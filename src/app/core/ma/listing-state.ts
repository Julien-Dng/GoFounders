import { MaListing } from '../models/ma-listing.model';

// Statut d'une annonce vu par son auteur, avec une explication et la prochaine étape (« Mes annonces », tableau de
// bord, dépôt). Cycle de vie : supabase/2026-12-05-annonces-brouillons-corrections.sql.
export type SellerStateKey = 'draft' | 'changes_requested' | 'review' | 'published' | 'refused' | 'withdrawn' | 'sold';

export interface SellerAction {
  label: string;
  link: string;
  queryParams?: Record<string, string>;
  fragment?: string;
}

export interface SellerListingState {
  key: SellerStateKey;
  label: string;
  // Classes du badge (couleurs du site).
  css: string;
  explanation: string;
  // Motif de la modération (à corriger, refusée).
  note: string | null;
  action: SellerAction | null;
}

const edit = (listing: MaListing, label: string, step?: number): SellerAction => ({
  label,
  link: '/ma/deposer',
  queryParams: { modifier: listing.id, ...(step ? { etape: String(step) } : {}) },
});

export function sellerListingState(listing: MaListing, unlockCount = 0): SellerListingState {
  switch (listing.status) {
    case 'draft':
      return {
        key: 'draft', label: 'Brouillon', css: 'bg-secondary text-primary',
        explanation: 'Visible par vous seul. Complétez-le quand vous voulez, puis envoyez-le en relecture',
        note: null, action: edit(listing, 'Reprendre mon annonce'),
      };
    case 'changes_requested':
      return {
        key: 'changes_requested', label: 'À corriger', css: 'bg-amber-50 text-amber-800',
        explanation: 'Notre équipe demande une correction avant publication. Modifiez votre annonce puis renvoyez-la en relecture',
        note: listing.moderationNote ?? null, action: edit(listing, 'Corriger mon annonce'),
      };
    case 'refused':
      return {
        key: 'refused', label: 'Refusée', css: 'bg-red-50 text-red-800',
        explanation: 'Cette décision est définitive : l’annonce ne peut pas être republiée. Si vous pensez qu’il s’agit d’une erreur, écrivez-nous',
        note: listing.moderationNote ?? null, action: { label: 'Nous contacter', link: '/contact', queryParams: { sujet: 'probleme' } },
      };
    case 'withdrawn':
      return {
        key: 'withdrawn', label: 'Retirée', css: 'bg-secondary text-muted-foreground',
        explanation: 'Vous avez retiré cette annonce : elle n’est plus visible. Remise en ligne, elle réapparaît aussitôt si elle n’a pas été modifiée depuis sa relecture. Les repreneurs qui ont débloqué le dossier le gardent',
        note: null, action: null,
      };
    case 'sold':
      return {
        key: 'sold', label: 'Vendue', css: 'bg-secondary text-muted-foreground',
        explanation: 'Félicitations pour cette vente', note: null, action: null,
      };
    default:
      break;
  }

  if (!listing.reviewedAt) {
    return {
      key: 'review', label: 'En relecture', css: 'bg-amber-50 text-amber-800',
      explanation: 'Notre équipe relit votre annonce avant sa publication, en général sous 24 h ouvrées. Vous serez prévenu dès qu’elle sera en ligne',
      note: null, action: null,
    };
  }

  const published = { key: 'published' as const, label: 'En ligne', css: 'bg-emerald-50 text-emerald-800', note: null };
  if (unlockCount > 0) {
    return {
      ...published,
      explanation: unlockCount > 1 ? `${unlockCount} repreneurs ont débloqué votre dossier` : 'Un repreneur a débloqué votre dossier',
      action: { label: 'Voir qui a débloqué le dossier', link: '/ma/mes-annonces', fragment: `annonce-${listing.id}` },
    };
  }
  if (!listing.hasFinancials) {
    return {
      ...published,
      explanation: 'Les repreneurs regardent d’abord le chiffre d’affaires et la marge. Une modification repasse en relecture avant d’être visible',
      action: edit(listing, 'Ajouter les informations financières', 2),
    };
  }
  if (!listing.hasDossier) {
    return {
      ...published,
      explanation: 'La description détaillée et vos coordonnées ne sont montrées qu’aux repreneurs qui débloquent le dossier. Une modification repasse en relecture',
      action: edit(listing, 'Compléter le dossier', 5),
    };
  }
  return {
    ...published,
    explanation: 'Votre annonce est visible. Vous serez prévenu à chaque déblocage du dossier',
    action: { label: 'Voir mon annonce', link: `/ma/annonce/${listing.id}` },
  };
}

// Annonce à mettre en avant sur le tableau de bord : ce qui demande une action d'abord.
const PRIORITY: Record<SellerStateKey, number> = { changes_requested: 0, draft: 1, published: 2, review: 3, refused: 4, withdrawn: 5, sold: 6 };

export function mostRelevantListing(listings: MaListing[], unlocks: (listingId: string) => number): { listing: MaListing; state: SellerListingState } | null {
  const ranked = listings
    .map(listing => ({ listing, state: sellerListingState(listing, unlocks(listing.id)) }))
    .sort((a, b) => PRIORITY[a.state.key] - PRIORITY[b.state.key]);
  return ranked[0] ?? null;
}
