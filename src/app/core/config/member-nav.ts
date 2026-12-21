import { FEATURES } from './features';
import { Usage } from '../models/user.model';

// Navigation personnelle d'un membre connecté : une seule liste pour le bandeau de l'espace membre
// (MemberShellComponent) et le menu burger du site public (NavbarComponent), mêmes intitulés, icônes et liens.
// Intitulés alignés sur les onglets du header (Reprendre ou céder, S’associer, Accompagnement).
export type MemberNavIcon = 'project' | 'home' | 'heart' | 'users' | 'search' | 'briefcase' | 'building' | 'messages' | 'user' | 'card' | 'settings' | 'shield';

export interface MemberNavItem {
  id: string;
  label: string;
  icon: MemberNavIcon;
  path: string;
  // Préfixes d'URL qui rendent l'entrée active (sous-pages comprises).
  match: string[];
  badge?: number;
}

// Contenus du membre qui justifient une rubrique, même sans l'objectif correspondant (get_my_nav_flags).
export interface MemberNavFlags {
  project: boolean;
  listing: boolean;
  dossier: boolean;
  favorite: boolean;
}

export interface MemberNavContext {
  profilePath: string;
  isAdmin: boolean;
  unread: number;
  // Compte pro : menu réduit à ce qui le concerne (les autres pages restent accessibles par un lien direct).
  isPro?: boolean;
  // Objectifs du membre (Paramètres > Mes objectifs).
  usages?: Usage[];
  // null : contenus inconnus (échec du chargement), seules les rubriques communes s'affichent.
  flags?: MemberNavFlags | null;
}

const PRO_NAV_IDS = new Set(['dashboard', 'annuaire', 'messages', 'profil', 'facturation', 'parametres']);

/**
 * Menu d'un membre : rubriques communes (Tableau de bord, Messages, Mon profil, Paramètres), celles de ses objectifs et
 * celles justifiées par ses contenus (un compte sans objectif qui a une annonce retrouve « Mes entreprises »).
 * Personnalise la navigation sans rien interdire : toutes les pages restent accessibles par lien direct, et
 * « Découvrir d'autres usages » (bas du bandeau) ouvre les autres parcours. Offre et facturation : menu du compte.
 * Comptes pro et Administration : règles inchangées.
 */
export function buildMemberNav({ profilePath, isAdmin, unread, isPro = false, usages = [], flags = null }: MemberNavContext): MemberNavItem[] {
  const dashboard: MemberNavItem = { id: 'dashboard', label: 'Tableau de bord', icon: 'home', path: '/dashboard', match: ['/dashboard'] };
  const favorites: MemberNavItem = { id: 'favoris', label: 'Mes favoris', icon: 'heart', path: '/favoris', match: ['/favoris', '/ma/favoris'] };
  const project: MemberNavItem = { id: 'projet', label: 'Mon projet', icon: 'project', path: '/mon-projet', match: ['/mon-projet'] };
  const associates: MemberNavItem = { id: 'associes', label: 'S’associer', icon: 'users', path: '/recherche', match: ['/recherche'] };
  const explore: MemberNavItem = { id: 'reprendre', label: 'Reprendre ou céder', icon: 'search', path: '/ma', match: ['/ma/annonce'] };
  const directory: MemberNavItem = { id: 'annuaire', label: 'Accompagnement', icon: 'briefcase', path: '/pros', match: ['/pros'] };
  const companies: MemberNavItem = { id: 'entreprises', label: 'Mes entreprises', icon: 'building', path: '/mes-entreprises', match: ['/mes-entreprises', '/ma/dossiers', '/ma/mes-annonces', '/ma/statistiques', '/ma/deposer', '/ma/vendue'] };
  const messages: MemberNavItem = { id: 'messages', label: 'Messages', icon: 'messages', path: '/messages', match: ['/messages'], badge: unread || undefined };
  const profile: MemberNavItem = { id: 'profil', label: 'Mon profil', icon: 'user', path: profilePath, match: [profilePath, '/profil/modifier', '/profil/associe'] };
  const billing: MemberNavItem = { id: 'facturation', label: 'Offre et facturation', icon: 'card', path: '/abonnement', match: ['/abonnement', '/paiement'] };
  const settings: MemberNavItem = { id: 'parametres', label: 'Paramètres', icon: 'settings', path: '/parametres', match: ['/parametres'] };

  let items: MemberNavItem[];
  if (isPro) {
    items = [dashboard, ...(FEATURES.pros ? [directory] : []), messages, { ...profile, match: [...profile.match, '/mon-projet'] }, billing, settings];
  } else {
    const has = (usage: Usage) => usages.includes(usage);
    const known = flags ?? { project: false, listing: false, dossier: false, favorite: false };
    const showProject = FEATURES.associates && (has('projet') || known.project);
    items = [
      dashboard,
      ...(showProject ? [project] : []),
      ...(FEATURES.associates && (showProject || has('associe')) ? [associates] : []),
      ...(has('reprise') ? [explore] : []),
      ...(has('reprise') || has('cession') || known.listing || known.dossier ? [companies] : []),
      ...(known.favorite ? [favorites] : []),
      messages,
      profile,
      settings,
    ];
  }

  if (isAdmin) {
    items.push({ id: 'admin', label: 'Administration', icon: 'shield', path: '/admin/annonces', match: ['/admin'] });
  }
  return items;
}

// « Découvrir d'autres usages » : chaque action ouvre directement le parcours, sans changer les objectifs.
export interface MemberDiscoverAction {
  id: string;
  label: string;
  description: string;
  path: string;
}

export function memberDiscoverActions(): MemberDiscoverAction[] {
  return [
    { id: 'deposer', label: 'Déposer une annonce', description: 'Vendre votre entreprise, gratuitement', path: '/ma/deposer' },
    { id: 'explorer', label: 'Explorer les entreprises', description: 'Trouver une entreprise à reprendre', path: '/ma' },
    { id: 'estimer', label: 'Estimer mon entreprise', description: 'Estimation indicative, gratuite', path: '/estimation' },
    ...(FEATURES.associates ? [
      { id: 'projet', label: 'Présenter un projet', description: 'Trouver des associés', path: '/mon-projet' },
      { id: 'associe', label: 'Proposer mes compétences', description: 'Rejoindre un projet', path: '/profil/associe' },
    ] : []),
    ...(FEATURES.pros ? [{ id: 'pros', label: 'Accompagnement', description: 'Experts de la reprise et de la création', path: '/pros' }] : []),
  ];
}

export function isMemberNavActive(item: MemberNavItem, url: string, profilePath: string): boolean {
  const path = url.split(/[?#]/)[0];
  if (item.id === 'reprendre' && path === '/ma') {
    return true;
  }
  // Fiche d'un autre membre : rattachée à « S’associer ».
  if (item.id === 'associes' && path.startsWith('/profil/') && !['/profil/modifier', '/profil/associe', profilePath].includes(path)) {
    return true;
  }
  return item.match.some(prefix => path === prefix || path.startsWith(prefix + '/'));
}
