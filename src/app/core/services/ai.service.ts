import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LISTING_AI_LIMIT } from '../config/offers';
import { MaListingData } from '../data/mock-platform.data';
import { listingMetrics } from '../ma/listing-metrics';
import { lastGrowth, revenueSeries } from '../ma/listing-options';
import { SupabaseService } from './supabase.service';

// environment.ts n'est pas versionné : sans aiApiUrl, on vise le back lancé en local.
export const API_URL = ((environment as { aiApiUrl?: string }).aiApiUrl ?? 'http://localhost:8000').replace(/\/$/, '');

export interface AiMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type AiAction = 'completer_profil' | 'voir_recherche' | 'voir_messages' | 'voir_ma' | 'deposer_annonce' | 'voir_abonnement';

export interface AiReply {
  reply: string;
  actions: AiAction[];
}

export interface AiContextItem {
  label: string;
  value: string;
}

export interface AiContext {
  profile: AiContextItem[];
  activity: AiContextItem[];
  suggested_questions: string[];
}

// Outils IA de la marketplace M&A (refonte « reprise ») : voir backend/app/ma_ai.py.
export interface MaListingDraft {
  title?: string;
  teaser: string;
  description: string;
  sector: string;
  region: string;
  revenue: number | null;
  margin: number | null;
  age: number | null;
  price_min: number | null;
  price_max: number | null;
  sale_reason: string | null;
  // Informations enrichies (facultatives ; absentes avec un ancien back).
  revenue_year?: number | null;
  revenue_history?: Array<{ year: number; revenue: number }>;
  included_assets?: string[];
  acquisition_channels?: string[];
  monthly_visitors?: number | null;
  team_size?: number | null;
  owner_hours_per_week?: number | null;
  identifying_details: Array<{ excerpt: string; reason: string }>;
}

export interface MaListingDraftResult extends MaListingDraft {
  uses_left: number;
}

// Contenu actuel du formulaire de dépôt, envoyé pour « Améliorer mon annonce avec l'IA ».
export interface MaListingForm {
  title: string;
  teaser: string;
  description: string;
  sale_reason: string;
  sector: string;
  region: string;
  revenue: number | null;
  margin: number | null;
  age: number | null;
  price_min: number | null;
  price_max: number | null;
  team_size: number | null;
  owner_hours_per_week: number | null;
}

export interface MaListingImprovement {
  title: string;
  teaser: string;
  description: string;
  strengths: string[];
  identifying_details: Array<{ excerpt: string; reason: string }>;
  missing_info: string[];
  uses_left: number;
}

export interface MaListingAnalysis {
  summary: string;
  revenue_trend: string;
  profitability: string;
  strengths: string[];
  risks: string[];
  client_dependency: string;
  questions: string[];
  missing_info: string[];
}

// Chiffres calculés par le programme (backend/app/ma_ai.py, compute_metrics), jamais par l'IA.
export interface MaListingMetrics {
  revenue: number | null;
  revenue_year: number | null;
  series: Array<{ year: number; revenue: number }>;
  growth_last_pct: number | null;
  growth_yearly_pct: number | null;
  margin: number | null;
  net_profit: number | null;
  price: number | null;
  profit_multiple: number | null;
  revenue_multiple: number | null;
  top_client_pct: number | null;
  recurring_revenue_pct: number | null;
  team_size: number | null;
  owner_hours_per_week: number | null;
}

export interface MaAnalysisResult {
  analysis: MaListingAnalysis;
  metrics: MaListingMetrics;
  generated_at: string;
}

const DEMO_USES_KEY = 'gofounders.mock.listing-ai-uses';

// Appelle le back Python (dossier backend/), qui injecte le contexte utilisateur et interroge le modèle d'IA.
// Mode démo (Supabase non configuré) : réponses d'exemple construites à partir des informations saisies.
@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly http = inject(HttpClient);
  private readonly supabase = inject(SupabaseService);

  async getContext(): Promise<AiContext> {
    return this.request(this.http.get<AiContext>(`${API_URL}/api/coaching-ia/contexte`));
  }

  async sendMessage(history: AiMessage[]): Promise<AiReply> {
    return this.request(this.http.post<AiReply>(`${API_URL}/api/coaching-ia/messages`, { messages: history }));
  }

  // Cédant : générations déjà utilisées sur son annonce.
  async listingAiUses(listingId: string): Promise<number> {
    if (!this.supabase.isConfigured) {
      return this.demoUses()[listingId] ?? 0;
    }
    const { data, error } = await this.supabase.client.rpc('get_listing_ai_uses', { p_listing: listingId });
    return error || typeof data !== 'number' ? 0 : data;
  }

  // Cédant : prépare une annonce anonymisée à partir d'une description libre (annonce déjà enregistrée en brouillon).
  async draftMaListing(listingId: string, description: string): Promise<MaListingDraftResult> {
    if (!this.supabase.isConfigured) {
      const usesLeft = await this.useDemoGeneration(listingId);
      return { ...demoDraft(description), uses_left: usesLeft };
    }
    return this.request(this.http.post<MaListingDraftResult>(`${API_URL}/api/ma/annonces/${encodeURIComponent(listingId)}/brouillon`, { description }));
  }

  // Cédant : propositions pour l'annonce telle qu'elle est dans le formulaire.
  async improveMaListing(listingId: string, form: MaListingForm): Promise<MaListingImprovement> {
    if (!this.supabase.isConfigured) {
      const usesLeft = await this.useDemoGeneration(listingId);
      return { ...demoImprovement(form), uses_left: usesLeft };
    }
    return this.request(this.http.post<MaListingImprovement>(`${API_URL}/api/ma/annonces/${encodeURIComponent(listingId)}/ameliorer`, form));
  }

  // Repreneur qui a débloqué le dossier : analyse commune à tous les repreneurs de l'annonce.
  async analyseMaListing(listing: MaListingData): Promise<MaAnalysisResult> {
    if (!this.supabase.isConfigured) {
      await delay(900);
      return demoAnalysis(listing);
    }
    return this.request(this.http.post<MaAnalysisResult>(`${API_URL}/api/ma/annonces/${encodeURIComponent(listing.id)}/analyse`, {}));
  }

  private async useDemoGeneration(listingId: string): Promise<number> {
    await delay(900);
    const uses = this.demoUses();
    const used = uses[listingId] ?? 0;
    if (used >= LISTING_AI_LIMIT) {
      throw new Error(`Vous avez utilisé les ${LISTING_AI_LIMIT} générations de l'IA prévues pour cette annonce`);
    }
    uses[listingId] = used + 1;
    localStorage.setItem(DEMO_USES_KEY, JSON.stringify(uses));
    return LISTING_AI_LIMIT - used - 1;
  }

  private demoUses(): Record<string, number> {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(DEMO_USES_KEY) ?? '{}');
      return value && typeof value === 'object' ? (value as Record<string, number>) : {};
    } catch {
      return {};
    }
  }

  private async request<T>(call: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(call);
    } catch (error) {
      throw new Error(this.errorMessage(error));
    }
  }

  private errorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return "L'assistant est indisponible pour le moment.";
    }

    if (error.status === 0 || error.status >= 500 && error.status !== 503) {
      return "L'IA est momentanément indisponible. Réessayez dans quelques minutes";
    }

    const detail = (error.error as { detail?: unknown } | null)?.detail;
    return typeof detail === 'string' ? detail : "L'IA est momentanément indisponible. Réessayez dans quelques minutes";
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function sentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

// Passages qui pourraient permettre de reconnaître l'entreprise : adresse web, e-mail, téléphone, nom propre.
function identifyingDetails(text: string): Array<{ excerpt: string; reason: string }> {
  const found: Array<{ excerpt: string; reason: string }> = [];
  for (const match of text.match(/\b(?:https?:\/\/|www\.)\S+|\b[\w.-]+\.(?:fr|com|net|io)\b/gi) ?? []) {
    found.push({ excerpt: match.replace(/[.,;:!?)]+$/, ''), reason: 'Adresse web : elle donne le nom de l’entreprise' });
  }
  for (const match of text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []) {
    found.push({ excerpt: match, reason: 'Adresse e-mail : à garder pour le dossier confidentiel' });
  }
  for (const match of text.match(/(?:\+33|0)[1-9](?:[ .-]?\d{2}){4}/g) ?? []) {
    found.push({ excerpt: match, reason: 'Numéro de téléphone : à garder pour le dossier confidentiel' });
  }
  return found.slice(0, 10);
}

// Retire les passages repérés (et la phrase « Contact : » qui les annonce) des textes proposés.
function withoutDetails(text: string, details: Array<{ excerpt: string }>): string {
  let clean = text;
  for (const detail of details) {
    clean = clean.split(detail.excerpt).join('');
  }
  return clean.replace(/\b(?:contact|site|tél(?:éphone)?|e-mail)\s*:\s*(?=[.,;]|$)/gi, '').replace(/\s+([.,;])/g, '$1').replace(/([.,;])\1+/g, '$1').replace(/\s+/g, ' ').trim();
}

function demoDraft(description: string): MaListingDraft {
  const details = identifyingDetails(description);
  const parts = sentences(withoutDetails(description, details));
  return {
    title: '',
    teaser: clip(parts.slice(0, 2).join(' '), 220),
    description: clip(withoutDetails(description, details), 900),
    sector: '',
    region: '',
    revenue: null,
    margin: null,
    age: null,
    price_min: null,
    price_max: null,
    sale_reason: null,
    identifying_details: details,
  };
}

function missingFromForm(form: MaListingForm): string[] {
  const missing: string[] = [];
  if (form.revenue === null) missing.push('Indiquez le chiffre d’affaires du dernier exercice');
  if (form.margin === null) missing.push('Indiquez la marge nette, les repreneurs la regardent en premier');
  if (form.price_min === null && form.price_max === null) missing.push('Donnez une fourchette de prix, même indicative');
  if (form.team_size === null) missing.push('Précisez la taille de l’équipe');
  if (form.owner_hours_per_week === null) missing.push('Indiquez le temps que vous consacrez à l’entreprise chaque semaine');
  if (!form.sale_reason.trim()) missing.push('Expliquez la raison de la cession');
  return missing.slice(0, 6);
}

function demoImprovement(form: MaListingForm): Omit<MaListingImprovement, 'uses_left'> {
  const details = identifyingDetails([form.title, form.teaser, form.description].join(' '));
  const teaser = withoutDetails(form.teaser || form.description, details);
  const strengths: string[] = [];
  if (form.margin !== null && form.margin >= 10) strengths.push(`Une marge nette de ${form.margin} %`);
  if (form.age !== null && form.age >= 5) strengths.push(`Une activité installée depuis ${form.age} ans`);
  if (form.team_size) strengths.push(`Une équipe en place de ${form.team_size} personne${form.team_size > 1 ? 's' : ''}`);
  if (form.owner_hours_per_week !== null && form.owner_hours_per_week <= 35) strengths.push('Une activité qui ne demande pas un temps plein du dirigeant');
  const activity = form.sector.trim() || 'Entreprise';
  return {
    title: clip(form.title.trim() ? `${form.title.trim().replace(/ à reprendre$/, '')} à reprendre` : `${activity} rentable à reprendre`, 60),
    teaser: clip(sentences(teaser).slice(0, 2).join(' ') || `${activity} à céder, prête à être reprise`, 220),
    description: clip(withoutDetails(form.description || form.teaser, details), 900),
    strengths: strengths.length ? strengths : ['Ajoutez vos chiffres clés : ils feront ressortir les points forts'],
    identifying_details: details,
    missing_info: missingFromForm(form),
  };
}

function demoAnalysis(listing: MaListingData): MaAnalysisResult {
  const figures = listingMetrics(listing);
  const series = revenueSeries(listing.revenueHistory, listing.revenueYear, figures.revenue);
  const growth = lastGrowth(series);
  const topClient = listing.sectorMetrics?.top_client_pct ?? null;
  const metrics: MaListingMetrics = {
    revenue: figures.revenue,
    revenue_year: listing.revenueYear ?? null,
    series,
    growth_last_pct: growth,
    growth_yearly_pct: null,
    margin: figures.margin,
    net_profit: figures.netProfit,
    price: figures.price,
    profit_multiple: figures.multiple === null ? null : Math.round(figures.multiple * 10) / 10,
    revenue_multiple: figures.price !== null && figures.revenue ? Math.round((figures.price / figures.revenue) * 100) / 100 : null,
    top_client_pct: topClient,
    recurring_revenue_pct: listing.sectorMetrics?.contract_revenue_pct ?? listing.sectorMetrics?.recurring_clients_pct ?? null,
    team_size: listing.teamSize ?? null,
    owner_hours_per_week: listing.ownerHoursPerWeek ?? null,
  };
  return {
    metrics,
    generated_at: new Date().toISOString(),
    analysis: {
      summary: `${clip(listing.summary, 220).replace(/[.…]?$/, '.')} Exemple d’analyse affiché en mode démonstration.`,
      revenue_trend: growth === null
        ? 'L’historique du chiffre d’affaires n’est pas assez complet pour décrire une évolution : demandez les derniers exercices au cédant.'
        : `Le chiffre d’affaires évolue de ${growth > 0 ? '+' : ''}${growth} % sur le dernier exercice, d’après les chiffres déclarés.`,
      profitability: figures.netProfit === null
        ? 'La marge n’est pas indiquée : la rentabilité reste à confirmer avec les comptes.'
        : `Avec une marge de ${figures.margin} %, le bénéfice net annuel estimé est d’environ ${Math.round(figures.netProfit / 1000)} k€${metrics.profit_multiple !== null ? `, et le prix demandé représente ${metrics.profit_multiple.toLocaleString('fr-FR')} fois ce bénéfice` : ''}.`,
      strengths: [
        ...(figures.margin !== null && figures.margin >= 10 ? [`Une marge nette déclarée de ${figures.margin} %`] : []),
        ...(growth !== null && growth > 0 ? ['Un chiffre d’affaires en progression sur le dernier exercice'] : []),
        ...(listing.teamSize ? ['Une équipe en place, qui facilite la transition'] : []),
      ].slice(0, 5),
      risks: [
        'Dépendance au dirigeant actuel : à mesurer avec lui',
        'Chiffres déclarés par le cédant, à rapprocher des comptes',
      ],
      client_dependency: topClient === null
        ? 'La part des principaux clients n’est pas fournie : demandez-la au cédant.'
        : `Le premier client représente ${topClient} % du chiffre d’affaires${topClient >= 25 ? ', une concentration à examiner de près' : ''}.`,
      questions: [
        'Pouvez-vous partager les comptes des trois derniers exercices ?',
        'Combien de temps êtes-vous prêt à accompagner le repreneur ?',
        'Quelle part du chiffre d’affaires font vos trois premiers clients ?',
        'Quels contrats ou engagements seraient repris ?',
        'Y a-t-il des investissements à prévoir dans les deux prochaines années ?',
      ],
      missing_info: [
        'Comptes des trois derniers exercices',
        'Détail des charges et de la rémunération du dirigeant',
        ...(topClient === null ? ['Part des principaux clients dans le chiffre d’affaires'] : []),
      ],
    },
  };
}
