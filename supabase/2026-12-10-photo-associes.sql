-- Photo obligatoire pour apparaître comme associé (décembre 2026). À exécuter après 2026-12-09b-options-nda.sql.
--
-- Un associé n'est visible (recherche, recommandations, fiche lisible par tous les membres, contact par un porteur,
-- favoris, vitrine anonyme) que s'il a une photo. Sans photo, il garde tout le reste : compléter son profil, écrire
-- aux porteurs de projet, demander l'accès à une partie confidentielle. Ses interlocuteurs voient toujours sa fiche.
--   - is_associate() exige une photo : c'est la règle « associé visible » utilisée partout.
--   - set_associate_offer(true) (case « Rendre mon profil visible ») refuse sans photo : PHOTO_REQUISE.
--   - Supprimer sa photo retire aussitôt de la recherche ; la case reste cochée et vaut de nouveau dès qu'une photo revient.
--   - Inscription avec l'objectif « Rejoindre un projet » : inchangée, mais le profil n'apparaît qu'avec une photo.
-- Sur les cartes, le site affiche le prénom et l'initiale du nom (« Thomas D. »), le nom complet reste sur la fiche.

begin;

create or replace function public.has_profile_photo(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles profile
    where profile.id = target_user and length(btrim(coalesce(profile.photo_url, ''))) > 0
  );
$$;

create or replace function public.is_associate(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles profile
    where profile.id = target_user
      and profile.role::text <> 'pro'
      and profile.associate_offered_at is not null
      and cardinality(coalesce(profile.skills, '{}')) > 0
      and length(btrim(coalesce(profile.photo_url, ''))) > 0
  );
$$;

create or replace function public.set_associate_offer(p_offer boolean)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles%rowtype;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if me.role::text = 'pro' then
    raise exception 'COMPTE_PRO';
  end if;

  if p_offer then
    if not public.associate_profile_complete(me.id) then
      raise exception 'PROFIL_ASSOCIE_INCOMPLET' using detail = 'Indiquez un intitulé, au moins une compétence et une présentation d''au moins 50 caractères';
    end if;
    if not public.has_profile_photo(me.id) then
      raise exception 'PHOTO_REQUISE' using detail = 'Ajoutez une photo de vous pour rendre votre profil visible';
    end if;
    update public.profiles set associate_offered_at = coalesce(associate_offered_at, now()) where id = me.id;
    perform public.add_profile_usage(me.id, 'associe');
  else
    update public.profiles set associate_offered_at = null, public_listing = false where id = me.id;
  end if;

  return (select associate_offered_at from public.profiles where id = me.id);
end;
$$;

-- Vitrine anonyme : mêmes associés que la recherche (la photo n'y est jamais montrée).
do $$
declare
  def text := pg_get_functiondef('public.list_public_marketplace'::regproc);
begin
  if position('where profile.associate_offered_at is not null' in def) = 0 then
    raise exception 'list_public_marketplace : définition inattendue, migration à adapter';
  end if;
  def := replace(def, 'where profile.associate_offered_at is not null',
                 'where profile.associate_offered_at is not null and length(btrim(coalesce(profile.photo_url, ''''))) > 0');
  execute def;
end;
$$;

revoke all on function public.has_profile_photo(uuid) from public, anon;
grant execute on function public.has_profile_photo(uuid) to authenticated;

commit;
