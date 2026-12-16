-- Menu de l'espace membre : ce dont il a besoin, en une requête, pour le seul membre connecté (auth.uid()).
-- Sert à personnaliser la navigation (rubriques justifiées par les contenus existants), n'ouvre aucun droit :
-- chaque page vérifie ses propres autorisations. Renvoie des booléens, jamais de contenu.

create or replace function public.get_my_nav_flags()
returns table (has_project boolean, has_listing boolean, has_dossier boolean, has_favorite boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    -- Projet, brouillon compris.
    exists (select 1 from public.projects where owner_id = auth.uid()),
    -- Annonce, brouillon compris, quel que soit son statut.
    exists (select 1 from public.ma_listings where owner_id = auth.uid()),
    -- Dossier débloqué (mise en relation payée).
    exists (select 1 from public.ma_access_requests where buyer_id = auth.uid() and contact_unlocked_at is not null),
    exists (select 1 from public.listing_favorites where user_id = auth.uid())
      or exists (select 1 from public.member_favorites where user_id = auth.uid())
  where auth.uid() is not null;
$$;
revoke all on function public.get_my_nav_flags() from public, anon;
grant execute on function public.get_my_nav_flags() to authenticated;
