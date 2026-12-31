import { DEMO_PRO_DIRECTORY } from './ma.service';
import { parseNdaOptions } from '../legal/nda';
import { associateSectorLabels, isInvestorAssociate, parseAssociateDetails } from '../config/associate-details';
import { Injectable, inject } from '@angular/core';
import { MARKETPLACE_PROFILES, MarketplaceProfile, findMarketplaceProfileById } from '../data/mock-platform.data';
import { SupabaseProfileRow, SupabaseProjectRow, PROFILE_COLUMNS, PROJECT_COLUMNS, PROJECT_COLUMNS_LEGACY, PROJECT_COLUMNS_NO_LOGO } from '../models/supabase-database.model';
import { parseProjectDetails, projectStageLabel } from '../config/project-details';
import { PRO_CATEGORY_LABELS, PROFILE_TYPE_LABELS, ProfileType, bringsSkillOrContribution, hasUsage, isFeaturedProjectPlan, offersAssociateProfile } from '../models/user.model';
import { ProjectSide, TalentSide, computeCompatibility } from '../matching/compatibility';
import { AuthService } from './auth.service';
import { ProjectService } from './project.service';
import { SupabaseService } from './supabase.service';

@Injectable({ providedIn: 'root' })
export class MatchingService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);
  private readonly projects = inject(ProjectService);

  // Profils proposés à l'utilisateur connecté : projets mis en avant d'abord, puis compatibilité décroissante.
  // Associés et projets que le membre a le droit de voir (règles Supabase fondées sur ses actions).
  async getMarketplaceProfilesForSearch(): Promise<MarketplaceProfile[]> {
    const [profiles, viewer] = await Promise.all([this.loadMarketplaceProfiles(), this.loadViewerSides()]);
    return profiles
      .map(profile => this.withCompatibility(profile, viewer))
      .sort((a, b) => Number(b.featured === true) - Number(a.featured === true) || b.match - a.match);
  }

  private async loadMarketplaceProfiles(): Promise<MarketplaceProfile[]> {
    if (!this.supabase.isConfigured) {
      return MARKETPLACE_PROFILES;
    }

    try {
      const activeProjects = (columns: string) => this.supabase.client.from('projects').select(columns).eq('is_active', true);
      const [profilesResult, firstProjectsResult] = await Promise.all([
        this.supabase.client.from('profiles').select(PROFILE_COLUMNS),
        activeProjects(PROJECT_COLUMNS),
      ]);
      // Repli tant que 2026-12-16b-logo-projet.sql ou 2026-12-16-fiche-projet.sql n'est pas passée.
      let projectsResult = firstProjectsResult;
      if (projectsResult.error) {
        projectsResult = await activeProjects(PROJECT_COLUMNS_NO_LOGO);
      }
      if (projectsResult.error) {
        projectsResult = await activeProjects(PROJECT_COLUMNS_LEGACY);
      }

      if (profilesResult.error || projectsResult.error) {
        return [];
      }

      const profileRows = (profilesResult.data ?? []) as SupabaseProfileRow[];
      const projectRows = (projectsResult.data ?? []) as unknown as SupabaseProjectRow[];

      const me = this.auth.currentUser()?.uid;
      const associates = profileRows
        .filter(profile => profile.id !== me && profile.role !== 'pro' && !!profile.associate_offered_at && !!profile.photo_url?.trim()
          && bringsSkillOrContribution({ skills: profile.skills ?? undefined, associateDetails: parseAssociateDetails(profile.associate_details) }))
        .map(profile => ({ ...this.mapProfileRowToMarketplaceProfile(profile), profileType: 'talent' as ProfileType }));
      const projects = projectRows
        .filter(project => project.owner_id !== me)
        .map(project => {
          const owner = profileRows.find(profile => profile.id === project.owner_id);
          return this.mapProjectRowToMarketplaceProfile(project, owner);
        });

      return this.demoProfilesForAdminIfEmpty([...associates, ...projects]);
    } catch {
      return this.demoProfilesForAdminIfEmpty([]);
    }
  }

  async getMarketplaceProfileById(profileId: string, withCompatibility = true): Promise<MarketplaceProfile | undefined> {
    if (!withCompatibility) {
      return this.loadMarketplaceProfileById(profileId);
    }

    const [profile, viewer] = await Promise.all([this.loadMarketplaceProfileById(profileId), this.loadViewerSides()]);
    return profile ? this.withCompatibility(profile, viewer) : undefined;
  }

  private async loadMarketplaceProfileById(profileId: string): Promise<MarketplaceProfile | undefined> {
    if (!this.supabase.isConfigured) {
      return findMarketplaceProfileById(profileId) ?? this.demoProProfile(profileId) ?? this.demoSellerProfile(profileId);
    }

    try {
      const { data: profileData, error: profileError } = await this.supabase.client
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', profileId)
        .maybeSingle();

      if (!profileError && profileData) {
        const row = profileData as SupabaseProfileRow;
        const mapped = this.mapProfileRowToMarketplaceProfile(row);
        // Compte multi-usages : un membre qui propose son profil d'associé s'affiche comme associé, quel que soit son premier objectif.
        return row.role !== 'pro' && !!row.associate_offered_at ? { ...mapped, profileType: 'talent' } : mapped;
      }

      const projectById = (columns: string) => this.supabase.client.from('projects').select(columns).eq('id', profileId).maybeSingle();
      let { data: projectData, error: projectError } = await projectById(PROJECT_COLUMNS);
      if (projectError) {
        ({ data: projectData, error: projectError } = await projectById(PROJECT_COLUMNS_NO_LOGO));
      }
      if (projectError) {
        ({ data: projectData, error: projectError } = await projectById(PROJECT_COLUMNS_LEGACY));
      }

      if (projectError || !projectData) {
        return this.auth.isAdmin() ? findMarketplaceProfileById(profileId) : undefined;
      }

      const project = projectData as unknown as SupabaseProjectRow;
      const { data: ownerData } = await this.supabase.client
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', project.owner_id)
        .maybeSingle();

      return this.mapProjectRowToMarketplaceProfile(project, ownerData as SupabaseProfileRow | null);
    } catch {
      return undefined;
    }
  }

  // Mode démo : fiche d'un professionnel de l'annuaire (/pros → « Voir la fiche »).
  private demoProProfile(profileId: string): MarketplaceProfile | undefined {
    const pro = DEMO_PRO_DIRECTORY.find(entry => entry.id === profileId);
    if (!pro) {
      return undefined;
    }
    const category = pro.pro_category ? PRO_CATEGORY_LABELS[pro.pro_category] : 'Professionnel';
    return {
      id: pro.id,
      profileType: 'pro',
      displayName: pro.display_name,
      title: pro.title ?? category,
      location: pro.location ?? 'France',
      stage: '',
      sector: category,
      bio: pro.bio ?? '',
      skills: [],
      match: 0,
      initials: this.initials(pro.display_name),
      photoURL: pro.photo_url ?? undefined,
      availableNow: false,
      availabilityLabel: '',
      lookingFor: [],
      about: pro.bio ?? '',
      projectSummary: '',
      experienceSummary: '',
      quickInfo: [
        { label: 'Activité', value: category },
        { label: 'Localisation', value: pro.location ?? 'France' },
      ],
    };
  }

  // Mode démo : cédant fictif des annonces d'exemple (ownerId « demo-seller »), sans profil d'associé ni projet.
  private demoSellerProfile(profileId: string): MarketplaceProfile | undefined {
    if (profileId !== 'demo-seller') {
      return undefined;
    }
    const bio = 'Dirigeant depuis 2012, je cède mon entreprise pour me consacrer à un nouveau projet';
    return {
      id: profileId, profileType: 'seller', displayName: 'Claire Martin', title: '', location: 'Rhône (69)', stage: '', sector: '',
      bio, skills: [], match: 0, initials: 'CM', availableNow: false, availabilityLabel: '', lookingFor: [], about: bio,
      projectSummary: '', experienceSummary: '', quickInfo: [{ label: 'Localisation', value: 'Rhône (69)' }],
    };
  }

  private demoProfilesForAdminIfEmpty(profiles: MarketplaceProfile[]): MarketplaceProfile[] {
    return profiles.length === 0 && this.auth.isAdmin() ? MARKETPLACE_PROFILES : profiles;
  }

  private mapProfileRowToMarketplaceProfile(profile: SupabaseProfileRow): MarketplaceProfile {
    const skills = profile.skills?.length ? profile.skills : [];
    const lookingFor = profile.looking_for?.length ? profile.looking_for : [];
    const title = profile.title?.trim() || this.roleLabel(profile.role);

    return {
      id: profile.id,
      profileType: profile.role,
      displayName: profile.display_name,
      title,
      location: profile.location ?? 'France',
      stage: projectStageLabel('mvp'),
      sector: this.inferSector([...skills, ...lookingFor, title]),
      bio: profile.bio?.trim() ?? '',
      skills,
      match: 0,
      initials: this.initials(profile.display_name),
      photoURL: profile.photo_url ?? undefined,
      verified: Boolean(profile.verified_at),
      availableNow: (profile.availability_label ?? '').toLowerCase().includes('disponible'),
      availabilityLabel: profile.availability_label?.trim() ?? '',
      investmentReadiness: profile.investment_readiness ?? undefined,
      associateDetails: parseAssociateDetails(profile.associate_details),
      lookingFor,
      about: profile.bio?.trim() ?? '',
      projectSummary: profile.role === 'talent'
        ? 'Cet associé souhaite rejoindre un projet aligné avec ses compétences.'
        : 'Ce porteur de projet présente une opportunité à découvrir.',
      experienceSummary: '',
      quickInfo: [
        { label: 'Type de profil', value: this.roleLabel(profile.role) },
        { label: 'Localisation', value: profile.location ?? 'France' },
        ...(profile.availability_label ? [{ label: 'Disponibilité', value: profile.availability_label }] : []),
        ...(profile.ma_sector ? [{ label: 'Secteur M&A', value: profile.ma_sector }] : []),
        ...(profile.ma_budget ? [{ label: profile.role === 'seller' ? 'Ordre de grandeur' : 'Budget', value: profile.ma_budget }] : []),
        ...(profile.ma_region ? [{ label: 'Région visée', value: profile.ma_region }] : []),
      ],
    };
  }

  private mapProjectRowToMarketplaceProfile(project: SupabaseProjectRow, owner?: SupabaseProfileRow | null): MarketplaceProfile {
    const projectName = project.name;
    const ownerName = owner?.display_name ?? 'Fondateur';
    const skills = project.skills_needed?.length ? project.skills_needed : project.looking_for?.length ? project.looking_for : [];
    const stage = this.stageLabel(project.stage);

    return {
      id: project.id,
      projectId: project.id,
      profileType: 'entrepreneur',
      displayName: projectName,
      title: `Fondateur · ${ownerName}`,
      location: project.location ?? owner?.location ?? 'France',
      stage,
      sector: project.sector ?? 'Tech',
      bio: project.description ?? '',
      skills,
      match: 0,
      initials: this.initials(projectName),
      photoURL: owner?.photo_url ?? undefined,
      availableNow: true,
      availabilityLabel: '',
      lookingFor: project.looking_for?.length ? project.looking_for : [],
      about: project.description ?? '',
      projectSummary: project.description ?? '',
      experienceSummary: owner?.bio?.trim() ?? '',
      quickInfo: [
        { label: 'Secteur', value: project.sector ?? 'A preciser' },
        { label: 'Stade', value: stage },
        { label: 'Recherche', value: skills.slice(0, 3).join(', ') },
        { label: 'Localisation', value: project.location ?? owner?.location ?? 'France' },
        ...(project.open_to_equity ? [{ label: 'Associé avec apport', value: 'Possible' }] : []),
      ],
      openToEquity: project.open_to_equity ?? false,
      hasConfidential: project.has_confidential_details ?? false,
      ndaRequired: project.nda_required ?? false,
      ndaOptions: parseNdaOptions(project.nda_options),
      ownerName,
      projectDetails: parseProjectDetails(project.project_details),
      logoUrl: project.logo_url ?? undefined,
      featured: isFeaturedProjectPlan(owner?.plan),
      verified: Boolean(owner?.verified_at),
    };
  }

  private roleLabel(role: ProfileType): string {
    return PROFILE_TYPE_LABELS[role];
  }

  private stageLabel(stage: string | null): string {
    return projectStageLabel(stage) || projectStageLabel('mvp');
  }

  private inferSector(values: string[]): string {
    const text = values.join(' ').toLowerCase();

    if (text.includes('sante') || text.includes('health')) {
      return 'Sante';
    }

    if (text.includes('commerce') || text.includes('sales')) {
      return 'Commerce';
    }

    if (text.includes('finance') || text.includes('ma')) {
      return 'Finance';
    }

    if (text.includes('marketing') || text.includes('growth')) {
      return 'Marketing';
    }

    return 'Tech';
  }

  private initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
    return parts.length > 0 ? parts.map(part => part[0]?.toUpperCase() ?? '').join('') : 'GF';
  }

  // Côtés du membre connecté (compte multi-usages) : ses compétences s'il veut rejoindre un projet, son projet s'il en a un.
  private async loadViewerSides(): Promise<ViewerSide[]> {
    await this.auth.ensureSessionReady();
    const user = this.auth.currentUser();
    const sides: ViewerSide[] = [];

    if (user && offersAssociateProfile(user)) {
      sides.push({
        kind: 'talent',
        talent: {
          offers: [...(user.skills ?? []), user.profileTitle ?? ''],
          text: user.bio,
          location: user.location,
          sectors: associateSectorLabels(user.associateDetails?.sectors),
          availableNow: (user.availabilityLabel ?? '').toLowerCase().includes('disponible'),
          investment: user.investmentReadiness,
          investor: isInvestorAssociate(user.associateDetails),
        },
      });
    }

    if (user && hasUsage(user, 'projet')) {
      const project = await this.projects.getOwnedProject(user.uid);
      sides.push({
        kind: 'project',
        project: {
          needs: [...(project?.skillsNeeded ?? []), ...(project?.lookingFor ?? []), ...(user.lookingFor ?? [])],
          sector: project?.sector,
          location: project?.location || user.location,
          openToEquity: project?.openToEquity,
        },
      });
    }

    return sides;
  }

  // Score calculé uniquement entre un projet et un talent ; sinon le profil n'a pas de score (matchReasons absent).
  private withCompatibility(profile: MarketplaceProfile, sides: ViewerSide[]): MarketplaceProfile {
    const viewer = sides.find(side => (side.kind === 'project') === (profile.profileType === 'talent')) ?? null;
    if (viewer?.kind === 'project' && profile.profileType === 'talent') {
      const talent: TalentSide = {
        offers: [...profile.skills, profile.title],
        text: profile.bio,
        location: profile.location,
        sectors: associateSectorLabels(profile.associateDetails?.sectors),
        availableNow: profile.availableNow,
        investment: profile.investmentReadiness,
        investor: isInvestorAssociate(profile.associateDetails),
      };
      const result = computeCompatibility(viewer.project, talent);
      return { ...profile, match: result.score, matchReasons: result.reasons };
    }

    if (viewer?.kind === 'talent' && profile.profileType === 'entrepreneur') {
      const project: ProjectSide = {
        needs: [...profile.skills, ...profile.lookingFor],
        sector: profile.sector,
        location: profile.location,
        openToEquity: profile.openToEquity,
      };
      const result = computeCompatibility(project, viewer.talent);
      return { ...profile, match: result.score, matchReasons: result.reasons };
    }

    return { ...profile, match: 0, matchReasons: undefined };
  }
}


type ViewerSide = { kind: 'project'; project: ProjectSide } | { kind: 'talent'; talent: TalentSide };
