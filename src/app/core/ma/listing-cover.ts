// Photo d'une annonce (V8) : la photo publique du cédant si elle existe (ma_listings.cover_photo_url,
// 2026-12-20b-photo-annonce.sql), sinon une photo d'illustration du secteur, générée par IA et marquée « Photo illustrative ».
// Six familles de trois photos (src/assets/images/v3/secteurs/) ; le choix reste stable pour une même annonce.

const FAMILIES = {
  commerce: ['paiement', 'boutique', 'sacs'],
  'e-commerce': ['preparation', 'expedition', 'logistique'],
  industrie: ['usinage', 'robotique', 'acier'],
  restauration: ['salle', 'dressage', 'cuisine'],
  saas: ['statistiques', 'gestion', 'mobile'],
  services: ['reunion', 'conseil', 'gestion'],
} as const;

type Family = keyof typeof FAMILIES;

// Secteurs de core/config/sectors.ts ; ceux sans photo dédiée prennent la famille « services ».
const FAMILY_BY_SECTOR: Readonly<Record<string, Family>> = {
  'SaaS et logiciel': 'saas',
  'Médias, marketing et communication': 'saas',
  'E-commerce': 'e-commerce',
  'Transport et logistique': 'e-commerce',
  'Commerce et distribution': 'commerce',
  'Beauté et services à la personne': 'commerce',
  'Restauration et hôtellerie': 'restauration',
  'Métiers de bouche': 'restauration',
  'Industrie': 'industrie',
  'Artisanat et bâtiment': 'industrie',
  'Agriculture et agroalimentaire': 'industrie',
};

export interface ListingCover {
  src: string;
  // Vrai pour une photo d'illustration (pas une photo de l'entreprise).
  illustrative: boolean;
}

export function sectorIllustration(sector: string, key: string): string {
  const family: Family = FAMILY_BY_SECTOR[sector] ?? 'services';
  const index = [...(key || sector || '')].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7) % 3;
  return `/assets/images/v3/secteurs/${family}-0${index + 1}-${FAMILIES[family][index]}.webp`;
}

export function listingCover(listing: { id: string; sector: string; coverPhotoUrl?: string | null }): ListingCover {
  const photo = (listing.coverPhotoUrl ?? '').trim();
  return photo
    ? { src: photo, illustrative: false }
    : { src: sectorIllustration(listing.sector, listing.id), illustrative: true };
}
