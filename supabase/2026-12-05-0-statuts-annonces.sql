-- À exécuter SEUL, avant 2026-12-05-annonces-brouillons-corrections.sql.
--
-- Dans la base Supabase, ma_listings.status est du type énuméré ma_listing_status (active, sold, withdrawn). Les
-- nouveaux statuts doivent y être ajoutés, et PostgreSQL n'autorise l'usage d'une nouvelle valeur qu'après validation
-- de la transaction qui l'ajoute : d'où ce fichier séparé. Rejouable ; sans effet si le statut est un simple texte
-- (base de test locale).

do $$
begin
  if exists (select 1 from pg_type where typname = 'ma_listing_status') then
    alter type public.ma_listing_status add value if not exists 'draft';
    alter type public.ma_listing_status add value if not exists 'changes_requested';
    alter type public.ma_listing_status add value if not exists 'refused';
  end if;
end;
$$;
