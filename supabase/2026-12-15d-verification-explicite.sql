-- « Dossier vérifié » explicite : l'admin coche ce qu'il a contrôlé (liste fermée), la fiche affiche ces points
-- et la date du contrôle (verified_at). À exécuter après 2026-12-15c-verification-nouvel-essai.sql.
--
-- Points possibles (identiques à VERIFIED_CHECKS dans src/app/core/ma/listing-options.ts) :
--   chiffre_affaires  chiffre d'affaires déclaré
--   marge             marge ou résultat
--   anciennete        ancienneté de l'entreprise (Kbis ou SIREN)
--   actifs            ce qui est vendu (bail, matériel, stock…)

alter table public.ma_listings
  add column if not exists verified_checks text[] not null default '{}';

alter table public.ma_listings drop constraint if exists ma_listings_verified_checks_valid;
alter table public.ma_listings add constraint ma_listings_verified_checks_valid
  check (verified_checks <@ array['chiffre_affaires', 'marge', 'anciennete', 'actifs']::text[]);

grant select (verified_checks) on public.ma_listings to anon, authenticated;

-- Les dossiers déjà vérifiés l'ont été selon la consigne de la page admin : CA, marge, ancienneté.
update public.ma_listings
set verified_checks = array['chiffre_affaires', 'marge', 'anciennete']
where verified and verified_checks = '{}';

-- La colonne ne se modifie que côté serveur, comme verified et verified_at.
create or replace function public.enforce_ma_listing_entitlements()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.featured_until := null;
      new.verified := false;
      new.verified_at := null;
      new.verified_checks := '{}';
    else
      new.featured_until := old.featured_until;
      new.verified := old.verified;
      new.verified_at := old.verified_at;
      new.verified_checks := old.verified_checks;
    end if;
  end if;

  return new;
end;
$$;

-- Décision de l'admin : les points contrôlés sont obligatoires pour valider.
drop function if exists public.decide_listing_verification(uuid, boolean, text);

create or replace function public.decide_listing_verification(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null,
  p_checks text[] default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.ma_verification_requests%rowtype;
  checks text[] := coalesce(p_checks, '{}');
begin
  if not public.viewer_is_admin() then
    raise exception 'RESERVE_ADMIN';
  end if;

  select * into request from public.ma_verification_requests where id = p_request_id;
  if request.id is null or request.status <> 'pending' then
    raise exception 'DEMANDE_INTROUVABLE';
  end if;

  if p_approve and (cardinality(checks) = 0
      or not checks <@ array['chiffre_affaires', 'marge', 'anciennete', 'actifs']::text[]) then
    raise exception 'POINTS_CONTROLES_REQUIS';
  end if;

  update public.ma_verification_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      admin_note = nullif(btrim(coalesce(p_note, '')), ''),
      decided_at = now()
  where id = p_request_id;

  if p_approve then
    update public.ma_listings
    set verified = true,
        verified_at = now(),
        verified_checks = (select array_agg(distinct value order by value) from unnest(checks) as value)
    where id = request.listing_id;
  end if;

  if request.owner_id is not null then
    insert into public.notifications (user_id, title, body, link_url)
    values (
      request.owner_id,
      case when p_approve then 'Dossier vérifié' else 'Vérification non validée' end,
      case
        when p_approve then 'Votre annonce affiche maintenant les justificatifs contrôlés par GoFounders.'
        else 'Votre dossier n''a pas pu être vérifié' || coalesce(' : ' || nullif(btrim(coalesce(p_note, '')), ''), '.')
      end,
      '/ma/mes-annonces'
    );
  end if;
end;
$$;

revoke all on function public.decide_listing_verification(uuid, boolean, text, text[]) from public, anon;
grant execute on function public.decide_listing_verification(uuid, boolean, text, text[]) to authenticated;
