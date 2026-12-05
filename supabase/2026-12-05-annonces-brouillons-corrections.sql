-- Cycle de vie des annonces (décembre 2026) : brouillons privés, corrections demandées, refus définitif, et ce que
-- gardent les repreneurs qui ont déjà payé. À exécuter APRÈS 2026-12-05-0-statuts-annonces.sql (lancé seul).
--
-- Statuts (colonne status) :
--   draft              brouillon privé : visible de son seul auteur (ni des admins), jamais relu ni débloquable,
--                      champs libres (même vides) ; n'ajoute pas l'objectif « Vendre »
--   active             envoyée : en relecture tant que reviewed_at est vide, publiée ensuite
--   changes_requested  à corriger : motif dans moderation_note ; le cédant modifie puis renvoie en relecture (active)
--   refused            refusée : décision définitive de la modération, que seul un admin peut lever (restore)
--   withdrawn          retirée par le cédant lui-même ; il peut la remettre en ligne
--   sold               vendue
-- Les anciennes annonces retirées par la modération (withdrawn_by_admin) deviennent « refused », sans requalification.
--
-- Repreneurs qui ont déjà débloqué un dossier (contact_unlocked_at) : ils gardent le dossier (get_ma_listing_detail)
-- et la conversation quel que soit le statut ultérieur de l'annonce ; ce qui a été payé et partagé n'est pas repris.
-- Aucun nouveau déblocage hors d'une annonce publiée (request_listing_access, unlock_listing_contact). Une annonce
-- déjà débloquée ne peut plus être supprimée par son auteur : il la retire.

begin;

-- 1. Statuts ------------------------------------------------------------------------------------------------------
-- Base Supabase : le statut est du type ma_listing_status ; ses nouvelles valeurs viennent de
-- 2026-12-05-0-statuts-annonces.sql, à exécuter seul avant ce fichier.
do $$
begin
  if exists (select 1 from pg_type where typname = 'ma_listing_status')
     and not exists (
       select 1 from pg_enum value join pg_type type on type.oid = value.enumtypid
       where type.typname = 'ma_listing_status' and value.enumlabel = 'refused'
     ) then
    raise exception 'Exécutez d''abord supabase/2026-12-05-0-statuts-annonces.sql (seul), puis ce fichier';
  end if;
end;
$$;

update public.ma_listings set status = 'refused' where status = 'withdrawn' and withdrawn_by_admin;

-- Statut en texte (base de test locale) : liste fermée. Avec le type énuméré, c'est le type qui la ferme.
do $$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'ma_listings' and column_name = 'status') = 'text' then
    alter table public.ma_listings drop constraint if exists ma_listings_status_check;
    alter table public.ma_listings add constraint ma_listings_status_check
      check (status in ('draft', 'active', 'changes_requested', 'refused', 'withdrawn', 'sold'));
  end if;
end;
$$;

-- Une annonce envoyée a ses champs essentiels ; un brouillon peut les laisser vides.
alter table public.ma_listings drop constraint if exists ma_listings_submitted_fields;
alter table public.ma_listings add constraint ma_listings_submitted_fields
  check (status = 'draft' or (btrim(sector) <> '' and btrim(region) <> '' and btrim(public_summary) <> ''));

-- Date du (dernier) envoi en relecture ; vide pour un brouillon.
alter table public.ma_listings add column if not exists submitted_at timestamptz;
update public.ma_listings set submitted_at = created_at where status <> 'draft' and submitted_at is null;
grant select (submitted_at) on public.ma_listings to authenticated;

-- 2. Règles du propriétaire --------------------------------------------------------------------------------------
create or replace function public.enforce_ma_listing_moderation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'active') then
      raise exception 'STATUT_INVALIDE' using detail = 'Une nouvelle annonce est un brouillon ou part en relecture';
    end if;
    new.reviewed_at := null;
    new.moderation_note := null;
    new.withdrawn_by_admin := false;
    new.submitted_at := case when new.status = 'active' then now() end;
    return new;
  end if;

  new.reviewed_at := old.reviewed_at;
  new.moderation_note := old.moderation_note;
  new.withdrawn_by_admin := old.withdrawn_by_admin;
  new.submitted_at := old.submitted_at;

  -- Refusée : plus rien ne se modifie sans la modération.
  if old.status = 'refused' then
    raise exception 'ANNONCE_REFUSEE' using detail = 'Annonce refusée par la modération : contactez l''équipe GoFounders si vous pensez qu''il s''agit d''une erreur';
  end if;

  if new.status is distinct from old.status then
    if new.status in ('refused', 'changes_requested') then
      raise exception 'STATUT_RESERVE_MODERATION' using detail = 'Ce statut est posé par la modération';
    end if;
    if new.status = 'draft' then
      raise exception 'DEJA_ENVOYEE' using detail = 'Une annonce envoyée ne redevient pas un brouillon';
    end if;
    if old.status = 'draft' and new.status <> 'active' then
      raise exception 'STATUT_INVALIDE' using detail = 'Un brouillon s''envoie en relecture ou se supprime';
    end if;
    if old.withdrawn_by_admin and new.status = 'active' then
      raise exception 'Annonce retirée par la modération : contactez l''équipe GoFounders pour la remettre en ligne';
    end if;
    -- Envoi d'un brouillon ou renvoi après corrections : nouvelle relecture.
    if new.status = 'active' and old.status in ('draft', 'changes_requested') then
      new.reviewed_at := null;
      new.submitted_at := now();
      return new;
    end if;
  end if;

  if (new.sector, new.region, new.type, new.revenue, new.margin, new.age, new.price_min, new.price_max,
      new.public_summary, new.public_title, new.sale_reason, new.confidential_description, new.contact_info,
      new.revenue_year, new.revenue_history, new.included_assets, new.monthly_visitors, new.acquisition_channels,
      new.team_size, new.owner_hours_per_week, new.growth_notes)
     is distinct from
     (old.sector, old.region, old.type, old.revenue, old.margin, old.age, old.price_min, old.price_max,
      old.public_summary, old.public_title, old.sale_reason, old.confidential_description, old.contact_info,
      old.revenue_year, old.revenue_history, old.included_assets, old.monthly_visitors, old.acquisition_channels,
      old.team_size, old.owner_hours_per_week, old.growth_notes) then
    new.reviewed_at := null;
  end if;

  return new;
end;
$$;

-- Annonce déjà débloquée par un repreneur : on la retire, on ne la supprime pas (il garde son dossier).
create or replace function public.listing_has_unlocks(p_listing uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ma_access_requests request
    where request.listing_id = p_listing and request.contact_unlocked_at is not null
  );
$$;

revoke all on function public.listing_has_unlocks(uuid) from public, anon;
grant execute on function public.listing_has_unlocks(uuid) to authenticated;

create or replace function public.protect_unlocked_listing()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and public.listing_has_unlocks(old.id) then
    raise exception 'ANNONCE_DEBLOQUEE' using detail = 'Des repreneurs ont débloqué ce dossier : retirez l''annonce au lieu de la supprimer';
  end if;
  return old;
end;
$$;

drop trigger if exists protect_unlocked_listing on public.ma_listings;
create trigger protect_unlocked_listing
  before delete on public.ma_listings
  for each row execute function public.protect_unlocked_listing();

-- 3. Objectif « Vendre » et relecture : à l'envoi, pas à la création d'un brouillon --------------------------------
create or replace function public.add_usage_on_listing_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status in ('draft', 'changes_requested')) then
    perform public.add_profile_usage(new.owner_id, 'cession');
  end if;
  return new;
end;
$$;

drop trigger if exists add_usage_on_listing_created on public.ma_listings;
create trigger add_usage_on_listing_created
  after insert or update of status on public.ma_listings
  for each row execute function public.add_usage_on_listing_created();

create or replace function public.notify_admins_new_listing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status <> 'active' or new.reviewed_at is not null
     or (tg_op = 'UPDATE' and old.status not in ('draft', 'changes_requested')) then
    return new;
  end if;

  insert into public.notifications (user_id, title, body, link_url)
  select admin.id,
         case when tg_op = 'UPDATE' and old.status = 'changes_requested' then 'Annonce corrigée à relire : ' else 'Annonce à relire : ' end || new.sector,
         left(coalesce(new.public_summary, '') || ' (' || new.region || ')', 300), '/admin/annonces'
  from public.profiles admin
  where admin.is_admin and admin.id is distinct from new.owner_id;

  return new;
end;
$$;

drop trigger if exists notify_admins_new_listing on public.ma_listings;
create trigger notify_admins_new_listing
  after insert or update of status on public.ma_listings
  for each row execute function public.notify_admins_new_listing();

-- E-mail « annonce à corriger » (modèle dans backend/app/emails.py).
alter table public.email_outbox drop constraint if exists email_outbox_template_check;
alter table public.email_outbox add constraint email_outbox_template_check check (template in (
  'new_message', 'access_request', 'access_approved', 'access_refused', 'contact_unlocked', 'project_invite',
  'listing_published', 'listing_rejected', 'listing_withdrawn', 'listing_restored', 'listing_changes_requested'
));

-- 4. Modération : publier, demander des corrections, refuser, retirer, rétablir -----------------------------------
create or replace function public.moderate_ma_listing(p_listing_id uuid, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  listing record;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  label text;
begin
  if not public.viewer_is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;

  select ma.id, ma.owner_id, ma.sector, ma.region, ma.public_title, ma.status, ma.reviewed_at into listing
  from public.ma_listings ma where ma.id = p_listing_id for update;

  if listing.id is null or listing.status = 'draft' then
    raise exception 'Annonce introuvable';
  end if;

  label := coalesce(nullif(btrim(listing.public_title), ''), listing.sector || ', ' || listing.region);

  if p_action = 'approve' then
    if listing.status <> 'active' then
      raise exception 'Seule une annonce envoyée en relecture peut être publiée';
    end if;
    update public.ma_listings set reviewed_at = now(), moderation_note = note where id = p_listing_id;

    if listing.reviewed_at is null then
      insert into public.notifications (user_id, title, body, link_url)
      values (listing.owner_id, 'Annonce en ligne', 'Votre annonce « ' || label || ' » a été relue et elle est maintenant visible.', '/ma/annonce/' || p_listing_id::text);
      perform public.enqueue_email(listing.owner_id, 'listing_published', jsonb_build_object('listing_label', label, 'listing_id', p_listing_id),
        'listing_published:' || p_listing_id || ':' || floor(extract(epoch from now()) / 60)::bigint);
    end if;
  elsif p_action in ('request_changes', 'reject', 'withdraw') then
    if note is null or length(note) < 5 then
      raise exception 'Indiquez le motif (il est envoyé au vendeur)';
    end if;

    if p_action = 'request_changes' then
      if listing.status not in ('active', 'changes_requested') then
        raise exception 'Des corrections ne peuvent être demandées que sur une annonce envoyée ou publiée';
      end if;
      update public.ma_listings
      set status = 'changes_requested', reviewed_at = null, moderation_note = left(note, 500)
      where id = p_listing_id;

      insert into public.notifications (user_id, title, body, link_url)
      values (listing.owner_id, 'Annonce à corriger', left('Votre annonce « ' || label || ' » doit être corrigée avant publication : ' || note, 300), '/ma/mes-annonces');
      perform public.enqueue_email(listing.owner_id, 'listing_changes_requested', jsonb_build_object('listing_label', label, 'reason', left(note, 500)),
        'request_changes:' || p_listing_id || ':' || floor(extract(epoch from now()) / 60)::bigint);
      return;
    end if;

    update public.ma_listings
    set status = 'refused', withdrawn_by_admin = true, reviewed_at = now(), moderation_note = left(note, 500)
    where id = p_listing_id;

    insert into public.notifications (user_id, title, body, link_url)
    values (
      listing.owner_id,
      case when p_action = 'reject' then 'Annonce refusée' else 'Annonce retirée par la modération' end,
      left('Votre annonce « ' || label || ' » ' || case when p_action = 'reject' then 'a été refusée' else 'a été retirée' end || ' : ' || note, 300),
      '/ma/mes-annonces'
    );
    perform public.enqueue_email(
      listing.owner_id,
      case when p_action = 'reject' then 'listing_rejected' else 'listing_withdrawn' end,
      jsonb_build_object('listing_label', label, 'reason', left(note, 500)),
      p_action || ':' || p_listing_id || ':' || floor(extract(epoch from now()) / 60)::bigint
    );
  elsif p_action = 'restore' then
    update public.ma_listings
    set status = 'active', withdrawn_by_admin = false, reviewed_at = now(), moderation_note = note
    where id = p_listing_id;

    insert into public.notifications (user_id, title, body, link_url)
    values (listing.owner_id, 'Annonce remise en ligne', 'Votre annonce « ' || label || ' » est de nouveau visible.', '/ma/annonce/' || p_listing_id::text);
    perform public.enqueue_email(listing.owner_id, 'listing_restored', jsonb_build_object('listing_label', label, 'listing_id', p_listing_id),
      'listing_restored:' || p_listing_id || ':' || floor(extract(epoch from now()) / 60)::bigint);
  else
    raise exception 'Action inconnue';
  end if;
end;
$$;

revoke all on function public.moderate_ma_listing(uuid, text, text) from public, anon;
grant execute on function public.moderate_ma_listing(uuid, text, text) to authenticated;

-- Liste de modération : jamais les brouillons (privés).
create or replace function public.admin_list_ma_listings(p_filter text default 'to_review')
returns table (
  id uuid, owner_id uuid, owner_name text, sector text, region text, type text, revenue numeric, margin numeric,
  age integer, price_min numeric, price_max numeric, public_summary text, sale_reason text,
  confidential_description text, contact_info text, status text, created_at timestamptz, reviewed_at timestamptz,
  moderation_note text, withdrawn_by_admin boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.viewer_is_admin() then
    raise exception 'Réservé aux administrateurs';
  end if;

  return query
  select
    listing.id, listing.owner_id, owner.display_name, listing.sector, listing.region, listing.type::text,
    listing.revenue::numeric, listing.margin::numeric, listing.age::integer, listing.price_min::numeric, listing.price_max::numeric,
    listing.public_summary, listing.sale_reason, listing.confidential_description, listing.contact_info,
    listing.status::text, listing.created_at, listing.reviewed_at, listing.moderation_note, listing.withdrawn_by_admin
  from public.ma_listings listing
  left join public.profiles owner on owner.id = listing.owner_id
  where listing.status <> 'draft'
    and case coalesce(p_filter, 'to_review')
      when 'to_review' then listing.status = 'active' and listing.reviewed_at is null
      when 'active' then listing.status = 'active'
      when 'changes_requested' then listing.status = 'changes_requested'
      when 'refused' then listing.status = 'refused'
      when 'withdrawn' then listing.status = 'refused'
      else true
    end
  order by coalesce(listing.submitted_at, listing.created_at) desc
  limit 200;
end;
$$;

-- 5. Dossier et déblocage ----------------------------------------------------------------------------------------
-- Propriétaire : toujours. Admin : sauf brouillon. Repreneur qui a débloqué : quel que soit le statut ultérieur.
create or replace function public.get_ma_listing_detail(listing_id uuid)
returns setof public.ma_listings
language sql
stable
security definer
set search_path = public
as $$
  select listing.*
  from public.ma_listings listing
  where listing.id = listing_id
    and (
      listing.owner_id = auth.uid()
      or (listing.status <> 'draft' and public.viewer_is_admin())
      or (
        listing.status <> 'draft'
        and exists (
          select 1 from public.ma_access_requests request
          where request.listing_id = listing.id and request.buyer_id = auth.uid() and request.contact_unlocked_at is not null
        )
      )
      or (
        listing.status = 'active'
        and listing.reviewed_at is not null
        and public.has_unlocked_listing_access(listing.id, auth.uid())
      )
    );
$$;

-- Déblocage après paiement : seulement si l'annonce est encore publiée (sinon apply_purchase prévient les admins,
-- qui remboursent).
create or replace function public.unlock_listing_contact(p_user uuid, p_listing uuid, p_reference text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  request record;
  label text;
begin
  if not exists (select 1 from public.ma_listings where id = p_listing and status = 'active' and reviewed_at is not null) then
    return false;
  end if;

  update public.ma_access_requests
  set status = 'approved',
      decided_at = coalesce(decided_at, now()),
      contact_unlocked_at = now(),
      unlock_reference = p_reference
  where listing_id = p_listing and buyer_id = p_user and status in ('pending', 'approved') and contact_unlocked_at is null
  returning id, owner_id, snapshot into request;

  if request.id is null then
    return false;
  end if;

  label := coalesce(request.snapshot ->> 'listing_label', 'votre annonce');

  insert into public.notifications (user_id, title, body, link_url)
  values (request.owner_id, 'Un repreneur a ouvert votre dossier', left(coalesce(request.snapshot ->> 'buyer_name', 'Un repreneur') || ' a débloqué votre dossier « ' || label || ' » : il a accepté l''engagement de confidentialité et peut vous contacter.', 300), '/ma/mes-annonces');
  perform public.enqueue_email(request.owner_id, 'contact_unlocked', jsonb_build_object('listing_label', label), 'contact_unlocked:' || request.id);

  return true;
end;
$$;

revoke all on function public.unlock_listing_contact(uuid, uuid, text) from public, anon, authenticated;

commit;
