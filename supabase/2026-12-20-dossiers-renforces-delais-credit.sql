-- Dossiers standards et renforcés, délais de réponse, disponibilité et crédit (décembre 2026, V8).
--
-- 1. Mode de confidentialité choisi par le cédant (étape « Confidentialité » du dépôt) :
--      standard   (par défaut) : engagement de confidentialité puis paiement de 50 €, sans accord du cédant (inchangé) ;
--      reinforced : demande d'accès GRATUITE d'abord (nom, ville, présentation, budget, projet) ; le cédant accepte ou
--                   refuse ; après son accord, le repreneur choisit de payer ou non (même engagement, même prix).
--    Aucun débit sans accord du cédant en mode renforcé : request_listing_access, unlock_listing_contact et la
--    création du paiement (can_unlock_listing, back Python) exigent l'accord.
-- 2. Délais : sans décision du cédant, relance après 24 h puis expiration après 72 h (la demande peut être renouvelée ;
--    un refus la ferme pour cette version de l'annonce). Une modification de l'annonce (nouvelle relecture), son retrait
--    ou le passage en mode standard rend caduque une demande ou un accord non utilisé.
-- 3. Disponibilité : le cédant confirme tous les 30 jours que l'entreprise est toujours à vendre (rappel à 27 jours).
--    Sans confirmation, l'annonce est retirée des résultats (statut withdrawn, availability_suspended_at) ;
--    « Confirmer et réactiver » la remet en ligne. Les dossiers déjà payés restent accessibles.
-- 4. Crédit : 7 jours après le premier message du repreneur (sur la plateforme, après un déblocage payé), sans réponse
--    du cédant, le dossier part en vérification ; un admin accorde un crédit de 50 € ou refuse avec un motif. Le crédit
--    sert au déblocage d'une autre entreprise ; aucun remboursement bancaire. Les déblocages antérieurs à ce fichier
--    gardent leurs conditions (pas de crédit).
-- Échéances traitées par process_ma_deadlines(), planifiée toutes les 15 minutes avec pg_cron s'il est activé.
-- Jamais d'information confidentielle dans un e-mail. À exécuter après 2026-12-17b-listes-fermees.sql. Rejouable.

-- 1. Annonces : mode de confidentialité et disponibilité -----------------------------------------------------------
alter table public.ma_listings add column if not exists confidentiality_mode text not null default 'standard';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ma_listings_confidentiality_mode_valide') then
    alter table public.ma_listings add constraint ma_listings_confidentiality_mode_valide
      check (confidentiality_mode in ('standard', 'reinforced'));
  end if;
end;
$$;
grant select (confidentiality_mode) on public.ma_listings to anon, authenticated;

-- Dernière confirmation de disponibilité (les annonces existantes ont 30 jours à partir de ce fichier), rappel envoyé,
-- retrait automatique faute de confirmation. Lues par le propriétaire (get_my_ma_listings), jamais par le public.
alter table public.ma_listings add column if not exists availability_confirmed_at timestamptz not null default now();
alter table public.ma_listings add column if not exists availability_reminded_at timestamptz;
alter table public.ma_listings add column if not exists availability_suspended_at timestamptz;

-- Le propriétaire ne modifie pas ces dates lui-même : confirmer passe par confirm_listing_availability().
-- Remise en ligne ou publication par la modération : la disponibilité vaut confirmée à cet instant.
create or replace function public.track_ma_listing_availability()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and current_user in ('authenticated', 'anon') then
    new.availability_confirmed_at := old.availability_confirmed_at;
    new.availability_reminded_at := old.availability_reminded_at;
    new.availability_suspended_at := old.availability_suspended_at;
  end if;

  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      new.availability_confirmed_at := now();
      new.availability_reminded_at := null;
      new.availability_suspended_at := null;
    end if;
    return new;
  end if;

  if (new.status::text = 'active' and old.status::text is distinct from 'active')
     or (new.reviewed_at is not null and old.reviewed_at is null) then
    new.availability_confirmed_at := now();
    new.availability_reminded_at := null;
    new.availability_suspended_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists track_ma_listing_availability on public.ma_listings;
create trigger track_ma_listing_availability
  before insert or update on public.ma_listings
  for each row execute function public.track_ma_listing_availability();

-- Confirmer la disponibilité (annonce en ligne) ou la réactiver après un retrait automatique. Renvoie « confirmed »,
-- « reactivated » (de nouveau en ligne) ou « review » (modifiée pendant le retrait : nouvelle relecture).
create or replace function public.confirm_listing_availability(p_listing_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  listing public.ma_listings%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  select * into listing from public.ma_listings where id = p_listing_id and owner_id = auth.uid() for update;
  if listing.id is null then
    raise exception 'ANNONCE_INTROUVABLE' using detail = 'Annonce introuvable ou qui ne vous appartient pas';
  end if;

  if listing.status::text = 'active' then
    update public.ma_listings
    set availability_confirmed_at = now(), availability_reminded_at = null, availability_suspended_at = null
    where id = listing.id;
    return 'confirmed';
  end if;

  if listing.status::text = 'withdrawn' and listing.availability_suspended_at is not null and not listing.withdrawn_by_admin then
    update public.ma_listings set status = 'active', updated_at = now() where id = listing.id;
    return case when listing.reviewed_at is null then 'review' else 'reactivated' end;
  end if;

  raise exception 'CONFIRMATION_INDISPONIBLE' using detail = 'Cette annonce n''attend pas de confirmation de disponibilité';
end;
$$;
revoke all on function public.confirm_listing_availability(uuid) from public, anon;
grant execute on function public.confirm_listing_availability(uuid) to authenticated;

-- 2. Demandes d'accès préalables (mode renforcé) -------------------------------------------------------------------
-- Présentation du repreneur figée à la demande (il a accepté de la partager avec ce cédant). Sans accès direct.
create table if not exists public.ma_listing_inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.ma_listings(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade,
  -- pending (en attente), approved (accord, paiement possible), refused, expired (72 h sans décision),
  -- obsolete (annonce modifiée, retirée ou repassée en mode standard), paid (dossier débloqué)
  status text not null default 'pending' check (status in ('pending', 'approved', 'refused', 'expired', 'obsolete', 'paid')),
  buyer_name text not null,
  buyer_location text,
  buyer_bio text,
  budget text not null,
  project text not null,
  consent_at timestamptz not null default now(),
  -- Version de l'annonce (date de sa relecture) : l'accord ne vaut que pour cette version.
  listing_reviewed_at timestamptz not null,
  listing_label text not null,
  created_at timestamptz not null default now(),
  deadline_at timestamptz not null default now() + interval '72 hours',
  reminded_at timestamptz,
  decided_at timestamptz
);
create index if not exists ma_listing_inquiries_listing on public.ma_listing_inquiries (listing_id, buyer_id, created_at desc);
create index if not exists ma_listing_inquiries_open on public.ma_listing_inquiries (status) where status in ('pending', 'approved');

alter table public.ma_listing_inquiries enable row level security;
revoke all on public.ma_listing_inquiries from anon, authenticated;

-- Accord du cédant encore valable pour cette version de l'annonce.
create or replace function public.has_listing_approval(p_listing uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.ma_listing_inquiries inquiry
    join public.ma_listings listing on listing.id = inquiry.listing_id
    where inquiry.listing_id = p_listing and inquiry.buyer_id = p_user and inquiry.status = 'approved'
      and listing.status::text = 'active' and listing.reviewed_at = inquiry.listing_reviewed_at
      and listing.confidentiality_mode = 'reinforced'
  );
$$;
revoke all on function public.has_listing_approval(uuid, uuid) from public, anon, authenticated;

-- Le membre peut-il payer l'ouverture de ce dossier maintenant ? Annonce publiée, engagement de confidentialité
-- accepté, dossier pas encore ouvert et, en mode renforcé, accord du cédant. Back Python avant le paiement Stripe.
create or replace function public.can_unlock_listing(p_user uuid, p_listing uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.ma_listings listing
    join public.ma_access_requests request on request.listing_id = listing.id and request.buyer_id = p_user
    where listing.id = p_listing and listing.status::text = 'active' and listing.reviewed_at is not null
      and request.status in ('pending', 'approved') and request.contact_unlocked_at is null
      and (listing.confidentiality_mode = 'standard' or public.has_listing_approval(p_listing, p_user))
  );
$$;
revoke all on function public.can_unlock_listing(uuid, uuid) from public, anon, authenticated;

-- Demande d'accès gratuite. Budget en liste fermée, projet de 20 à 1 200 caractères, accord de partage obligatoire.
create or replace function public.request_listing_inquiry(p_listing_id uuid, p_budget text, p_project text, p_consent boolean)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  buyer public.profiles%rowtype;
  listing public.ma_listings%rowtype;
  previous record;
  clean_project text := btrim(coalesce(p_project, ''));
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  select * into buyer from public.profiles where id = auth.uid();
  if buyer.id is null or buyer.role::text = 'pro' then
    raise exception 'ACCES_REPRENEUR_REQUIS' using detail = 'La demande d''accès est réservée aux membres (hors comptes professionnels)';
  end if;

  select * into listing from public.ma_listings
  where id = p_listing_id and status::text = 'active' and reviewed_at is not null;
  if listing.id is null or listing.owner_id = buyer.id or listing.confidentiality_mode <> 'reinforced' then
    raise exception 'ANNONCE_INDISPONIBLE' using detail = 'Cette annonce ne permet pas de demande d''accès';
  end if;

  if exists (select 1 from public.ma_access_requests where listing_id = listing.id and buyer_id = buyer.id and contact_unlocked_at is not null) then
    raise exception 'DOSSIER_DEJA_OUVERT' using detail = 'Vous avez déjà ouvert ce dossier';
  end if;

  if coalesce(p_consent, false) is not true then
    raise exception 'ACCORD_PARTAGE_REQUIS' using detail = 'Acceptez de partager votre présentation avec le cédant';
  end if;
  if p_budget is null or not (p_budget = any(public.gf_budget_ranges())) then
    raise exception 'BUDGET_REQUIS' using detail = 'Choisissez votre budget dans la liste';
  end if;
  if char_length(clean_project) < 20 or char_length(clean_project) > 1200 then
    raise exception 'PROJET_REQUIS' using detail = 'Présentez votre projet de reprise (20 à 1 200 caractères)';
  end if;

  -- Une demande à la fois pour cette version de l'annonce ; une demande expirée (ou caduque) se renouvelle.
  select inquiry.status, inquiry.deadline_at into previous
  from public.ma_listing_inquiries inquiry
  where inquiry.listing_id = listing.id and inquiry.buyer_id = buyer.id and inquiry.listing_reviewed_at = listing.reviewed_at
  order by inquiry.created_at desc
  limit 1;
  if previous.status = 'refused' then
    raise exception 'DEMANDE_REFUSEE' using detail = 'Le cédant n''a pas donné suite à votre demande';
  end if;
  if previous.status in ('approved', 'paid') or (previous.status = 'pending' and previous.deadline_at > now()) then
    raise exception 'DEMANDE_EXISTANTE' using detail = 'Une demande existe déjà pour cette annonce';
  end if;

  -- Garde-fou contre les envois en masse : 10 demandes par jour.
  if (select count(*) from public.ma_listing_inquiries where buyer_id = buyer.id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'TROP_DE_DEMANDES' using detail = 'Vous avez envoyé beaucoup de demandes aujourd''hui : réessayez demain';
  end if;

  update public.ma_listing_inquiries
  set status = 'expired'
  where listing_id = listing.id and buyer_id = buyer.id and status = 'pending';

  insert into public.ma_listing_inquiries (
    listing_id, buyer_id, owner_id, buyer_name, buyer_location, buyer_bio, budget, project, listing_reviewed_at, listing_label
  )
  values (
    listing.id, buyer.id, listing.owner_id,
    coalesce(nullif(btrim(buyer.display_name), ''), 'Repreneur'),
    nullif(btrim(buyer.location), ''),
    left(nullif(btrim(buyer.bio), ''), 1500),
    p_budget, left(clean_project, 1200), listing.reviewed_at,
    coalesce(nullif(btrim(listing.public_title), ''), listing.sector || ', ' || listing.region)
  )
  returning id into new_id;

  insert into public.notifications (user_id, title, body, link_url)
  values (listing.owner_id, 'Nouvelle demande d''accès à votre dossier',
          'Un repreneur demande l''accès à votre dossier « ' || left(coalesce(nullif(btrim(listing.public_title), ''), listing.sector || ', ' || listing.region), 120) || ' ». Répondez sous 72 heures.',
          '/ma/mes-annonces');
  perform public.enqueue_email(listing.owner_id, 'inquiry_received',
    jsonb_build_object('listing_label', coalesce(nullif(btrim(listing.public_title), ''), listing.sector || ', ' || listing.region)),
    'inquiry_received:' || new_id);

  return new_id;
end;
$$;
revoke all on function public.request_listing_inquiry(uuid, text, text, boolean) from public, anon;
grant execute on function public.request_listing_inquiry(uuid, text, text, boolean) to authenticated;

-- Réponse du cédant, avant l'échéance et sur la même version de l'annonce.
create or replace function public.decide_listing_inquiry(p_inquiry_id uuid, p_approve boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  inquiry public.ma_listing_inquiries%rowtype;
  listing public.ma_listings%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  select * into inquiry from public.ma_listing_inquiries where id = p_inquiry_id for update;
  if inquiry.id is null or inquiry.owner_id is distinct from auth.uid() then
    raise exception 'DEMANDE_INTROUVABLE' using detail = 'Demande introuvable';
  end if;

  select * into listing from public.ma_listings where id = inquiry.listing_id;
  if inquiry.status <> 'pending' or inquiry.deadline_at <= now() or listing.status::text <> 'active'
     or listing.reviewed_at is distinct from inquiry.listing_reviewed_at or listing.confidentiality_mode <> 'reinforced' then
    raise exception 'DEMANDE_INDISPONIBLE' using detail = 'Demande déjà traitée, expirée ou devenue caduque';
  end if;

  update public.ma_listing_inquiries
  set status = case when coalesce(p_approve, false) then 'approved' else 'refused' end, decided_at = now()
  where id = inquiry.id;

  if coalesce(p_approve, false) then
    insert into public.notifications (user_id, title, body, link_url)
    values (inquiry.buyer_id, 'Le cédant accepte votre demande',
            'Votre demande d''accès au dossier « ' || left(inquiry.listing_label, 120) || ' » est acceptée : vous pouvez débloquer le dossier si vous le souhaitez.',
            '/ma/annonce/' || inquiry.listing_id);
    perform public.enqueue_email(inquiry.buyer_id, 'inquiry_approved',
      jsonb_build_object('listing_label', inquiry.listing_label, 'listing_id', inquiry.listing_id), 'inquiry_approved:' || inquiry.id);
    return 'approved';
  end if;

  insert into public.notifications (user_id, title, body, link_url)
  values (inquiry.buyer_id, 'Demande d''accès non retenue',
          'Le cédant du dossier « ' || left(inquiry.listing_label, 120) || ' » n''a pas donné suite à votre demande. Aucun montant n''a été débité.',
          '/ma');
  perform public.enqueue_email(inquiry.buyer_id, 'inquiry_refused',
    jsonb_build_object('listing_label', inquiry.listing_label), 'inquiry_refused:' || inquiry.id);
  return 'refused';
end;
$$;
revoke all on function public.decide_listing_inquiry(uuid, boolean) from public, anon;
grant execute on function public.decide_listing_inquiry(uuid, boolean) to authenticated;

-- Dernière demande du membre pour cette annonce, avec son état réel à l'instant (sans attendre la tâche planifiée).
create or replace function public.get_my_listing_inquiry(p_listing_id uuid)
returns table (id uuid, status text, created_at timestamptz, deadline_at timestamptz, decided_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select inquiry.id,
         case
           when inquiry.status in ('pending', 'approved')
                and (listing.status::text <> 'active' or listing.reviewed_at is distinct from inquiry.listing_reviewed_at
                     or listing.confidentiality_mode <> 'reinforced') then 'obsolete'
           when inquiry.status = 'pending' and inquiry.deadline_at <= now() then 'expired'
           when inquiry.status = 'refused' and listing.reviewed_at is distinct from inquiry.listing_reviewed_at then 'obsolete'
           else inquiry.status
         end,
         inquiry.created_at, inquiry.deadline_at, inquiry.decided_at
  from public.ma_listing_inquiries inquiry
  join public.ma_listings listing on listing.id = inquiry.listing_id
  where inquiry.listing_id = p_listing_id and inquiry.buyer_id = auth.uid()
  order by inquiry.created_at desc
  limit 1;
$$;
revoke all on function public.get_my_listing_inquiry(uuid) from public, anon;
grant execute on function public.get_my_listing_inquiry(uuid) to authenticated;

-- Demandes reçues par le cédant, en attente d'une réponse (encore dans le délai), les plus anciennes d'abord.
create or replace function public.list_received_inquiries()
returns table (
  id uuid, listing_id uuid, listing_label text, buyer_name text, buyer_location text, buyer_bio text,
  budget text, project text, created_at timestamptz, deadline_at timestamptz, reminded_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select inquiry.id, inquiry.listing_id, inquiry.listing_label, inquiry.buyer_name, inquiry.buyer_location, inquiry.buyer_bio,
         inquiry.budget, inquiry.project, inquiry.created_at, inquiry.deadline_at, inquiry.reminded_at
  from public.ma_listing_inquiries inquiry
  join public.ma_listings listing on listing.id = inquiry.listing_id
  where inquiry.owner_id = auth.uid() and inquiry.status = 'pending' and inquiry.deadline_at > now()
    and listing.status::text = 'active' and listing.reviewed_at = inquiry.listing_reviewed_at
    and listing.confidentiality_mode = 'reinforced'
  order by inquiry.deadline_at;
$$;
revoke all on function public.list_received_inquiries() from public, anon;
grant execute on function public.list_received_inquiries() to authenticated;

-- 3. Engagement de confidentialité : en mode renforcé, seulement après l'accord du cédant ---------------------------
-- Reprise de 2026-11-13-compte-multi-usages.sql, avec la vérification de l'accord préalable.
create or replace function public.request_listing_access(p_listing_id uuid, p_message text, p_accept_nda boolean, p_nda_version text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  buyer public.profiles%rowtype;
  listing record;
  clean_message text := left(btrim(coalesce(p_message, '')), 1500);
  headers json;
  existing record;
  label text;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  select * into buyer from public.profiles where id = auth.uid();
  if buyer.id is null or buyer.role::text = 'pro' then
    raise exception 'ACCES_REPRENEUR_REQUIS' using detail = 'La demande d''accès est réservée aux membres (hors comptes professionnels)';
  end if;

  select ma.id, ma.owner_id, ma.sector, ma.region, ma.confidentiality_mode into listing
  from public.ma_listings ma
  where ma.id = p_listing_id and ma.status = 'active' and ma.reviewed_at is not null;

  if listing.id is null or listing.owner_id = buyer.id then
    raise exception 'ANNONCE_INDISPONIBLE' using detail = 'Cette annonce n''est pas disponible';
  end if;

  if listing.confidentiality_mode = 'reinforced' and not public.has_listing_approval(listing.id, buyer.id) then
    raise exception 'ACCORD_PREALABLE_REQUIS' using detail = 'Attendez l''accord du cédant avant de débloquer ce dossier';
  end if;

  if not coalesce(p_accept_nda, false) or coalesce(btrim(p_nda_version), '') = '' then
    raise exception 'NDA_REQUIS' using detail = 'L''engagement de confidentialité doit être accepté';
  end if;

  select status into existing from public.ma_access_requests where listing_id = listing.id and buyer_id = buyer.id;

  if existing.status = 'approved' then
    return 'approved';
  end if;

  begin
    headers := current_setting('request.headers', true)::json;
  exception when others then
    headers := null;
  end;

  label := listing.sector || ', ' || listing.region;

  insert into public.ma_access_requests as req (
    listing_id, buyer_id, owner_id, status, message,
    nda_version, nda_accepted_at, nda_ip, nda_user_agent, snapshot
  )
  values (
    listing.id, buyer.id, listing.owner_id, 'pending', nullif(clean_message, ''),
    btrim(p_nda_version), now(),
    nullif(btrim(split_part(coalesce(headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
    left(headers ->> 'user-agent', 300),
    jsonb_build_object(
      'listing_label', label,
      'buyer_name', coalesce(nullif(buyer.display_name, ''), 'Repreneur'),
      'owner_name', coalesce((select nullif(display_name, '') from public.profiles where id = listing.owner_id), 'Cédant')
    )
  )
  on conflict (listing_id, buyer_id) do update
  set status = case when req.status = 'refused' then 'pending' else req.status end,
      message = coalesce(excluded.message, req.message),
      nda_version = excluded.nda_version,
      nda_accepted_at = excluded.nda_accepted_at,
      nda_ip = excluded.nda_ip,
      nda_user_agent = excluded.nda_user_agent,
      snapshot = excluded.snapshot;

  return 'pending';
end;
$$;
revoke all on function public.request_listing_access(uuid, text, boolean, text) from public, anon;
grant execute on function public.request_listing_access(uuid, text, boolean, text) to authenticated;

-- 4. Déblocage : accord exigé en mode renforcé, suivi du crédit ------------------------------------------------------
alter table public.ma_access_requests add column if not exists credit_eligible boolean not null default false;
alter table public.ma_access_requests add column if not exists paid_with_credit boolean not null default false;
-- Premier message du repreneur après le déblocage, et vérification « sans réponse » (review, granted, denied).
alter table public.ma_access_requests add column if not exists first_message_at timestamptz;
alter table public.ma_access_requests add column if not exists credit_status text;
alter table public.ma_access_requests add column if not exists credit_flagged_at timestamptz;
alter table public.ma_access_requests add column if not exists credit_decided_at timestamptz;
alter table public.ma_access_requests add column if not exists credit_reason text;
alter table public.ma_access_requests add column if not exists credit_redeemed_at timestamptz;
alter table public.ma_access_requests add column if not exists credit_redeemed_for uuid references public.ma_listings(id) on delete set null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ma_access_requests_credit_status_valide') then
    alter table public.ma_access_requests add constraint ma_access_requests_credit_status_valide
      check (credit_status is null or credit_status in ('review', 'granted', 'denied'));
  end if;
end;
$$;

-- p_reference « credit:… » : déblocage payé avec un crédit (ne donne pas droit à un nouveau crédit).
create or replace function public.unlock_listing_contact(p_user uuid, p_listing uuid, p_reference text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  request record;
  label text;
  mode text;
begin
  select confidentiality_mode into mode
  from public.ma_listings where id = p_listing and status = 'active' and reviewed_at is not null;
  if mode is null then
    return false;
  end if;

  if mode = 'reinforced' and not public.has_listing_approval(p_listing, p_user) then
    return false;
  end if;

  update public.ma_access_requests
  set status = 'approved',
      decided_at = coalesce(decided_at, now()),
      contact_unlocked_at = now(),
      unlock_reference = p_reference,
      credit_eligible = coalesce(p_reference, '') not like 'credit:%',
      paid_with_credit = coalesce(p_reference, '') like 'credit:%'
  where listing_id = p_listing and buyer_id = p_user and status in ('pending', 'approved') and contact_unlocked_at is null
  returning id, owner_id, snapshot into request;

  if request.id is null then
    return false;
  end if;

  update public.ma_listing_inquiries set status = 'paid'
  where listing_id = p_listing and buyer_id = p_user and status = 'approved';

  label := coalesce(request.snapshot ->> 'listing_label', 'votre annonce');

  insert into public.notifications (user_id, title, body, link_url)
  values (request.owner_id, 'Un repreneur a ouvert votre dossier', left(coalesce(request.snapshot ->> 'buyer_name', 'Un repreneur') || ' a débloqué votre dossier « ' || label || ' » : il a accepté l''engagement de confidentialité et peut vous contacter. Répondez-lui sous 7 jours.', 300), '/ma/mes-annonces');
  perform public.enqueue_email(request.owner_id, 'contact_unlocked', jsonb_build_object('listing_label', label), 'contact_unlocked:' || request.id);

  return true;
end;
$$;
revoke all on function public.unlock_listing_contact(uuid, uuid, text) from public, anon, authenticated;

-- Crédits disponibles du membre (accordés, pas encore utilisés).
create or replace function public.get_my_credit_balance()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.ma_access_requests
  where buyer_id = auth.uid() and credit_status = 'granted' and credit_redeemed_at is null;
$$;
revoke all on function public.get_my_credit_balance() from public, anon;
grant execute on function public.get_my_credit_balance() to authenticated;

-- Suivi de la réponse du cédant et du crédit, pour chaque dossier débloqué par le membre.
create or replace function public.list_my_dossier_credits()
returns table (
  listing_id uuid, credit_eligible boolean, paid_with_credit boolean, first_message_at timestamptz, reply_due_at timestamptz,
  answered boolean, credit_status text, credit_reason text, credit_redeemed boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select request.listing_id, request.credit_eligible, request.paid_with_credit, first_message.at,
         first_message.at + interval '7 days',
         exists (
           select 1 from public.conversations conversation
           join public.messages message on message.conversation_id = conversation.id
           where ((conversation.participant_a = request.buyer_id and conversation.participant_b = request.owner_id)
               or (conversation.participant_b = request.buyer_id and conversation.participant_a = request.owner_id))
             and message.sender_id = request.owner_id and message.created_at >= coalesce(first_message.at, request.contact_unlocked_at)
         ),
         request.credit_status, case when request.credit_status = 'denied' then request.credit_reason end,
         request.credit_redeemed_at is not null
  from public.ma_access_requests request
  left join lateral (
    select coalesce(request.first_message_at, (
      select min(message.created_at)
      from public.conversations conversation
      join public.messages message on message.conversation_id = conversation.id
      where ((conversation.participant_a = request.buyer_id and conversation.participant_b = request.owner_id)
          or (conversation.participant_b = request.buyer_id and conversation.participant_a = request.owner_id))
        and message.sender_id = request.buyer_id and message.created_at >= request.contact_unlocked_at
    )) as at
  ) first_message on true
  where request.buyer_id = auth.uid() and request.contact_unlocked_at is not null;
$$;
revoke all on function public.list_my_dossier_credits() from public, anon;
grant execute on function public.list_my_dossier_credits() to authenticated;

-- Débloquer avec un crédit (au lieu de payer) : mêmes conditions que le paiement, crédit d'une AUTRE entreprise.
create or replace function public.unlock_listing_with_credit(p_listing_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  credit record;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  if not public.can_unlock_listing(auth.uid(), p_listing_id) then
    raise exception 'DEBLOCAGE_INDISPONIBLE' using detail = 'Acceptez l''engagement de confidentialité (et attendez l''accord du cédant en mode renforcé)';
  end if;

  select id into credit from public.ma_access_requests
  where buyer_id = auth.uid() and credit_status = 'granted' and credit_redeemed_at is null and listing_id is distinct from p_listing_id
  order by credit_decided_at
  limit 1
  for update skip locked;
  if credit.id is null then
    raise exception 'CREDIT_INDISPONIBLE' using detail = 'Aucun crédit disponible. Aucun paiement effectué';
  end if;

  if not public.unlock_listing_contact(auth.uid(), p_listing_id, 'credit:' || credit.id) then
    raise exception 'DEBLOCAGE_INDISPONIBLE' using detail = 'Ce dossier ne peut pas être débloqué pour le moment';
  end if;

  update public.ma_access_requests set credit_redeemed_at = now(), credit_redeemed_for = p_listing_id where id = credit.id;

  -- Historique des paiements : dossier obtenu avec un crédit, à 0 €.
  insert into public.payments (user_id, product, listing_id, stripe_session_id, amount_cents)
  values (auth.uid(), 'INTRO', p_listing_id, 'credit:' || credit.id, 0)
  on conflict (stripe_session_id) do nothing;

  return true;
end;
$$;
revoke all on function public.unlock_listing_with_credit(uuid) from public, anon;
grant execute on function public.unlock_listing_with_credit(uuid) to authenticated;

-- 5. Modération des crédits ------------------------------------------------------------------------------------------
create or replace function public.admin_list_credit_reviews()
returns table (
  id uuid, listing_id uuid, listing_label text, buyer_name text, owner_name text, unlocked_at timestamptz,
  first_message_at timestamptz, reply_due_at timestamptz, late_reply_at timestamptz, flagged_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not coalesce((select profile.is_admin from public.profiles profile where profile.id = auth.uid()), false) then
    raise exception 'ADMIN_REQUIS';
  end if;

  return query
  select request.id, request.listing_id,
         coalesce(listing.public_title, request.snapshot ->> 'listing_label', 'Annonce'),
         coalesce(request.snapshot ->> 'buyer_name', 'Repreneur'), coalesce(request.snapshot ->> 'owner_name', 'Cédant'),
         request.contact_unlocked_at, request.first_message_at, request.first_message_at + interval '7 days',
         (select min(message.created_at)
          from public.conversations conversation
          join public.messages message on message.conversation_id = conversation.id
          where ((conversation.participant_a = request.buyer_id and conversation.participant_b = request.owner_id)
              or (conversation.participant_b = request.buyer_id and conversation.participant_a = request.owner_id))
            and message.sender_id = request.owner_id and message.created_at >= request.first_message_at),
         request.credit_flagged_at
  from public.ma_access_requests request
  left join public.ma_listings listing on listing.id = request.listing_id
  where request.credit_status = 'review'
  order by request.credit_flagged_at;
end;
$$;
revoke all on function public.admin_list_credit_reviews() from public, anon;
grant execute on function public.admin_list_credit_reviews() to authenticated;

-- Accorder (crédit de 50 €) ou refuser avec un motif ; une décision ne se traite qu'une fois.
create or replace function public.decide_credit_review(p_request_id uuid, p_grant boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  request record;
  clean_reason text := left(btrim(coalesce(p_reason, '')), 200);
begin
  if not coalesce((select is_admin from public.profiles where id = auth.uid()), false) then
    raise exception 'ADMIN_REQUIS';
  end if;

  select id, buyer_id, snapshot into request from public.ma_access_requests
  where id = p_request_id and credit_status = 'review' for update;
  if request.id is null then
    raise exception 'VERIFICATION_INDISPONIBLE' using detail = 'Vérification déjà traitée ou introuvable';
  end if;

  if not coalesce(p_grant, false) and char_length(clean_reason) < 5 then
    raise exception 'MOTIF_REQUIS' using detail = 'Indiquez un motif de refus';
  end if;

  update public.ma_access_requests
  set credit_status = case when coalesce(p_grant, false) then 'granted' else 'denied' end,
      credit_decided_at = now(),
      credit_reason = case when coalesce(p_grant, false) then null else clean_reason end
  where id = request.id;

  if coalesce(p_grant, false) then
    insert into public.notifications (user_id, title, body, link_url)
    values (request.buyer_id, 'Crédit de 50 € accordé',
            'Le cédant du dossier « ' || left(coalesce(request.snapshot ->> 'listing_label', 'votre dossier'), 120) || ' » n''a pas répondu sous 7 jours : un crédit de 50 € vous est accordé pour le dossier d''une autre entreprise.',
            '/abonnement');
    perform public.enqueue_email(request.buyer_id, 'credit_granted', '{}'::jsonb, 'credit_granted:' || request.id);
  else
    insert into public.notifications (user_id, title, body, link_url)
    values (request.buyer_id, 'Crédit non accordé', left('Après vérification, aucun crédit n''est accordé pour le dossier « ' || coalesce(request.snapshot ->> 'listing_label', 'votre dossier') || ' ». Motif : ' || clean_reason, 300), '/ma/dossiers');
    perform public.enqueue_email(request.buyer_id, 'credit_denied', jsonb_build_object('reason', clean_reason), 'credit_denied:' || request.id);
  end if;
end;
$$;
revoke all on function public.decide_credit_review(uuid, boolean, text) from public, anon;
grant execute on function public.decide_credit_review(uuid, boolean, text) to authenticated;

-- 6. E-mails ---------------------------------------------------------------------------------------------------------
alter table public.email_outbox drop constraint if exists email_outbox_template_check;
alter table public.email_outbox add constraint email_outbox_template_check check (template in (
  'new_message', 'access_request', 'access_approved', 'access_refused', 'contact_unlocked', 'project_invite',
  'listing_published', 'listing_rejected', 'listing_withdrawn', 'listing_restored', 'listing_changes_requested',
  'inquiry_received', 'inquiry_reminder', 'inquiry_approved', 'inquiry_refused', 'inquiry_expired',
  'availability_reminder', 'listing_suspended', 'credit_granted', 'credit_denied'
));

-- 7. Échéances -------------------------------------------------------------------------------------------------------
create or replace function public.process_ma_deadlines()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item record;
  reminders integer := 0;
  expired integer := 0;
  obsolete integer := 0;
  availability_reminders integer := 0;
  suspended integer := 0;
  flagged integer := 0;
begin
  -- Demandes devenues caduques : annonce retirée, modifiée (nouvelle relecture) ou repassée en mode standard.
  update public.ma_listing_inquiries inquiry
  set status = 'obsolete'
  from public.ma_listings listing
  where listing.id = inquiry.listing_id and inquiry.status in ('pending', 'approved')
    and (listing.status::text <> 'active' or listing.reviewed_at is distinct from inquiry.listing_reviewed_at
         or listing.confidentiality_mode <> 'reinforced');
  get diagnostics obsolete = row_count;

  -- 72 h sans décision : expiration, sans paiement ; le repreneur peut renouveler sa demande.
  for item in
    update public.ma_listing_inquiries set status = 'expired'
    where status = 'pending' and deadline_at <= now()
    returning id, buyer_id, listing_id, listing_label
  loop
    expired := expired + 1;
    insert into public.notifications (user_id, title, body, link_url)
    values (item.buyer_id, 'Demande d''accès expirée',
            'Le cédant du dossier « ' || left(item.listing_label, 120) || ' » n''a pas répondu sous 72 heures. Aucun montant n''a été débité ; vous pouvez renouveler votre demande.',
            '/ma/annonce/' || item.listing_id);
    perform public.enqueue_email(item.buyer_id, 'inquiry_expired',
      jsonb_build_object('listing_label', item.listing_label, 'listing_id', item.listing_id), 'inquiry_expired:' || item.id);
  end loop;

  -- 24 h sans décision : relance du cédant (48 h restantes).
  for item in
    update public.ma_listing_inquiries set reminded_at = now()
    where status = 'pending' and reminded_at is null and created_at + interval '24 hours' <= now() and deadline_at > now()
    returning id, owner_id, listing_label
  loop
    reminders := reminders + 1;
    insert into public.notifications (user_id, title, body, link_url)
    values (item.owner_id, 'Une demande d''accès attend votre réponse',
            'Un repreneur attend votre réponse pour le dossier « ' || left(item.listing_label, 120) || ' ». Sans réponse sous 48 heures, sa demande expirera.',
            '/ma/mes-annonces');
    perform public.enqueue_email(item.owner_id, 'inquiry_reminder',
      jsonb_build_object('listing_label', item.listing_label), 'inquiry_reminder:' || item.id);
  end loop;

  -- 30 jours sans confirmation de disponibilité : annonce retirée des résultats.
  for item in
    update public.ma_listings
    set status = 'withdrawn', availability_suspended_at = now()
    where status::text = 'active' and reviewed_at is not null and availability_confirmed_at + interval '30 days' <= now()
    returning id, owner_id, coalesce(nullif(btrim(public_title), ''), sector || ', ' || region) as label
  loop
    suspended := suspended + 1;
    insert into public.notifications (user_id, title, body, link_url)
    values (item.owner_id, 'Annonce suspendue',
            'Sans confirmation de disponibilité depuis 30 jours, votre annonce « ' || left(item.label, 120) || ' » est retirée des résultats. Confirmez qu''elle est toujours à vendre pour la remettre en ligne.',
            '/ma/mes-annonces');
    perform public.enqueue_email(item.owner_id, 'listing_suspended',
      jsonb_build_object('listing_label', item.label), 'listing_suspended:' || item.id || ':' || to_char(now(), 'YYYYMMDD'));
  end loop;

  -- 27 jours : rappel, trois jours avant la suspension.
  for item in
    update public.ma_listings
    set availability_reminded_at = now()
    where status::text = 'active' and reviewed_at is not null and availability_reminded_at is null
      and availability_confirmed_at + interval '27 days' <= now()
    returning id, owner_id, availability_confirmed_at, coalesce(nullif(btrim(public_title), ''), sector || ', ' || region) as label
  loop
    availability_reminders := availability_reminders + 1;
    insert into public.notifications (user_id, title, body, link_url)
    values (item.owner_id, 'Votre entreprise est-elle toujours à vendre ?',
            'Confirmez la disponibilité de « ' || left(item.label, 120) || ' » d''ici 3 jours, sinon l''annonce sera retirée des résultats.',
            '/ma/mes-annonces');
    perform public.enqueue_email(item.owner_id, 'availability_reminder',
      jsonb_build_object('listing_label', item.label), 'availability_reminder:' || item.id || ':' || to_char(item.availability_confirmed_at, 'YYYYMMDDHH24MI'));
  end loop;

  -- Premier message du repreneur après un déblocage payé (point de départ des 7 jours).
  update public.ma_access_requests request
  set first_message_at = (
    select min(message.created_at)
    from public.conversations conversation
    join public.messages message on message.conversation_id = conversation.id
    where ((conversation.participant_a = request.buyer_id and conversation.participant_b = request.owner_id)
        or (conversation.participant_b = request.buyer_id and conversation.participant_a = request.owner_id))
      and message.sender_id = request.buyer_id and message.created_at >= request.contact_unlocked_at
  )
  where request.credit_eligible and request.first_message_at is null and request.contact_unlocked_at is not null
    and request.owner_id is not null and request.buyer_id is not null;

  -- 7 jours sans réponse du cédant : vérification par la modération.
  for item in
    update public.ma_access_requests request
    set credit_status = 'review', credit_flagged_at = now()
    where request.credit_eligible and request.credit_status is null and request.first_message_at is not null
      and request.first_message_at + interval '7 days' <= now()
      and not exists (
        select 1 from public.conversations conversation
        join public.messages message on message.conversation_id = conversation.id
        where ((conversation.participant_a = request.buyer_id and conversation.participant_b = request.owner_id)
            or (conversation.participant_b = request.buyer_id and conversation.participant_a = request.owner_id))
          and message.sender_id = request.owner_id
          and message.created_at >= request.first_message_at and message.created_at <= request.first_message_at + interval '7 days'
      )
    returning request.id
  loop
    flagged := flagged + 1;
  end loop;
  if flagged > 0 then
    insert into public.notifications (user_id, title, body, link_url)
    select profile.id, 'Crédits à examiner', flagged || ' dossier(s) sans réponse du cédant depuis 7 jours : accordez ou refusez le crédit de 50 €.', '/admin/credits'
    from public.profiles profile
    where profile.is_admin;
  end if;

  -- Demandes d'accès conservées 12 mois.
  delete from public.ma_listing_inquiries where created_at < now() - interval '12 months';

  return jsonb_build_object(
    'reminders', reminders, 'expired', expired, 'obsolete', obsolete,
    'availability_reminders', availability_reminders, 'suspended', suspended, 'credit_reviews', flagged
  );
end;
$$;
revoke all on function public.process_ma_deadlines() from public, anon, authenticated;

-- 8. Droits du back Python (clé service_role) ------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.can_unlock_listing(uuid, uuid) to service_role;
    grant execute on function public.process_ma_deadlines() to service_role;
  end if;
end;
$$;

-- 9. Planification ---------------------------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'gofounders-delais';
    perform cron.schedule('gofounders-delais', '*/15 * * * *', 'select public.process_ma_deadlines()');
  else
    raise notice 'pg_cron n''est pas activé : activez-le (Database > Extensions), puis rejouez ce fichier pour planifier les délais';
  end if;
end;
$$;
