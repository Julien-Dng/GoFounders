import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

// « Mon suivi privé » d'une entreprise (2026-12-21-suivi-prive-disponibilite.sql) : visible de son auteur seulement.
export const LISTING_NOTE_STEPS = [
  { value: 'a_etudier', label: 'À étudier' },
  { value: 'contact_pris', label: 'Contact pris' },
  { value: 'en_discussion', label: 'En discussion' },
  { value: 'en_pause', label: 'En pause' },
  { value: 'conclu', label: 'Conclu' },
] as const;

export type ListingNoteStep = typeof LISTING_NOTE_STEPS[number]['value'];
export const LISTING_NOTE_MAX = 2000;

export interface ListingNote {
  step: ListingNoteStep;
  note: string;
  remindOn: string | null;
  updatedAt: string;
}

interface ListingNoteRow {
  step: string;
  note: string;
  remind_on: string | null;
  updated_at: string;
}

const LOCAL_KEY = 'gofounders.mock.listing-notes';

export function listingNoteStepLabel(step: string): string {
  return LISTING_NOTE_STEPS.find(item => item.value === step)?.label ?? '';
}

function isStep(value: string): value is ListingNoteStep {
  return LISTING_NOTE_STEPS.some(item => item.value === value);
}

@Injectable({ providedIn: 'root' })
export class ListingNotesService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);

  async get(listingId: string): Promise<ListingNote | null> {
    const uid = this.auth.currentUser()?.uid;
    if (!uid || !listingId) {
      return null;
    }

    if (!this.supabase.isConfigured) {
      return this.readLocal()[`${uid}:${listingId}`] ?? null;
    }

    const { data, error } = await this.supabase.client
      .from('listing_notes')
      .select('step, note, remind_on, updated_at')
      .eq('listing_id', listingId)
      .eq('user_id', uid)
      .maybeSingle();

    return error || !data ? null : this.mapRow(data as ListingNoteRow);
  }

  async save(listingId: string, input: { step: ListingNoteStep; note: string; remindOn: string | null }): Promise<ListingNote | null> {
    const uid = this.auth.currentUser()?.uid;
    if (!uid || !listingId) {
      return null;
    }

    const note: ListingNote = {
      step: input.step,
      note: input.note.trim().slice(0, LISTING_NOTE_MAX),
      remindOn: input.remindOn || null,
      updatedAt: new Date().toISOString(),
    };

    if (!this.supabase.isConfigured) {
      const notes = this.readLocal();
      notes[`${uid}:${listingId}`] = note;
      localStorage.setItem(LOCAL_KEY, JSON.stringify(notes));
      return note;
    }

    const { data, error } = await this.supabase.client
      .from('listing_notes')
      .upsert({ user_id: uid, listing_id: listingId, step: note.step, note: note.note, remind_on: note.remindOn, updated_at: note.updatedAt }, { onConflict: 'user_id,listing_id' })
      .select('step, note, remind_on, updated_at')
      .single();

    return error || !data ? null : this.mapRow(data as ListingNoteRow);
  }

  async remove(listingId: string): Promise<boolean> {
    const uid = this.auth.currentUser()?.uid;
    if (!uid || !listingId) {
      return false;
    }

    if (!this.supabase.isConfigured) {
      const notes = this.readLocal();
      delete notes[`${uid}:${listingId}`];
      localStorage.setItem(LOCAL_KEY, JSON.stringify(notes));
      return true;
    }

    const { error } = await this.supabase.client.from('listing_notes').delete().eq('listing_id', listingId).eq('user_id', uid);
    return !error;
  }

  private mapRow(row: ListingNoteRow): ListingNote {
    return {
      step: isStep(row.step) ? row.step : 'a_etudier',
      note: row.note ?? '',
      remindOn: row.remind_on,
      updatedAt: row.updated_at,
    };
  }

  private readLocal(): Record<string, ListingNote> {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') as Record<string, ListingNote>;
    } catch {
      return {};
    }
  }
}
