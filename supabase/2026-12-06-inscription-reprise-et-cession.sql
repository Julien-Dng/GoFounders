-- Inscription « reprendre ET céder » (décembre 2026). À exécuter APRÈS 2026-12-05b-recherche-reprise-cession.sql.
--
-- Avec les deux objectifs, l'inscription demande deux blocs distincts : la recherche de reprise (ma_sector / ma_budget /
-- ma_region du profil, ma_purpose = reprise) et, en option, la société à céder, transmise dans les métadonnées du compte
-- (cession_sector, cession_budget, cession_region). Cette dernière ouvre un brouillon d'annonce privé, comme pour un
-- cédant seul. Rejouable ; aucune donnée existante modifiée.

begin;

create or replace function public.route_signup_ma_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb;
  purpose text;
  cession_sector text;
  cession_budget text;
  cession_region text;
begin
  if new.role::text = 'pro' then
    return new;
  end if;
  select raw_user_meta_data into meta from auth.users where id = new.id;
  purpose := meta ->> 'ma_purpose';

  if public.profile_has_ma_fields(new) then
    if purpose = 'reprise' then
      update public.profiles set ma_fields_purpose = 'reprise' where id = new.id;
    elsif purpose = 'cession' then
      perform public.move_cession_fields_to_draft(new.id);
    end if;
  end if;

  -- Société à céder saisie à part (compte qui reprend aussi) : brouillon d'annonce, s'il n'en a encore aucune.
  cession_sector := btrim(coalesce(meta ->> 'cession_sector', ''));
  cession_budget := btrim(coalesce(meta ->> 'cession_budget', ''));
  cession_region := btrim(coalesce(meta ->> 'cession_region', ''));
  if (cession_sector <> '' or cession_budget <> '' or cession_region <> '')
     and not exists (select 1 from public.ma_listings where owner_id = new.id) then
    insert into public.ma_listings (owner_id, sector, region, type, public_summary, confidential_description, status)
    values (
      new.id, cession_sector, cession_region, 'cession', '',
      case when cession_budget <> '' then 'Ordre de grandeur indiqué à l''inscription : ' || cession_budget end,
      'draft'
    );
  end if;

  return new;
end;
$$;

commit;
