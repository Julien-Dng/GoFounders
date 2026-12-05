-- Recherche de reprise dans le profil, société dans l'annonce (décembre 2026). À exécuter APRÈS
-- 2026-12-05-annonces-brouillons-corrections.sql.
--
-- profiles.ma_sector / ma_budget / ma_region servaient soit à « Ma recherche de reprise », soit à « Mon entreprise à
-- céder », selon l'objectif. Ils ne décrivent plus que la recherche de reprise ; les informations de la société vivent
-- dans l'annonce (brouillon compris). Une personne qui vend une boulangerie à Lyon et cherche un SaaS à Paris a donc la
-- boulangerie dans son annonce et le SaaS dans son profil.
--
-- profiles.ma_fields_purpose dit à quoi correspondent les valeurs enregistrées :
--   reprise      recherche de reprise (affichée et modifiable dans le profil)
--   cession      informations de cession : transférées dans un brouillon d'annonce, conservées dans le profil sans y
--                être affichées (aucune donnée effacée)
--   a_confirmer  compte qui avait les deux objectifs (ou aucun) : rien n'est déduit ; la personne choisit à sa
--                prochaine modification du profil (confirm_ma_fields_purpose)
-- Aucun droit n'en dépend.

begin;

alter table public.profiles add column if not exists ma_fields_purpose text;
alter table public.profiles drop constraint if exists profiles_ma_fields_purpose_check;
alter table public.profiles add constraint profiles_ma_fields_purpose_check
  check (ma_fields_purpose is null or ma_fields_purpose in ('reprise', 'cession', 'a_confirmer'));
grant select (ma_fields_purpose), update (ma_fields_purpose) on public.profiles to authenticated;

create or replace function public.profile_has_ma_fields(p_profile public.profiles)
returns boolean
language sql
immutable
as $$
  select coalesce(btrim(p_profile.ma_sector), '') <> ''
      or coalesce(btrim(p_profile.ma_budget), '') <> ''
      or coalesce(btrim(p_profile.ma_region), '') <> '';
$$;

-- Fonction interne : informations de cession du profil → brouillon d'annonce privé (si le membre n'a encore aucune
-- annonce ; sinon elles y sont déjà). Les valeurs du profil sont conservées, marquées « cession ».
create or replace function public.move_cession_fields_to_draft(p_profile uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles%rowtype;
  draft uuid;
begin
  select * into me from public.profiles where id = p_profile;
  if me.id is null or me.role::text = 'pro' then
    return null;
  end if;

  if public.profile_has_ma_fields(me) and not exists (select 1 from public.ma_listings where owner_id = me.id) then
    insert into public.ma_listings (owner_id, sector, region, type, public_summary, confidential_description, status)
    values (
      me.id, coalesce(btrim(me.ma_sector), ''), coalesce(btrim(me.ma_region), ''), 'cession', '',
      case when coalesce(btrim(me.ma_budget), '') <> '' then 'Ordre de grandeur indiqué à l''inscription : ' || btrim(me.ma_budget) end,
      'draft'
    )
    returning id into draft;
  end if;

  update public.profiles set ma_fields_purpose = 'cession' where id = me.id and public.profile_has_ma_fields(me);
  return draft;
end;
$$;

revoke all on function public.move_cession_fields_to_draft(uuid) from public, anon, authenticated;

-- Le membre dit à quoi correspondent ses valeurs (comptes « à confirmer », ou changement d'avis) : « reprise » les
-- garde comme recherche ; « cession » les transfère dans un brouillon d'annonce. Renvoie l'id du brouillon créé.
create or replace function public.confirm_ma_fields_purpose(p_purpose text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_purpose = 'reprise' then
    update public.profiles set ma_fields_purpose = 'reprise' where id = auth.uid();
    return null;
  elsif p_purpose = 'cession' then
    return public.move_cession_fields_to_draft(auth.uid());
  end if;
  raise exception 'CHOIX_INVALIDE';
end;
$$;

revoke all on function public.confirm_ma_fields_purpose(text) from public, anon;
grant execute on function public.confirm_ma_fields_purpose(text) to authenticated;

-- Inscription : le site indique dans les métadonnées si les champs saisis décrivent une recherche (ma_purpose =
-- reprise) ou la société à céder (cession). Une cession part directement dans un brouillon d'annonce.
create or replace function public.route_signup_ma_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  purpose text;
begin
  if new.role::text = 'pro' or not public.profile_has_ma_fields(new) then
    return new;
  end if;
  select raw_user_meta_data ->> 'ma_purpose' into purpose from auth.users where id = new.id;
  if purpose = 'reprise' then
    update public.profiles set ma_fields_purpose = 'reprise' where id = new.id;
  elsif purpose = 'cession' then
    perform public.move_cession_fields_to_draft(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists route_signup_ma_fields on public.profiles;
create trigger route_signup_ma_fields
  after insert on public.profiles
  for each row execute function public.route_signup_ma_fields();

-- Rattrapage des comptes existants -------------------------------------------------------------------------------
-- Repreneur seul : recherche.
update public.profiles profile set ma_fields_purpose = 'reprise'
where profile.ma_fields_purpose is null and profile.role::text <> 'pro' and public.profile_has_ma_fields(profile)
  and 'reprise' = any(profile.usages) and not ('cession' = any(profile.usages));

-- Cédant seul : brouillon d'annonce (s'il n'en a aucune), valeurs conservées.
do $$
declare
  member uuid;
begin
  for member in
    select profile.id from public.profiles profile
    where profile.ma_fields_purpose is null and profile.role::text <> 'pro' and public.profile_has_ma_fields(profile)
      and 'cession' = any(profile.usages) and not ('reprise' = any(profile.usages))
  loop
    perform public.move_cession_fields_to_draft(member);
  end loop;
end;
$$;

-- Les deux objectifs, ou aucun : rien n'est déduit.
update public.profiles profile set ma_fields_purpose = 'a_confirmer'
where profile.ma_fields_purpose is null and profile.role::text <> 'pro' and public.profile_has_ma_fields(profile);

-- Titre automatique « Cession M&A - secteur » : retiré seulement s'il est exactement celui créé à l'inscription
-- (identique au titre et au secteur conservés dans les métadonnées du compte) et que le compte est cédant seul.
-- Un titre modifié depuis, même commençant par « Cession M&A », est conservé.
update public.profiles profile set title = null
from auth.users account
where account.id = profile.id
  and profile.role::text <> 'pro'
  and profile.usages = array['cession']
  and coalesce(btrim(account.raw_user_meta_data ->> 'ma_sector'), '') <> ''
  and profile.title = account.raw_user_meta_data ->> 'profile_title'
  and profile.title = 'Cession M&A - ' || btrim(account.raw_user_meta_data ->> 'ma_sector')
  and profile.associate_offered_at is null
  and profile.associate_started_at is null
  and profile.investment_readiness is null
  and not exists (select 1 from public.projects project where project.owner_id = profile.id);

commit;
