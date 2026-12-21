-- Fiche d'une entreprise : « Mon suivi privé » du repreneur et date de disponibilité confirmée par le cédant.
-- À exécuter après 2026-12-20-dossiers-renforces-delais-credit.sql. Rejouable.
--
-- 1. availability_confirmed_at devient lisible de tous (date seule, affichée sur la fiche : « Disponibilité confirmée
--    par le cédant le … »).
-- 2. listing_notes : une note privée par membre et par entreprise (étape, notes, date de relance). Visible de son
--    auteur seulement, jamais du cédant ni des admins ; effacée avec le compte ou l'annonce.

grant select (availability_confirmed_at) on public.ma_listings to anon, authenticated;

create table if not exists public.listing_notes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.ma_listings (id) on delete cascade,
  step text not null default 'a_etudier'
    check (step in ('a_etudier', 'contact_pris', 'en_discussion', 'en_pause', 'conclu')),
  note text not null default '' check (char_length(note) <= 2000),
  remind_on date,
  updated_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

alter table public.listing_notes enable row level security;

drop policy if exists listing_notes_select_own on public.listing_notes;
create policy listing_notes_select_own on public.listing_notes
  for select to authenticated using (user_id = auth.uid());

drop policy if exists listing_notes_insert_own on public.listing_notes;
create policy listing_notes_insert_own on public.listing_notes
  for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.ma_listings listing where listing.id = listing_id));

drop policy if exists listing_notes_update_own on public.listing_notes;
create policy listing_notes_update_own on public.listing_notes
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists listing_notes_delete_own on public.listing_notes;
create policy listing_notes_delete_own on public.listing_notes
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.listing_notes from anon, authenticated;
grant select, insert, delete on public.listing_notes to authenticated;
-- user_id et listing_id inclus pour l'upsert du site (les règles ci-dessus gardent la ligne à son auteur).
grant update (user_id, listing_id, step, note, remind_on, updated_at) on public.listing_notes to authenticated;

-- Au plus 500 suivis par membre (garde-fou).
create or replace function public.limit_listing_notes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.listing_notes where user_id = new.user_id) >= 500 then
    raise exception 'LIMITE_SUIVIS';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_listing_notes on public.listing_notes;
create trigger limit_listing_notes
  before insert on public.listing_notes
  for each row execute function public.limit_listing_notes();
