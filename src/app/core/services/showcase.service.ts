import { Injectable, inject } from '@angular/core';
import { MARKETPLACE_PROFILES } from '../data/mock-platform.data';
import { SupabaseService } from './supabase.service';
import { shortDisplayName } from '../models/user.model';

// Vitrine publique /associes (list_public_marketplace) : associés visibles avec photo et « Prénom N. »
// (2026-12-16c et 2026-12-16d), projets publiés avec logo, nom et accroche (2026-12-16e). Jamais de nom complet,
// de localisation, de présentation détaillée ni de partie confidentielle.
export interface ShowcaseEntry {
  kind: 'talent' | 'project';
  profile_id: string;
  title: string | null;
  skills: string[];
  availability: string | null;
  sector: string | null;
  stage: string | null;
  looking_for: string[] | null;
  nda_required: boolean | null;
  open_to_equity: boolean | null;
  photo_url?: string | null;
  // « Prénom N. » d'un associé ; absent avant 2026-12-16d-vitrine-prenom-associes.sql, nul pour un projet.
  short_name?: string | null;
  // Accroche d'un projet ; absente avant 2026-12-16e-vitrine-projets.sql.
  tagline?: string | null;
  // Projet en vedette (porteur PRO ou PREMIUM), « À la une » ; absent avant 2026-12-16e-vitrine-projets.sql.
  featured?: boolean | null;
  // Fiche fictive, signalée « Exemple » (core/data/examples.data.ts) : jamais dans Supabase.
  example?: boolean;
  updated_at: string;
}

@Injectable({ providedIn: 'root' })
export class ShowcaseService {
  private readonly supabase = inject(SupabaseService);

  async list(): Promise<ShowcaseEntry[]> {
    if (!this.supabase.isConfigured) {
      return this.demoEntries();
    }

    const { data, error } = await this.supabase.client.rpc('list_public_marketplace');
    return error ? [] : ((data ?? []) as ShowcaseEntry[]);
  }

  // Mode démo : les profils fictifs, réduits aux mêmes champs que la fonction Supabase.
  private demoEntries(): ShowcaseEntry[] {
    const now = new Date().toISOString();
    return MARKETPLACE_PROFILES.map(profile => ({
      kind: profile.profileType === 'entrepreneur' ? 'project' : 'talent',
      profile_id: profile.id,
      title: profile.profileType === 'entrepreneur' ? profile.displayName : profile.title,
      skills: profile.skills,
      availability: profile.profileType === 'entrepreneur' ? null : profile.availabilityLabel || null,
      sector: profile.profileType === 'entrepreneur' ? profile.sector : null,
      stage: profile.profileType === 'entrepreneur' ? profile.stage : null,
      looking_for: profile.profileType === 'entrepreneur' ? profile.lookingFor : null,
      nda_required: profile.profileType === 'entrepreneur' ? false : null,
      open_to_equity: profile.profileType === 'entrepreneur' ? !!profile.openToEquity : null,
      // Démo : les associés ont accepté la vitrine, qui inclut la photo ; un projet y montre son logo s'il en a un.
      photo_url: profile.profileType !== 'entrepreneur' ? profile.photoURL ?? null : profile.logoUrl ?? null,
      short_name: profile.profileType !== 'entrepreneur' ? shortDisplayName(profile.displayName) || null : null,
      tagline: profile.profileType === 'entrepreneur' ? profile.projectDetails?.tagline || null : null,
      featured: profile.profileType === 'entrepreneur' ? !!profile.featured : false,
      updated_at: now,
    }));
  }
}
