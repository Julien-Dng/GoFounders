import { closedListError } from '../config/sectors';
import { DEFAULT_NDA_OPTIONS, NdaOptions, ndaOptionsToRow, parseNdaOptions } from '../legal/nda';
import { Injectable, inject } from '@angular/core';
import {
  EMPTY_PROJECT_DETAILS,
  ProjectDetails,
  parseProjectDetails,
  projectDetailsToRow,
  rolesLookingFor,
  rolesOpenToContribution,
  rolesSkills,
} from '../config/project-details';
import {
  PROJECT_COLUMNS,
  PROJECT_COLUMNS_LEGACY,
  PROJECT_COLUMNS_NO_LOGO,
  SupabaseProjectInsert,
  SupabaseProjectRow,
  SupabaseProjectUpdate,
} from '../models/supabase-database.model';
import { SupabaseService } from './supabase.service';

const LOCAL_PROJECTS_KEY = 'gofounders.mock.projects';

export interface EditableProject {
  id: string;
  ownerId: string;
  name: string;
  sector: string;
  stage: string;
  description: string;
  lookingFor: string[];
  skillsNeeded: string[];
  location: string;
  isActive: boolean;
  openToEquity: boolean;
  // Partie réservée aux associés dont le porteur a accepté la demande d'accès.
  confidentialDetails: string;
  ndaRequired: boolean;
  // Options du NDA (durée, non-sollicitation, réciprocité), utilisées seulement si le NDA est exigé.
  ndaOptions: NdaOptions;
  // Logo facultatif (URL publique du bucket project-logos, ou image locale en mode démo).
  logoUrl: string | null;
  // Aperçu anonyme sur la vitrine publique, seulement pour un projet publié.
  publicListing: boolean;
  // Fiche : responsabilités, avancement, conditions, équipe (2026-12-16-fiche-projet.sql).
  details: ProjectDetails;
}

// Rôles recherchés, compétences et ouverture à un apport découlent des rôles de project_details
// (recalculés aussi par Supabase, 2026-12-16-fiche-projet.sql).
export interface SaveProjectPayload {
  name: string;
  sector: string;
  stage: string;
  description: string;
  location: string;
  isActive: boolean;
  confidentialDetails: string;
  ndaRequired: boolean;
  // Options du NDA (durée, non-sollicitation, réciprocité), utilisées seulement si le NDA est exigé.
  ndaOptions: NdaOptions;
  // Logo : null pour le retirer.
  logoUrl: string | null;
  // Aperçu anonyme sur la vitrine publique, seulement pour un projet publié.
  publicListing: boolean;
  details: ProjectDetails;
}

export interface SaveProjectResult {
  success: boolean;
  project?: EditableProject;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly supabase = inject(SupabaseService);

  async getOwnedProject(ownerId: string): Promise<EditableProject | null> {
    if (!ownerId) {
      return null;
    }

    if (!this.supabase.isConfigured) {
      return this.readLocalProjects().find(project => project.ownerId === ownerId) ?? null;
    }

    const query = (columns: string) => this.supabase.client
      .from('projects')
      .select(columns)
      .eq('owner_id', ownerId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    let { data, error } = await query(PROJECT_COLUMNS);
    if (error) {
      ({ data, error } = await query(PROJECT_COLUMNS_NO_LOGO));
    }
    if (error) {
      ({ data, error } = await query(PROJECT_COLUMNS_LEGACY));
    }

    if (error) {
      console.warn('Annonce de projet introuvable dans Supabase :', error.message);
      return null;
    }

    const row = data as unknown as SupabaseProjectRow | null;
    return row ? this.mapRow(row, await this.readConfidentialDetails(row.id)) : null;
  }

  // La partie confidentielle ne se lit jamais directement (voir 2026-10-19-projets-confidentiels-nda.sql).
  private async readConfidentialDetails(projectId: string): Promise<string> {
    const { data, error } = await this.supabase.client.rpc('get_project_confidential', { p_project_id: projectId });
    return error ? '' : ((data as string | null) ?? '');
  }

  async saveOwnedProject(
    ownerId: string,
    projectId: string | null,
    payload: SaveProjectPayload
  ): Promise<SaveProjectResult> {
    if (!ownerId) {
      return { success: false, message: 'Vous devez être connecté pour modifier cette annonce.' };
    }

    if (!this.supabase.isConfigured) {
      return this.saveLocalProject(ownerId, projectId, payload);
    }
    const roles = payload.details.roles;

    const values: SupabaseProjectUpdate = {
      name: payload.name.trim(),
      sector: this.optionalText(payload.sector),
      stage: this.optionalText(payload.stage),
      description: this.optionalText(payload.description),
      looking_for: rolesLookingFor(roles),
      skills_needed: rolesSkills(roles),
      location: this.optionalText(payload.location),
      is_active: payload.isActive,
      open_to_equity: rolesOpenToContribution(roles),
      confidential_details: this.optionalText(payload.confidentialDetails),
      nda_required: payload.ndaRequired,
      nda_options: ndaOptionsToRow(payload.ndaOptions),
      public_listing: payload.isActive && payload.publicListing,
      project_details: projectDetailsToRow(payload.details),
      logo_url: payload.logoUrl,
      updated_at: new Date().toISOString(),
    };

    // Niveau 2 : tout ; 1 : sans logo (2026-12-16b non passée) ; 0 : sans fiche détaillée (2026-12-16 non passée).
    const write = (level: 0 | 1 | 2) => {
      const columns = level === 2 ? PROJECT_COLUMNS : level === 1 ? PROJECT_COLUMNS_NO_LOGO : PROJECT_COLUMNS_LEGACY;
      const { project_details: details, logo_url: _logo, ...legacyValues } = values;
      const row: SupabaseProjectUpdate = level === 2 ? values : level === 1 ? { ...legacyValues, project_details: details } : legacyValues;
      return projectId
        ? this.supabase.client.from('projects').update(row).eq('id', projectId).eq('owner_id', ownerId).select(columns).single()
        : this.supabase.client.from('projects').insert({ ...row, owner_id: ownerId, name: payload.name.trim() }).select(columns).single();
    };

    let { data, error } = await write(2);
    if (error?.message?.includes('logo_url')) {
      ({ data, error } = await write(1));
    }
    if (error?.message?.includes('project_details')) {
      ({ data, error } = await write(0));
    }

    if (error || !data) {
      return {
        success: false,
        message: this.readableError(error?.message) ?? (projectId ? "Impossible de mettre à jour l'annonce." : "Impossible de créer l'annonce."),
      };
    }

    return { success: true, project: this.mapRow(data as unknown as SupabaseProjectRow, payload.confidentialDetails.trim()) };
  }

  private saveLocalProject(
    ownerId: string,
    projectId: string | null,
    payload: SaveProjectPayload
  ): SaveProjectResult {
    const projects = this.readLocalProjects();
    const existingIndex = projects.findIndex(project =>
      project.id === projectId || (!projectId && project.ownerId === ownerId)
    );
    const project: EditableProject = {
      id: existingIndex >= 0 ? projects[existingIndex].id : `project-${Date.now()}`,
      ownerId,
      name: payload.name.trim(),
      sector: payload.sector.trim(),
      stage: payload.stage.trim(),
      description: payload.description.trim(),
      lookingFor: rolesLookingFor(payload.details.roles),
      skillsNeeded: rolesSkills(payload.details.roles),
      location: payload.location.trim(),
      isActive: payload.isActive,
      openToEquity: rolesOpenToContribution(payload.details.roles),
      confidentialDetails: payload.confidentialDetails.trim(),
      ndaRequired: payload.ndaRequired,
      ndaOptions: payload.ndaOptions,
      publicListing: payload.isActive && payload.publicListing,
      details: payload.details,
      logoUrl: payload.logoUrl,
    };

    if (existingIndex >= 0) {
      projects[existingIndex] = project;
    } else {
      projects.push(project);
    }

    localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(projects));
    return { success: true, project };
  }

  private readLocalProjects(): EditableProject[] {
    if (typeof localStorage === 'undefined') {
      return [];
    }

    try {
      const value = JSON.parse(localStorage.getItem(LOCAL_PROJECTS_KEY) ?? '[]') as EditableProject[];
      return Array.isArray(value)
        ? value.map(project => ({ ...project, ndaOptions: project.ndaOptions ?? DEFAULT_NDA_OPTIONS, details: project.details ?? EMPTY_PROJECT_DETAILS, logoUrl: project.logoUrl ?? null }))
        : [];
    } catch {
      return [];
    }
  }

  private mapRow(row: SupabaseProjectRow, confidentialDetails = ''): EditableProject {
    return {
      id: row.id,
      ownerId: row.owner_id,
      name: row.name,
      sector: row.sector ?? '',
      stage: row.stage ?? 'mvp',
      description: row.description ?? '',
      lookingFor: row.looking_for ?? [],
      skillsNeeded: row.skills_needed ?? [],
      location: row.location ?? '',
      isActive: row.is_active,
      openToEquity: row.open_to_equity ?? false,
      confidentialDetails,
      ndaRequired: row.nda_required ?? false,
      ndaOptions: parseNdaOptions(row.nda_options),
      publicListing: row.public_listing ?? false,
      details: parseProjectDetails(row.project_details),
      logoUrl: row.logo_url ?? null,
    };
  }

  private readableError(message: string | undefined): string | undefined {
    const closedList = closedListError(message);
    if (closedList) return closedList;
    if (message?.includes('PROJET_INCOMPLET')) {
      return 'Pour publier, indiquez la présentation (50 caractères au moins), le stade, le rôle recherché, une compétence, le temps attendu, la rémunération et la place au capital (pour un associé investisseur : la place au capital et l’apport). Vous pouvez aussi enregistrer un brouillon.';
    }
    return message;
  }

  /**
   * Envoie le logo du projet (bucket project-logos, dossier <id>/) et ne garde que lui.
   * En démo, l'image reste en data URL. Renvoie null en cas d'échec.
   */
  async uploadLogo(ownerId: string, dataUrl: string): Promise<string | null> {
    if (!this.supabase.isConfigured) {
      return dataUrl;
    }

    try {
      const blob = await (await fetch(dataUrl)).blob();
      const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      const filePath = `${ownerId}/logo-${Date.now()}.${extension}`;
      const bucket = this.supabase.client.storage.from('project-logos');
      const { error } = await bucket.upload(filePath, blob, { contentType: blob.type, upsert: true });

      if (error) {
        console.warn('Logo non envoyé :', error.message);
        return null;
      }

      await this.removeLogoFiles(ownerId, filePath);
      return bucket.getPublicUrl(filePath).data.publicUrl;
    } catch {
      return null;
    }
  }

  // Supprime les logos de l'utilisateur, sauf keepPath (un échec n'empêche pas l'action en cours).
  async removeLogoFiles(ownerId: string, keepPath?: string): Promise<void> {
    if (!this.supabase.isConfigured) {
      return;
    }

    const bucket = this.supabase.client.storage.from('project-logos');
    const { data, error } = await bucket.list(ownerId, { limit: 100 });

    if (error || !data) {
      return;
    }

    const paths = data.map(file => `${ownerId}/${file.name}`).filter(path => path !== keepPath);
    if (paths.length > 0) {
      await bucket.remove(paths);
    }
  }

  private optionalText(value: string): string | null {
    return value.trim() || null;
  }
}
