import { closedListError } from '../config/sectors';
import { ProDetails, ProDetailsRow, parseProDetails, proDetailsToRow } from '../config/pro-details';
import { AssociateDetails, AssociateDetailsRow, associateDetailsToRow, isInvestorAssociate, parseAssociateDetails } from '../config/associate-details';
import { SUPPORT_EMAIL } from '../config/offers';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { User as SupabaseAuthUser } from '@supabase/supabase-js';
import { SupabaseProfileInsert, SupabaseProfileRow, SupabaseProjectInsert, PROFILE_COLUMNS } from '../models/supabase-database.model';
import { InvestmentReadiness, MaFieldsPurpose, Plan, ProCategory, ProfileType, Usage, User, isAssociateProfileComplete, primaryProfileType, usagesOf, usesTeamMarketplace } from '../models/user.model';
import { validateRegistrationEmail } from '../validators/email-policy.validator';
import { SupabaseService } from './supabase.service';

const USERS_STORAGE_KEY = 'gofounders.mock.users';
const SESSION_STORAGE_KEY = 'gofounders.mock.session';

interface StoredUserRecord {
  uid: string;
  email: string;
  password: string;
  displayName: string;
  photoURL?: string;
  location: string;
  profileType: ProfileType;
  usages?: Usage[];
  investmentReadiness?: InvestmentReadiness;
  associateOfferedAt?: string;
  associateStartedAt?: string;
  profileTitle?: string;
  bio?: string;
  skills?: string[];
  lookingFor?: string[];
  availabilityLabel?: string;
  maSector?: string;
  maBudget?: string;
  maRegion?: string;
  maFieldsPurpose?: MaFieldsPurpose;
  githubUrl?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  plan: Plan;
  maAccess: boolean;
  maAccessExpiresAt?: string;
  buyerPlusUntil?: string;
  proDirectoryUntil?: string;
  proAccountUntil?: string;
  proCategory?: ProCategory;
  proDetails?: ProDetails;
  associateDetails?: AssociateDetails;
  isAdmin?: boolean;
  stripeCustomerId?: string;
  createdAt: string;
  lastActive: string;
  profileComplete: number;
  verified: boolean;
  // Mode démo : inscription dont le code reçu par e-mail n'a pas encore été saisi.
  emailPending?: boolean;
}

export interface SignInPayload {
  email: string;
  password: string;
}

export interface SignUpPayload {
  email: string;
  password: string;
  displayName: string;
  location: string;
  // Compte pro (type à part) ; pour un membre, déduit du premier usage (primaryProfileType).
  profileType: ProfileType;
  // Usages choisis à l'inscription (« Vous êtes plutôt… ») : personnalisation, aucun droit.
  usages: Usage[];
  projectName?: string;
  projectSector?: string;
  projectStage?: string;
  talentHeadline?: string;
  talentSkill?: string;
  talentAvailability?: boolean;
  maSector?: string;
  maBudget?: string;
  maRegion?: string;
  // Reprendre et céder : société à céder, transférée dans un brouillon d'annonce (route_signup_ma_fields).
  cessionSector?: string;
  cessionBudget?: string;
  cessionRegion?: string;
  proCategory?: ProCategory;
  // Pro : nom du cabinet ou de l'activité, affiché comme intitulé du profil.
  proCompany?: string;
  // Choix rapides de l'inscription (listes fermées) : fiche d'associé et fiche de pro.
  associateDetails?: AssociateDetails;
  proDetails?: ProDetails;
  // Porteur de projet ou associé : accord pour apparaître de façon anonyme sur /associes.
}

export interface AuthResult {
  success: boolean;
  message?: string;
}

export interface UpdateProfilePayload {
  displayName: string;
  location: string;
  profileTitle: string;
  bio: string;
  skills: string[];
  lookingFor: string[];
  availabilityLabel: string;
  // Associés : prêt à entrer au capital avec un apport (null = non précisé) ; absent = inchangé.
  investmentReadiness?: InvestmentReadiness | null;
  // Enregistrement depuis « Mon profil d'associé » : marque le profil d'associé comme commencé (onglet conservé).
  associateStarted?: boolean;
  maSector?: string;
  maBudget?: string;
  maRegion?: string;
  // « Ma recherche de reprise » enregistrée : les champs secteur / budget / région décrivent la recherche.
  maFieldsPurpose?: 'reprise';
  // Pros uniquement : métier affiché dans l'annuaire.
  proCategory?: ProCategory | '';
  proDetails?: ProDetails;
  associateDetails?: AssociateDetails;
  githubUrl: string;
  linkedinUrl: string;
  websiteUrl: string;
  photoURL?: string;
}

// Photo obligatoire pour apparaître dans la recherche des associés (2026-12-10-photo-associes.sql).
export const PHOTO_REQUIRED_MESSAGE = 'Ajoutez une photo de vous pour rendre votre profil visible : les porteurs de projet veulent savoir avec qui ils s’associent.';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly router = inject(Router);
  private readonly supabase = inject(SupabaseService);
  private readonly _currentUser = signal<User | null>(null);
  private readonly readyPromise: Promise<void>;

  readonly currentUser = this._currentUser.asReadonly();
  readonly isAuthenticated = computed(() => this._currentUser() !== null);
  readonly plan = computed(() => this._currentUser()?.plan ?? 'FREE');
  readonly hasMaAccess = computed(() => this._currentUser()?.maAccess ?? false);
  readonly isAdmin = computed(() => this._currentUser()?.isAdmin ?? false);
  readonly initials = computed(() => this.computeInitials(this._currentUser()?.displayName ?? ''));

  constructor() {
    this.readyPromise = this.restoreSession();

    if (this.supabase.isConfigured) {
      this.supabase.client.auth.onAuthStateChange((_event, session) => {
        void this.syncSupabaseAuthUser(session?.user ?? null);
      });
    }
  }

  async ensureSessionReady(): Promise<void> {
    await this.readyPromise;
  }

  isProOrAbove(): boolean {
    const activePlan = this.plan();
    return activePlan === 'PRO' || activePlan === 'PREMIUM';
  }

  isPremium(): boolean {
    return this.plan() === 'PREMIUM';
  }

  setUser(user: User | null): void {
    this._currentUser.set(user);
  }

  async signIn(payload: SignInPayload, returnUrl?: string | null): Promise<AuthResult> {
    if (this.supabase.isConfigured) {
      return this.signInWithSupabase(payload, returnUrl);
    }

    return this.signInLocally(payload, returnUrl);
  }

  async signUp(payload: SignUpPayload, returnUrl?: string | null): Promise<AuthResult> {
    const emailPolicy = validateRegistrationEmail(payload.email);

    if (!emailPolicy.valid) {
      return {
        success: false,
        message: emailPolicy.message ?? 'Email refuse.',
      };
    }

    if (this.supabase.isConfigured) {
      return this.signUpWithSupabase(payload, returnUrl);
    }

    return this.signUpLocally(payload, returnUrl);
  }

  // Recharge le profil après un changement de droits fait côté serveur (paiement simulé ou webhook Stripe).
  async reloadCurrentProfile(): Promise<boolean> {
    const activeUser = this._currentUser();

    if (!activeUser || !this.supabase.isConfigured) {
      return false;
    }

    return this.loadSupabaseProfile(activeUser.uid);
  }

  // Mode local sans Supabase uniquement : applique les droits d'un paiement simulé.
  applyLocalEntitlements(entitlements: {
    plan?: Exclude<Plan, 'FREE'>;
    maAccess?: boolean;
    maAccessExpiresAt?: string;
    buyerPlusUntil?: string;
    proDirectoryUntil?: string;
    proAccountUntil?: string;
  }): boolean {
    const activeUser = this._currentUser();

    if (!activeUser || this.supabase.isConfigured) {
      return false;
    }

    const users = this.readUsers();
    const userIndex = users.findIndex(user => user.uid === activeUser.uid);

    if (userIndex < 0) {
      return false;
    }

    const updatedUser: StoredUserRecord = {
      ...users[userIndex],
      ...entitlements,
      lastActive: new Date().toISOString(),
    };

    users[userIndex] = updatedUser;
    this.writeUsers(users);
    this.setAuthenticatedUser(updatedUser);

    return true;
  }

  async updateProfile(payload: UpdateProfilePayload): Promise<AuthResult> {
    if (this.supabase.isConfigured) {
      return this.updateProfileWithSupabase(payload);
    }

    return this.updateProfileLocally(payload);
  }

  // Code reçu par e-mail après l'inscription (page /confirmer-email) : l'email est confirmé et la session ouverte.
  async confirmEmail(email: string, code: string, returnUrl?: string | null): Promise<AuthResult> {
    const address = email.trim().toLowerCase();

    if (!this.supabase.isConfigured) {
      return this.confirmEmailLocally(address, returnUrl);
    }

    const { data, error } = await this.supabase.client.auth.verifyOtp({ email: address, token: code, type: 'email' });

    if (error || !data.user) {
      return {
        success: false,
        message: error?.code === 'otp_expired' || error?.status === 403
          ? 'Code incorrect ou expiré. Vérifiez-le, ou demandez un nouveau code'
          : authErrorMessage(error, 'Vérification impossible pour le moment. Réessayez dans quelques minutes'),
      };
    }

    if (!(await this.loadSupabaseProfile(data.user.id, data.user))) {
      return { success: false, message: 'Email confirmé, mais profil Foundeel introuvable. Écrivez-nous depuis la page contact' };
    }

    await this.router.navigateByUrl(this.resolvePostAuthUrl(returnUrl));
    return { success: true };
  }

  // Même réponse que le compte existe ou non, pour ne pas révéler les emails inscrits.
  async resendConfirmationCode(email: string): Promise<AuthResult> {
    if (!this.supabase.isConfigured) {
      return { success: true, message: 'Mode démonstration : aucun e-mail n’est envoyé, saisissez 6 chiffres au choix' };
    }

    const { error } = await this.supabase.client.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });

    return error
      ? { success: false, message: authErrorMessage(error, 'Envoi impossible pour le moment. Réessayez dans quelques minutes') }
      : { success: true, message: 'Un nouveau code vient de partir. Seul le dernier code reçu est valable' };
  }

  private async openEmailConfirmation(email: string, returnUrl?: string | null, fromLogin = false): Promise<AuthResult> {
    await this.router.navigate(['/confirmer-email'], {
      queryParams: { email, ...(fromLogin ? { connexion: '1' } : {}), ...(returnUrl ? { returnUrl } : {}) },
    });
    return { success: true };
  }

  private async confirmEmailLocally(email: string, returnUrl?: string | null): Promise<AuthResult> {
    const users = this.readUsers();
    const user = users.find(candidate => candidate.email === email && candidate.emailPending);

    if (!user) {
      return { success: false, message: 'Aucun compte en attente de confirmation avec cet email' };
    }

    user.emailPending = false;
    user.lastActive = new Date().toISOString();
    this.writeUsers(users);
    this.setAuthenticatedUser(user);
    await this.router.navigateByUrl(this.resolvePostAuthUrl(returnUrl));
    return { success: true };
  }

  // Envoie l'email de réinitialisation ; le lien ramène sur /reinitialiser-mot-de-passe.
  // Réponse identique que le compte existe ou non, pour ne pas révéler les emails inscrits.
  async requestPasswordReset(email: string): Promise<AuthResult> {
    if (!this.supabase.isConfigured) {
      return { success: true, message: 'Mode démonstration : aucun e-mail n’est envoyé. Sur le site, vous recevrez un lien pour choisir un nouveau mot de passe' };
    }

    const { error } = await this.supabase.client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reinitialiser-mot-de-passe`,
    });

    if (error?.status === 429) {
      return { success: false, message: 'Trop de demandes. Réessayez dans quelques minutes' };
    }

    return {
      success: true,
      message: 'Si un compte existe avec cet email, vous allez recevoir un lien pour choisir un nouveau mot de passe',
    };
  }

  // Session de récupération ouverte par le lien de l'email (lu automatiquement dans l'URL par Supabase).
  async hasRecoverySession(): Promise<boolean> {
    if (!this.supabase.isConfigured) {
      return false;
    }

    const { data } = await this.supabase.client.auth.getSession();
    return !!data.session;
  }

  // context : 'reset' depuis le lien « mot de passe oublié », 'settings' depuis /parametres.
  async updatePassword(password: string, context: 'reset' | 'settings' = 'reset'): Promise<AuthResult> {
    if (!this.supabase.isConfigured) {
      return { success: false, message: 'Mode démonstration : le mot de passe ne peut pas être modifié' };
    }

    // Même nettoyage qu'à la connexion (signIn), pour que le nouveau mot de passe fonctionne ensuite.
    const { error } = await this.supabase.client.auth.updateUser({ password: password.trim() });

    if (error) {
      return {
        success: false,
        message: error.code === 'same_password'
          ? "Choisissez un mot de passe différent de l'ancien."
          : error.code === 'weak_password'
            ? 'Mot de passe refusé : il ne respecte pas les critères de sécurité.'
            : error.code === 'reauthentication_needed'
              ? 'Par sécurité, reconnectez-vous puis réessayez (ou utilisez « Mot de passe oublié » sur la page de connexion).'
              : context === 'settings'
                ? 'Impossible de modifier le mot de passe pour le moment. Réessayez dans quelques minutes.'
                : 'Le lien a expiré ou est invalide. Refaites une demande de réinitialisation.',
      };
    }

    return { success: true };
  }

  // Changement d'email : Supabase envoie un lien de confirmation (aux deux adresses si
  // « Secure email change » est activé) ; l'email ne change qu'après confirmation.
  async updateEmail(email: string): Promise<AuthResult> {
    if (!this.supabase.isConfigured) {
      return { success: false, message: 'Mode démonstration : l’adresse e-mail ne peut pas être modifiée' };
    }

    const policy = validateRegistrationEmail(email);
    if (!policy.valid) {
      return { success: false, message: policy.message ?? 'Adresse email refusée.' };
    }

    const { error } = await this.supabase.client.auth.updateUser(
      { email: email.trim().toLowerCase() },
      { emailRedirectTo: `${window.location.origin}/parametres` }
    );

    if (error) {
      return {
        success: false,
        message: error.code === 'email_exists'
          ? 'Cette adresse est déjà utilisée par un autre compte.'
          : error.status === 429
            ? 'Trop de demandes. Réessayez dans quelques minutes'
            : "Impossible de modifier l'email pour le moment.",
      };
    }

    return {
      success: true,
      message: 'Un lien de confirmation vient d’être envoyé. Votre email changera une fois le lien ouvert (vérifiez aussi votre ancienne adresse).',
    };
  }

  // Visibilité dans la recherche (colonne is_visible, 2026-10-12-parametres.sql).
  async getProfileVisibility(): Promise<boolean | null> {
    const user = this._currentUser();
    if (!user || !this.supabase.isConfigured) {
      return null;
    }

    const { data, error } = await this.supabase.client.from('profiles').select('is_visible').eq('id', user.uid).maybeSingle();
    return error || !data ? null : (data as { is_visible: boolean }).is_visible;
  }

  async setProfileVisibility(isVisible: boolean): Promise<AuthResult> {
    const user = this._currentUser();
    if (!user || !this.supabase.isConfigured) {
      return { success: false, message: 'Mode démonstration : la visibilité ne peut pas être modifiée' };
    }

    const { error } = await this.supabase.client.from('profiles').update({ is_visible: isVisible }).eq('id', user.uid);
    return error
      ? { success: false, message: 'Impossible de modifier la visibilité pour le moment.' }
      : { success: true, message: isVisible ? 'Votre profil apparaît de nouveau dans la recherche.' : 'Votre profil est masqué de la recherche.' };
  }


  // Objectifs du membre (Paramètres) : personnalisation seulement, aucun droit (2026-11-13-compte-multi-usages.sql).
  async setUsages(usages: Usage[]): Promise<AuthResult> {
    const user = this._currentUser();
    const cleaned = Array.from(new Set(usages));
    if (!user || user.profileType === 'pro') {
      return { success: false, message: 'Les objectifs ne concernent pas les comptes professionnels.' };
    }
    if (cleaned.length === 0) {
      return { success: false, message: 'Choisissez au moins un objectif.' };
    }

    if (this.supabase.isConfigured) {
      const { error } = await this.supabase.client.from('profiles').update({ usages: cleaned }).eq('id', user.uid);
      if (error) {
        return { success: false, message: 'Impossible d’enregistrer vos choix pour le moment.' };
      }
    } else {
      const users = this.readUsers();
      const index = users.findIndex(entry => entry.uid === user.uid);
      if (index >= 0) {
        users[index] = { ...users[index], usages: cleaned };
        this.writeUsers(users);
      }
    }

    this._currentUser.set({ ...user, usages: cleaned });
    return { success: true, message: 'Vos objectifs sont enregistrés.' };
  }

  // Objectif ajouté après une action confirmée (projet publié, annonce déposée, dossier débloqué). Avec Supabase,
  // les déclencheurs l'ont déjà ajouté : on recharge le profil. En mode local, on l'ajoute ici.
  async noteActionUsage(usage: Usage): Promise<void> {
    const user = this._currentUser();
    if (!user || user.profileType === 'pro' || usagesOf(user).includes(usage)) {
      return;
    }

    if (this.supabase.isConfigured) {
      await this.reloadCurrentProfile();
      return;
    }

    const usages = [...usagesOf(user), usage];
    this.updateLocalUser(user.uid, { usages });
    this._currentUser.set({ ...user, usages });
  }

  // « Proposer mon profil aux porteurs de projet » : choix explicite (set_associate_offer). Proposer ajoute l'objectif
  // « Rejoindre un projet » et exige au moins une compétence (ou un apport, associé investisseur) ; retirer ne touche pas aux objectifs.
  async setAssociateOffer(offer: boolean): Promise<AuthResult> {
    const user = this._currentUser();
    if (!user || user.profileType === 'pro') {
      return { success: false, message: 'Réservé aux membres.' };
    }

    if (offer && !isAssociateProfileComplete(user)) {
      return { success: false, message: 'Complétez votre profil d’associé (intitulé, compétence ou apport, présentation d’au moins 50 caractères) pour le rendre visible.' };
    }

    if (offer && !user.photoURL?.trim()) {
      return { success: false, message: PHOTO_REQUIRED_MESSAGE };
    }

    if (this.supabase.isConfigured) {
      const { error } = await this.supabase.client.rpc('set_associate_offer', { p_offer: offer });
      if (error) {
        return { success: false, message: error.message.includes('PROFIL_ASSOCIE_INCOMPLET')
          ? 'Complétez votre profil d’associé (intitulé, compétence ou apport, présentation d’au moins 50 caractères) pour le rendre visible.'
          : error.message.includes('PHOTO_REQUISE')
            ? PHOTO_REQUIRED_MESSAGE
            : 'Impossible d’enregistrer ce choix pour le moment.' };
      }
      await this.reloadCurrentProfile();
    } else {
      const usages = offer && !usagesOf(user).includes('associe') ? [...usagesOf(user), 'associe' as Usage] : usagesOf(user);
      const associateOfferedAt = offer ? user.associateOfferedAt ?? new Date().toISOString() : undefined;
      this.updateLocalUser(user.uid, { usages, associateOfferedAt });
      this._currentUser.set({ ...user, usages, associateOfferedAt });
    }

    return { success: true, message: offer ? 'Votre profil est visible, sur la page publique comme dans la recherche des membres.' : 'Votre profil n’apparaît plus, ni sur la page publique ni dans la recherche.' };
  }

  private updateLocalUser(uid: string, changes: Pick<Partial<StoredUserRecord>, 'usages' | 'associateOfferedAt'>): void {
    const users = this.readUsers();
    const index = users.findIndex(entry => entry.uid === uid);
    if (index >= 0) {
      users[index] = { ...users[index], ...changes };
      this.writeUsers(users);
    }
  }

  // E-mails de nouveaux messages (colonne email_notifications, 2026-10-28-lancement.sql).
  async getEmailNotifications(): Promise<boolean | null> {
    const user = this._currentUser();
    if (!user) {
      return null;
    }
    // Mode démo : le réglage est gardé dans le navigateur (activé par défaut, comme dans Supabase).
    if (!this.supabase.isConfigured) {
      return localStorage.getItem(`gofounders.mock.email-notifications.${user.uid}`) !== 'off';
    }

    const { data, error } = await this.supabase.client.from('profiles').select('email_notifications').eq('id', user.uid).maybeSingle();
    return error || !data ? null : (data as { email_notifications: boolean }).email_notifications;
  }

  async setEmailNotifications(enabled: boolean): Promise<AuthResult> {
    const user = this._currentUser();
    if (!user) {
      return { success: false, message: 'Connectez-vous pour modifier ce réglage.' };
    }

    const message = enabled ? 'Vous serez prévenu par e-mail de vos nouveaux messages.' : 'Vous ne recevrez plus d’e-mail pour les nouveaux messages.';
    if (!this.supabase.isConfigured) {
      localStorage.setItem(`gofounders.mock.email-notifications.${user.uid}`, enabled ? 'on' : 'off');
      return { success: true, message };
    }

    const { error } = await this.supabase.client.from('profiles').update({ email_notifications: enabled }).eq('id', user.uid);
    return error
      ? { success: false, message: 'Impossible de modifier ce réglage pour le moment.' }
      : { success: true, message };
  }

  // Suppression définitive du compte et de ses données (fonction Supabase delete_my_account).
  async deleteAccount(): Promise<AuthResult> {
    if (!this.supabase.isConfigured) {
      const user = this._currentUser();
      this.writeUsers(this.readUsers().filter(stored => stored.uid !== user?.uid));
      await this.signOut({ compteSupprime: '1' });
      return { success: true };
    }

    const userId = this._currentUser()?.uid;
    if (userId) {
      // Avant la suppression du compte : ensuite, la session ne permet plus d'accéder au stockage.
      await this.removeAvatarFiles(userId);
      await this.removeProjectLogoFiles(userId);
      await this.removeListingCoverFiles(userId);
    }

    const { error } = await this.supabase.client.rpc('delete_my_account');

    if (error) {
      return { success: false, message: `La suppression a échoué. Réessayez ou contactez ${SUPPORT_EMAIL}.` };
    }

    await this.signOut({ compteSupprime: '1' });
    return { success: true };
  }

  async signOut(connexionQueryParams?: Record<string, string>): Promise<void> {
    if (this.supabase.isConfigured) {
      await this.supabase.client.auth.signOut();
    }

    this._currentUser.set(null);
    this.removeSession();
    await this.router.navigate(['/connexion'], { queryParams: connexionQueryParams });
  }

  private async signInWithSupabase(payload: SignInPayload, returnUrl?: string | null): Promise<AuthResult> {
    const email = payload.email.trim().toLowerCase();
    const password = payload.password.trim();
    const { data, error } = await this.supabase.client.auth.signInWithPassword({ email, password });

    if (error?.code === 'email_not_confirmed') {
      return this.openEmailConfirmation(email, returnUrl, true);
    }

    if (error || !data.user) {
      return { success: false, message: authErrorMessage(error, 'Email ou mot de passe incorrect') };
    }

    if (!data.user.email_confirmed_at) {
      await this.supabase.client.auth.signOut();
      return this.openEmailConfirmation(email, returnUrl, true);
    }

    const loaded = await this.loadSupabaseProfile(data.user.id, data.user);

    if (!loaded) {
      return {
        success: false,
        message: 'Compte reconnu, mais profil Foundeel introuvable. Écrivez-nous depuis la page contact',
      };
    }

    await this.router.navigateByUrl(this.resolvePostAuthUrl(returnUrl));
    return { success: true };
  }

  private async signUpWithSupabase(payload: SignUpPayload, returnUrl?: string | null): Promise<AuthResult> {
    const email = payload.email.trim().toLowerCase();
    const password = payload.password.trim();
    const { data, error } = await this.supabase.client.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: payload.displayName.trim(),
          profile_type: payload.profileType,
          usages: payload.profileType === 'pro' ? [] : payload.usages,
          location: payload.location.trim(),
          profile_title: this.buildInitialProfileTitle(payload) ?? '',
          skills: this.buildInitialSkills(payload) ?? [],
          looking_for: this.buildInitialLookingFor(payload) ?? [],
          availability_label: this.has(payload, 'associe') && payload.talentAvailability ? 'Disponible rapidement' : '',
          project_name: payload.projectName?.trim() ?? '',
          project_sector: payload.projectSector?.trim() ?? '',
          project_stage: payload.projectStage?.trim() ?? 'mvp',
          ma_sector: this.initialMaField(payload, payload.maSector) ?? '',
          ma_budget: this.initialMaField(payload, payload.maBudget) ?? '',
          ma_region: this.initialMaField(payload, payload.maRegion) ?? '',
          // Recherche de reprise (profil) ou société à céder (brouillon d'annonce) : route_signup_ma_fields.
          ma_purpose: this.maPurpose(payload) ?? '',
          cession_sector: this.cleanOptionalText(payload.cessionSector) ?? '',
          cession_budget: this.cleanOptionalText(payload.cessionBudget) ?? '',
          cession_region: this.cleanOptionalText(payload.cessionRegion) ?? '',
          pro_category: payload.profileType === 'pro' ? payload.proCategory ?? '' : '',
          ...this.signupDetailsRows(payload),
        },
      },
    });

    if (error || !data.user) {
      return {
        success: false,
        message: authErrorMessage(error, 'Création du compte impossible. Réessayez dans quelques minutes'),
      };
    }

    if (!data.session || !data.user.email_confirmed_at) {
      if (data.session) {
        await this.supabase.client.auth.signOut();
      }

      // Email déjà inscrit et confirmé : Supabase répond sans erreur et n'envoie rien (aucune identité renvoyée).
      if (data.user.identities?.length === 0) {
        return { success: false, message: ACCOUNT_EXISTS_MESSAGE };
      }

      return this.openEmailConfirmation(email, returnUrl);
    }

    const { profile, errorMessage } = await this.saveSupabaseProfileAfterSignUp(data.user.id, email, payload);

    if (!profile) {
      return {
        success: false,
        message: errorMessage ?? 'Compte cree, mais profil impossible a enregistrer.',
      };
    }

    if (this.has(payload, 'projet') && this.cleanOptionalText(payload.projectName)) {
      await this.createInitialProject(profile.id, payload);
    }

    this._currentUser.set(this.toRuntimeUserFromSupabaseProfile(profile, data.user));
    await this.router.navigateByUrl(this.resolvePostAuthUrl(returnUrl));

    return { success: true };
  }

  private async saveSupabaseProfileAfterSignUp(
    userId: string,
    email: string,
    payload: SignUpPayload
  ): Promise<{ profile: SupabaseProfileRow | null; errorMessage?: string }> {
    const { data: existingProfile } = await this.supabase.client
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle();

    if (existingProfile) {
      const { data, error } = await this.supabase.client
        .from('profiles')
        .update({
          display_name: payload.displayName.trim(),
          location: payload.location.trim(),
          title: this.buildInitialProfileTitle(payload) ?? null,
          skills: this.buildInitialSkills(payload) ?? [],
          looking_for: this.buildInitialLookingFor(payload) ?? [],
          availability_label: this.has(payload, 'associe') && payload.talentAvailability ? 'Disponible rapidement' : null,
          ma_sector: this.initialMaField(payload, payload.maSector) ?? null,
          ma_budget: this.initialMaField(payload, payload.maBudget) ?? null,
          ma_region: this.initialMaField(payload, payload.maRegion) ?? null,
          ...this.signupDetailsRows(payload),
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select(PROFILE_COLUMNS)
        .single();

      return {
        profile: data as SupabaseProfileRow | null,
        errorMessage: error?.message,
      };
    }

    const profileInsert = this.buildSupabaseProfileInsert(userId, email, payload);
    const { data, error } = await this.supabase.client
      .from('profiles')
      .insert(profileInsert)
      .select(PROFILE_COLUMNS)
      .single();

    return {
      profile: data as SupabaseProfileRow | null,
      errorMessage: error?.message,
    };
  }

  private async updateProfileWithSupabase(payload: UpdateProfilePayload): Promise<AuthResult> {
    const activeUser = this._currentUser();

    if (!activeUser) {
      return {
        success: false,
        message: 'Vous devez etre connecte pour modifier votre profil.',
      };
    }

    let photoUrl = payload.photoURL?.trim() || null;

    if (photoUrl?.startsWith('data:image/')) {
      const uploadedPhotoUrl = await this.uploadAvatar(activeUser.uid, photoUrl);
      photoUrl = uploadedPhotoUrl ?? activeUser.photoURL ?? null;
    }

    if (!photoUrl && activeUser.photoURL) {
      // Photo retirée : le fichier n'est plus utilisé.
      await this.removeAvatarFiles(activeUser.uid);
    }

    const { data, error } = await this.supabase.client
      .from('profiles')
      .update({
        display_name: payload.displayName.trim(),
        location: this.cleanOptionalText(payload.location) ?? null,
        title: this.cleanOptionalText(payload.profileTitle) ?? null,
        bio: this.cleanOptionalText(payload.bio) ?? null,
        skills: this.cleanTags(payload.skills) ?? [],
        looking_for: this.cleanTags(payload.lookingFor) ?? [],
        availability_label: this.cleanOptionalText(payload.availabilityLabel) ?? null,
        ...(payload.investmentReadiness !== undefined ? { investment_readiness: payload.investmentReadiness } : {}),
        ...(payload.associateStarted && !activeUser.associateStartedAt ? { associate_started_at: new Date().toISOString() } : {}),
        // Recherche de reprise : modifiée seulement quand le bloc est enregistré (sinon conservée telle quelle).
        ...(payload.maSector !== undefined ? {
          ma_sector: this.cleanOptionalText(payload.maSector) ?? null,
          ma_budget: this.cleanOptionalText(payload.maBudget) ?? null,
          ma_region: this.cleanOptionalText(payload.maRegion) ?? null,
        } : {}),
        ...(payload.maFieldsPurpose ? { ma_fields_purpose: payload.maFieldsPurpose } : {}),
        ...(payload.proCategory !== undefined ? { pro_category: payload.proCategory || null } : {}),
        ...(payload.proDetails ? { pro_details: proDetailsToRow(payload.proDetails) } : {}),
        ...(payload.associateDetails ? { associate_details: associateDetailsToRow(payload.associateDetails) } : {}),
        github_url: this.cleanOptionalText(payload.githubUrl) ?? null,
        linkedin_url: this.cleanOptionalText(payload.linkedinUrl) ?? null,
        website_url: this.cleanOptionalText(payload.websiteUrl) ?? null,
        photo_url: photoUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', activeUser.uid)
      .select(PROFILE_COLUMNS)
      .single();

    if (error || !data) {
      return {
        success: false,
        message: closedListError(error?.message) ?? error?.message ?? 'Impossible de sauvegarder le profil.',
      };
    }

    this._currentUser.set(this.toRuntimeUserFromSupabaseProfile(data));
    return { success: true };
  }

  private async restoreSession(): Promise<void> {
    if (!this.supabase.isConfigured) {
      this.restoreLocalSession();
      return;
    }

    const { data } = await this.supabase.client.auth.getSession();
    await this.syncSupabaseAuthUser(data.session?.user ?? null);
  }

  private restoreLocalSession(): void {
    const sessionUserId = this.readSessionUserId();

    if (!sessionUserId) {
      return;
    }

    const storedUser = this.readUsers().find(user => user.uid === sessionUserId);

    if (!storedUser) {
      this.removeSession();
      return;
    }

    this._currentUser.set(this.toRuntimeUser(storedUser));
  }

  private async syncSupabaseAuthUser(authUser: SupabaseAuthUser | null): Promise<void> {
    if (!authUser) {
      this._currentUser.set(null);
      return;
    }

    await this.loadSupabaseProfile(authUser.id, authUser);
  }

  private async loadSupabaseProfile(userId: string, authUser?: SupabaseAuthUser): Promise<boolean> {
    const { data, error } = await this.supabase.client
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      this._currentUser.set(null);
      return false;
    }

    const profile = data ?? (authUser ? await this.createSupabaseProfileFromAuthUser(authUser) : null);

    if (!profile) {
      this._currentUser.set(null);
      return false;
    }

    this._currentUser.set(this.toRuntimeUserFromSupabaseProfile(profile, authUser));
    return true;
  }

  private async createSupabaseProfileFromAuthUser(authUser: SupabaseAuthUser): Promise<SupabaseProfileRow | null> {
    const metadata = authUser.user_metadata as Record<string, unknown>;
    const email = authUser.email?.trim().toLowerCase() ?? '';
    const profileInsert: SupabaseProfileInsert = {
      id: authUser.id,
      email,
      display_name: this.readMetadataText(metadata, 'display_name') ?? this.deriveDisplayNameFromEmail(email),
      role: this.readMetadataProfileType(metadata, 'profile_type'),
      plan: 'FREE',
      ma_access: false,
      location: this.readMetadataText(metadata, 'location') ?? null,
      title: this.readMetadataText(metadata, 'profile_title') ?? null,
      skills: this.readMetadataStringArray(metadata, 'skills') ?? [],
      looking_for: this.readMetadataStringArray(metadata, 'looking_for') ?? [],
      availability_label: this.readMetadataText(metadata, 'availability_label') ?? null,
    };

    const { data, error } = await this.supabase.client
      .from('profiles')
      .insert(profileInsert)
      .select(PROFILE_COLUMNS)
      .single();

    if (error || !data) {
      return null;
    }

    return data as SupabaseProfileRow;
  }

  private async createInitialProject(ownerId: string, payload: SignUpPayload): Promise<void> {
    const projectName = this.cleanOptionalText(payload.projectName) ?? `${payload.displayName.trim()} - projet`;
    const project: SupabaseProjectInsert = {
      owner_id: ownerId,
      name: projectName,
      sector: this.cleanOptionalText(payload.projectSector) ?? null,
      stage: this.cleanOptionalText(payload.projectStage) ?? 'mvp',
      description: null,
      looking_for: [],
      skills_needed: [],
      location: this.cleanOptionalText(payload.location) ?? null,
      is_active: true,
    };

    const { error } = await this.supabase.client.from('projects').insert(project);

    if (error) {
      console.warn('Projet initial non cree dans Supabase:', error.message);
    }
  }

  // Supprime les photos de l'utilisateur (dossier <id>/ du bucket avatars), sauf keepPath.
  // Nécessite les règles de 2026-10-12-avatars.sql ; un échec n'empêche pas l'action en cours.
  private async removeAvatarFiles(userId: string, keepPath?: string): Promise<void> {
    const bucket = this.supabase.client.storage.from('avatars');
    const { data, error } = await bucket.list(userId, { limit: 100 });

    if (error || !data) {
      console.warn('Photos de profil non listées :', error?.message);
      return;
    }

    const paths = data.map(file => `${userId}/${file.name}`).filter(path => path !== keepPath);

    if (paths.length > 0) {
      const { error: removeError } = await bucket.remove(paths);
      if (removeError) {
        console.warn('Photos de profil non supprimées :', removeError.message);
      }
    }
  }

  // Photos d'annonces (bucket listing-covers, 2026-12-20b-photo-annonce.sql), effacées avec le compte. Une annonce gardée
  // pour les repreneurs ayant payé affiche alors la photo d'illustration du secteur.
  private async removeListingCoverFiles(userId: string): Promise<void> {
    const bucket = this.supabase.client.storage.from('listing-covers');
    const { data, error } = await bucket.list(userId, { limit: 100 });
    if (error || !data || data.length === 0) {
      return;
    }
    const { error: removeError } = await bucket.remove(data.map(file => `${userId}/${file.name}`));
    if (removeError) {
      console.warn('Photos d’annonces non supprimées :', removeError.message);
    }
  }

  // Logos de projet (bucket project-logos, 2026-12-16b-logo-projet.sql), effacés avec le compte.
  private async removeProjectLogoFiles(userId: string): Promise<void> {
    const bucket = this.supabase.client.storage.from('project-logos');
    const { data, error } = await bucket.list(userId, { limit: 100 });
    if (error || !data || data.length === 0) {
      return;
    }
    const { error: removeError } = await bucket.remove(data.map(file => `${userId}/${file.name}`));
    if (removeError) {
      console.warn('Logos de projet non supprimés :', removeError.message);
    }
  }

  private async uploadAvatar(userId: string, dataUrl: string): Promise<string | null> {
    try {
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      const extension = this.getImageExtension(blob.type);
      const filePath = `${userId}/avatar-${Date.now()}.${extension}`;
      const { error } = await this.supabase.client.storage
        .from('avatars')
        .upload(filePath, blob, {
          contentType: blob.type,
          upsert: true,
        });

      if (error) {
        console.warn('Avatar non envoye dans Supabase Storage:', error.message);
        return null;
      }

      // Les anciennes photos ne servent plus : on ne garde que la nouvelle.
      await this.removeAvatarFiles(userId, filePath);

      const { data } = this.supabase.client.storage.from('avatars').getPublicUrl(filePath);
      return data.publicUrl;
    } catch {
      return null;
    }
  }

  private signInLocally(payload: SignInPayload, returnUrl?: string | null): Promise<AuthResult> {
    const users = this.readUsers();
    const email = payload.email.trim().toLowerCase();
    const password = payload.password.trim();
    const userIndex = users.findIndex(user => user.email === email && user.password === password);

    if (userIndex < 0) {
      return Promise.resolve({
        success: false,
        message: 'Email ou mot de passe incorrect',
      });
    }

    if (users[userIndex].emailPending) {
      return this.openEmailConfirmation(email, returnUrl, true);
    }

    const updatedUser: StoredUserRecord = {
      ...users[userIndex],
      lastActive: new Date().toISOString(),
    };

    users[userIndex] = updatedUser;
    this.writeUsers(users);
    this.setAuthenticatedUser(updatedUser);

    return this.router.navigateByUrl(this.resolvePostAuthUrl(returnUrl)).then(() => ({ success: true }));
  }

  private signUpLocally(payload: SignUpPayload, returnUrl?: string | null): Promise<AuthResult> {
    const users = this.readUsers();
    const email = payload.email.trim().toLowerCase();

    if (users.some(user => user.email === email)) {
      return Promise.resolve({
        success: false,
        message: ACCOUNT_EXISTS_MESSAGE,
      });
    }

    const now = new Date().toISOString();
    const newUser: StoredUserRecord = {
      uid: this.createUid(),
      email,
      password: payload.password.trim(),
      displayName: payload.displayName.trim(),
      location: payload.location.trim(),
      profileType: payload.profileType,
      usages: payload.profileType === 'pro' ? [] : payload.usages,
      associateOfferedAt: this.has(payload, 'associe') ? now : undefined,
      profileTitle: this.buildInitialProfileTitle(payload),
      skills: this.buildInitialSkills(payload),
      lookingFor: this.buildInitialLookingFor(payload),
      availabilityLabel: this.has(payload, 'associe') && payload.talentAvailability ? 'Disponible rapidement' : undefined,
      maSector: this.initialMaField(payload, payload.maSector),
      maBudget: this.initialMaField(payload, payload.maBudget),
      maRegion: this.initialMaField(payload, payload.maRegion),
      maFieldsPurpose: this.initialMaField(payload, payload.maSector) || this.initialMaField(payload, payload.maRegion) || this.initialMaField(payload, payload.maBudget) ? this.maPurpose(payload) : undefined,
      proCategory: payload.profileType === 'pro' ? payload.proCategory : undefined,
      associateDetails: this.has(payload, 'associe') ? payload.associateDetails : undefined,
      // Associé investisseur : apport « À discuter » par défaut (keep_investor_contribution côté Supabase).
      investmentReadiness: this.has(payload, 'associe') && isInvestorAssociate(payload.associateDetails) ? 'discuss' : undefined,
      proDetails: payload.profileType === 'pro' ? payload.proDetails : undefined,
      plan: 'FREE',
      maAccess: false,
      createdAt: now,
      lastActive: now,
      profileComplete: 65,
      verified: false,
      emailPending: true,
    };

    newUser.profileComplete = this.computeProfileComplete(newUser);
    users.push(newUser);
    this.writeUsers(users);

    return this.openEmailConfirmation(email, returnUrl);
  }

  private async updateProfileLocally(payload: UpdateProfilePayload): Promise<AuthResult> {
    const activeUser = this._currentUser();

    if (!activeUser) {
      return {
        success: false,
        message: 'Vous devez etre connecte pour modifier votre profil.',
      };
    }

    const users = this.readUsers();
    const userIndex = users.findIndex(user => user.uid === activeUser.uid);

    if (userIndex < 0) {
      return {
        success: false,
        message: 'Profil introuvable.',
      };
    }

    const updatedUser: StoredUserRecord = {
      ...users[userIndex],
      displayName: payload.displayName.trim(),
      location: payload.location.trim(),
      profileTitle: this.cleanOptionalText(payload.profileTitle),
      bio: this.cleanOptionalText(payload.bio),
      skills: this.cleanTags(payload.skills),
      lookingFor: this.cleanTags(payload.lookingFor),
      availabilityLabel: this.cleanOptionalText(payload.availabilityLabel),
      ...(payload.investmentReadiness !== undefined ? { investmentReadiness: payload.investmentReadiness ?? undefined } : {}),
      ...(payload.associateStarted ? { associateStartedAt: users[userIndex].associateStartedAt ?? new Date().toISOString() } : {}),
      ...(payload.maSector !== undefined ? {
        maSector: this.cleanOptionalText(payload.maSector),
        maBudget: this.cleanOptionalText(payload.maBudget),
        maRegion: this.cleanOptionalText(payload.maRegion),
      } : {}),
      ...(payload.maFieldsPurpose ? { maFieldsPurpose: payload.maFieldsPurpose } : {}),
      ...(payload.proCategory !== undefined ? { proCategory: payload.proCategory || undefined } : {}),
      ...(payload.proDetails ? { proDetails: payload.proDetails } : {}),
      ...(payload.associateDetails ? { associateDetails: payload.associateDetails } : {}),
      githubUrl: this.cleanOptionalText(payload.githubUrl),
      linkedinUrl: this.cleanOptionalText(payload.linkedinUrl),
      websiteUrl: this.cleanOptionalText(payload.websiteUrl),
      photoURL: payload.photoURL?.trim() || undefined,
      lastActive: new Date().toISOString(),
    };

    updatedUser.profileComplete = this.computeProfileComplete(updatedUser);
    users[userIndex] = updatedUser;
    this.writeUsers(users);
    this.setAuthenticatedUser(updatedUser);

    return { success: true };
  }

  private setAuthenticatedUser(user: StoredUserRecord): void {
    this._currentUser.set(this.toRuntimeUser(user));
    this.writeSessionUserId(user.uid);
  }

  private resolvePostAuthUrl(returnUrl?: string | null): string {
    if (!returnUrl) {
      return '/dashboard';
    }

    const normalizedUrl = returnUrl.trim();

    if (!normalizedUrl.startsWith('/') || normalizedUrl.startsWith('//')) {
      return '/dashboard';
    }

    return normalizedUrl;
  }

  private readUsers(): StoredUserRecord[] {
    if (typeof localStorage === 'undefined') {
      return [];
    }

    const rawUsers = localStorage.getItem(USERS_STORAGE_KEY);

    if (!rawUsers) {
      return [];
    }

    try {
      const parsedUsers = JSON.parse(rawUsers) as StoredUserRecord[];
      return Array.isArray(parsedUsers) ? parsedUsers : [];
    } catch {
      return [];
    }
  }

  private writeUsers(users: StoredUserRecord[]): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  }

  private readSessionUserId(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    return localStorage.getItem(SESSION_STORAGE_KEY);
  }

  private writeSessionUserId(userId: string): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    localStorage.setItem(SESSION_STORAGE_KEY, userId);
  }

  private removeSession(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  private buildSupabaseProfileInsert(userId: string, email: string, payload: SignUpPayload): SupabaseProfileInsert {
    return {
      id: userId,
      email,
      display_name: payload.displayName.trim(),
      role: payload.profileType,
      usages: payload.profileType === 'pro' ? [] : payload.usages,
      plan: 'FREE',
      ma_access: false,
      location: payload.location.trim(),
      title: this.buildInitialProfileTitle(payload) ?? null,
      skills: this.buildInitialSkills(payload) ?? [],
      looking_for: this.buildInitialLookingFor(payload) ?? [],
      availability_label: this.has(payload, 'associe') && payload.talentAvailability ? 'Disponible rapidement' : null,
      ma_sector: this.initialMaField(payload, payload.maSector) ?? null,
      ma_budget: this.initialMaField(payload, payload.maBudget) ?? null,
      ma_region: this.initialMaField(payload, payload.maRegion) ?? null,
      ...this.signupDetailsRows(payload),
    };
  }

  // Fiches remplies à l'inscription : seulement pour le type de compte concerné.
  private signupDetailsRows(payload: SignUpPayload): { associate_details?: AssociateDetailsRow; pro_details?: ProDetailsRow } {
    return {
      ...(this.has(payload, 'associe') && payload.associateDetails ? { associate_details: associateDetailsToRow(payload.associateDetails) } : {}),
      ...(payload.profileType === 'pro' && payload.proDetails ? { pro_details: proDetailsToRow(payload.proDetails) } : {}),
    };
  }

  // Usage choisi à l'inscription (jamais pour un compte pro).
  private has(payload: SignUpPayload, usage: Usage): boolean {
    return payload.profileType !== 'pro' && payload.usages.includes(usage);
  }

  // Intitulé de départ, selon le premier usage qui en fournit un.
  private buildInitialProfileTitle(payload: SignUpPayload): string | undefined {
    if (payload.profileType === 'pro') {
      return this.cleanOptionalText(payload.proCompany);
    }

    if (this.has(payload, 'associe') && this.cleanOptionalText(payload.talentHeadline)) {
      return this.cleanOptionalText(payload.talentHeadline);
    }

    if (this.has(payload, 'projet') && this.cleanOptionalText(payload.projectName)) {
      return this.cleanOptionalText(payload.projectName);
    }

    // Reprise ou cession : pas d'intitulé automatique, le membre l'écrit s'il le souhaite (la recherche de reprise
    // et l'annonce portent déjà le secteur).
    return undefined;
  }

  private buildInitialSkills(payload: SignUpPayload): string[] | undefined {
    if (!this.has(payload, 'associe')) {
      return undefined;
    }

    return this.cleanTags([payload.talentSkill ?? '']);
  }

  private buildInitialLookingFor(payload: SignUpPayload): string[] | undefined {
    const tags = [
      ...(this.has(payload, 'projet') ? ['Associé', payload.projectSector ?? ''] : []),
      ...(this.has(payload, 'associe') ? ['Projet entrepreneurial'] : []),
    ];

    return tags.length > 0 ? this.cleanTags(tags) : undefined;
  }

  // Champs saisis à l'inscription : recherche de reprise si « Reprendre » est choisi (seul ou avec « Vendre »), sinon
  // société à céder.
  private maPurpose(payload: SignUpPayload): 'reprise' | 'cession' | undefined {
    return this.has(payload, 'reprise') ? 'reprise' : this.has(payload, 'cession') ? 'cession' : undefined;
  }

  // Compte « à confirmer » (ou changement d'avis) : les valeurs sont une recherche de reprise, ou les informations de la
  // société à céder, transférées dans un brouillon d'annonce (confirm_ma_fields_purpose). Renvoie l'id du brouillon créé.
  async confirmMaFieldsPurpose(purpose: 'reprise' | 'cession'): Promise<AuthResult & { draftId?: string | null }> {
    const user = this._currentUser();
    if (!user) {
      return { success: false, message: 'Connexion requise.' };
    }
    let draftId: string | null = null;
    if (this.supabase.isConfigured) {
      const { data, error } = await this.supabase.client.rpc('confirm_ma_fields_purpose', { p_purpose: purpose });
      if (error) {
        return { success: false, message: 'Impossible d’enregistrer ce choix pour le moment.' };
      }
      draftId = (data as string | null) ?? null;
    } else {
      const users = this.readUsers();
      const index = users.findIndex(entry => entry.uid === user.uid);
      if (index >= 0) {
        users[index] = { ...users[index], maFieldsPurpose: purpose };
        this.writeUsers(users);
      }
    }
    this._currentUser.set({ ...user, maFieldsPurpose: purpose });
    return { success: true, message: purpose === 'cession' ? 'Ces informations ont été placées dans un brouillon d’annonce.' : 'Votre recherche de reprise est enregistrée.', draftId };
  }

  private initialMaField(payload: SignUpPayload, value: string | undefined): string | undefined {
    return this.has(payload, 'reprise') || this.has(payload, 'cession') ? this.cleanOptionalText(value) : undefined;
  }

  private toRuntimeUser(user: StoredUserRecord): User {
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      location: user.location,
      profileType: user.profileType,
      usages: usagesOf(user),
      associateOfferedAt: user.associateOfferedAt,
      associateStartedAt: user.associateStartedAt,
      investmentReadiness: user.investmentReadiness,
      profileTitle: user.profileTitle,
      bio: user.bio,
      skills: user.skills,
      lookingFor: user.lookingFor,
      availabilityLabel: user.availabilityLabel,
      maSector: user.maSector,
      maBudget: user.maBudget,
      maFieldsPurpose: user.maFieldsPurpose,
      maRegion: user.maRegion,
      githubUrl: user.githubUrl,
      linkedinUrl: user.linkedinUrl,
      websiteUrl: user.websiteUrl,
      plan: user.plan,
      maAccess: this.isMaAccessActive(user.maAccess, user.maAccessExpiresAt),
      maAccessExpiresAt: user.maAccessExpiresAt,
      buyerPlusUntil: user.buyerPlusUntil,
      proDirectoryUntil: user.proDirectoryUntil,
      proAccountUntil: user.proAccountUntil,
      proCategory: user.proCategory,
      proDetails: user.proDetails,
      associateDetails: user.associateDetails,
      isAdmin: user.isAdmin ?? false,
      stripeCustomerId: user.stripeCustomerId,
      createdAt: new Date(user.createdAt),
      lastActive: new Date(user.lastActive),
      profileComplete: user.profileComplete,
      verified: user.verified,
    };
  }

  private toRuntimeUserFromSupabaseProfile(profile: SupabaseProfileRow, authUser?: SupabaseAuthUser): User {
    return {
      uid: profile.id,
      // L'email n'est plus lisible dans profiles : il vient de la session Supabase.
      email: profile.email || authUser?.email || this._currentUser()?.email || '',
      displayName: profile.display_name,
      photoURL: profile.photo_url ?? undefined,
      location: profile.location ?? '',
      profileType: profile.role,
      usages: usagesOf({ profileType: profile.role, usages: profile.usages ?? undefined }),
      profileTitle: profile.title ?? undefined,
      bio: profile.bio ?? undefined,
      skills: profile.skills ?? undefined,
      lookingFor: profile.looking_for ?? undefined,
      availabilityLabel: profile.availability_label ?? undefined,
      maSector: profile.ma_sector ?? undefined,
      maBudget: profile.ma_budget ?? undefined,
      profileVerifiedAt: profile.verified_at ?? undefined,
      associateOfferedAt: profile.associate_offered_at ?? undefined,
      associateStartedAt: profile.associate_started_at ?? undefined,
      investmentReadiness: profile.investment_readiness ?? undefined,
      maRegion: profile.ma_region ?? undefined,
      maFieldsPurpose: profile.ma_fields_purpose ?? undefined,
      githubUrl: profile.github_url ?? undefined,
      linkedinUrl: profile.linkedin_url ?? undefined,
      websiteUrl: profile.website_url ?? undefined,
      plan: profile.plan,
      maAccess: this.isMaAccessActive(profile.ma_access, profile.ma_access_expires_at),
      maAccessExpiresAt: profile.ma_access_expires_at ?? undefined,
      buyerPlusUntil: profile.buyer_plus_until ?? undefined,
      proDirectoryUntil: profile.pro_directory_until ?? undefined,
      proAccountUntil: profile.pro_account_until ?? undefined,
      proCategory: profile.pro_category ?? undefined,
      proDetails: parseProDetails(profile.pro_details),
      associateDetails: parseAssociateDetails(profile.associate_details),
      isAdmin: profile.is_admin ?? false,
      createdAt: new Date(profile.created_at),
      lastActive: new Date(profile.updated_at),
      profileComplete: profile.role === 'pro'
        ? this.computeProCompleteFromFields(profile.display_name, profile.location, profile.title, profile.bio, profile.photo_url, parseProDetails(profile.pro_details))
        : this.computeMemberComplete(
            usesTeamMarketplace({ profileType: profile.role, usages: profile.usages ?? undefined }),
            [profile.display_name, profile.location, profile.bio, profile.photo_url],
            this.teamFields(profile.title, profile.skills, profile.looking_for, profile.availability_label, parseAssociateDetails(profile.associate_details)),
            profile.title,
          ),
      verified: Boolean(authUser?.email_confirmed_at),
    };
  }

  // Accès M&A valable 12 mois après l'achat (sans date : accès accordé avant la durée limitée).
  private isMaAccessActive(maAccess: boolean, expiresAt: string | null | undefined): boolean {
    return maAccess && (!expiresAt || new Date(expiresAt).getTime() > Date.now());
  }

  private computeInitials(displayName: string): string {
    const parts = displayName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2);

    if (parts.length === 0) {
      return 'GF';
    }

    return parts.map(part => part[0]?.toUpperCase() ?? '').join('');
  }

  private readMetadataText(metadata: Record<string, unknown>, key: string): string | undefined {
    const value = metadata[key];

    if (typeof value !== 'string') {
      return undefined;
    }

    return this.cleanOptionalText(value);
  }

  private readMetadataStringArray(metadata: Record<string, unknown>, key: string): string[] | undefined {
    const value = metadata[key];

    if (!Array.isArray(value)) {
      return undefined;
    }

    return this.cleanTags(value.filter((item): item is string => typeof item === 'string'));
  }

  private readMetadataProfileType(metadata: Record<string, unknown>, key: string): ProfileType {
    const value = metadata[key];

    if (value === 'entrepreneur' || value === 'talent' || value === 'buyer' || value === 'seller') {
      return value;
    }

    return 'talent';
  }

  private deriveDisplayNameFromEmail(email: string): string {
    const localPart = email.split('@')[0]?.trim();
    return localPart ? localPart : 'Utilisateur Foundeel';
  }

  private cleanOptionalText(value: string | undefined): string | undefined {
    const cleanedValue = value?.trim() ?? '';
    return cleanedValue ? cleanedValue : undefined;
  }

  private cleanTags(tags: string[]): string[] | undefined {
    const cleanedTags = tags
      .map(tag => tag.trim())
      .filter(Boolean)
      .slice(0, 12);

    return cleanedTags.length > 0 ? cleanedTags : undefined;
  }

  private computeProfileComplete(user: StoredUserRecord): number {
    if (user.profileType === 'pro') {
      return this.computeProCompleteFromFields(user.displayName, user.location, user.profileTitle, user.bio, user.photoURL, user.proDetails);
    }
    return this.computeMemberComplete(
      usesTeamMarketplace(user),
      [user.displayName, user.location, user.bio, user.photoURL],
      this.teamFields(user.profileTitle, user.skills, user.lookingFor, user.availabilityLabel, user.associateDetails),
      user.profileTitle,
    );
  }

  // Compétences, recherche et disponibilité ne comptent que pour un membre qui cherche des associés ou un projet :
  // un repreneur ou un cédant seul ne les voit pas sur son profil (showTeamFields). Son intitulé, facultatif
  // (absent du profil d'un cédant seul), compte seulement s'il est renseigné.
  private computeMemberComplete(team: boolean, base: Array<string | string[] | null | undefined>, teamFields: Array<string | string[] | null | undefined>, title: string | null | undefined): number {
    return this.computeProfileCompleteFromFields(team ? [...base, ...teamFields] : title?.trim() ? [...base, title] : base);
  }

  // Associé investisseur : les compétences, facultatives pour lui, ne comptent que s'il en a renseigné.
  private teamFields(title: string | null | undefined, skills: string[] | null | undefined, lookingFor: string[] | null | undefined, availability: string | null | undefined, details: AssociateDetails | undefined): Array<string | string[] | null | undefined> {
    return isInvestorAssociate(details) && !skills?.length ? [title, lookingFor, availability] : [title, skills, lookingFor, availability];
  }

  // Compte pro : sa fiche d'annuaire (accroche, domaines, projets) plutôt que les champs d'associé.
  private computeProCompleteFromFields(name: string | null | undefined, location: string | null | undefined, title: string | null | undefined, bio: string | null | undefined, photo: string | null | undefined, details: ProDetails | undefined): number {
    return this.computeProfileCompleteFromFields([name, location, title, bio, photo, details?.tagline, details?.services, details?.clientTypes]);
  }

  private computeProfileCompleteFromFields(fields: Array<string | string[] | null | undefined>): number {
    const completedFields = fields.filter(field => Array.isArray(field) ? field.length > 0 : Boolean(field?.trim())).length;
    return Math.min(100, Math.round((completedFields / fields.length) * 100));
  }

  private getImageExtension(mimeType: string): string {
    if (mimeType === 'image/png') {
      return 'png';
    }

    if (mimeType === 'image/webp') {
      return 'webp';
    }

    return 'jpg';
  }

  private createUid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }

    return `user-${Date.now()}`;
  }
}

const ACCOUNT_EXISTS_MESSAGE = 'Un compte existe déjà avec cet email : connectez-vous, ou choisissez « Mot de passe oublié »';

// Messages de Supabase Auth traduits : jamais de message technique en anglais affiché au membre.
function authErrorMessage(error: { code?: string; status?: number; message?: string } | null, fallback: string): string {
  switch (error?.code) {
    case 'user_already_exists':
    case 'email_exists':
      return ACCOUNT_EXISTS_MESSAGE;
    case 'invalid_credentials':
      return 'Email ou mot de passe incorrect';
    case 'email_not_confirmed':
      return 'Confirmez votre email avant de vous connecter, avec le code reçu par e-mail';
    case 'weak_password':
      return 'Mot de passe trop faible : 8 caractères minimum, avec une minuscule, une majuscule, un chiffre et un symbole';
    case 'email_address_invalid':
      return 'Adresse email invalide';
    case 'signup_disabled':
      return 'Les inscriptions sont momentanément fermées';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Trop de tentatives. Réessayez dans quelques minutes';
  }
  if (error?.status === 429) {
    return 'Trop de tentatives. Réessayez dans quelques minutes';
  }
  if (/already registered/i.test(error?.message ?? '')) {
    return ACCOUNT_EXISTS_MESSAGE;
  }
  return fallback;
}
