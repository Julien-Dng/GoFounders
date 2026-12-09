-- Conservation des données (politique de confidentialité du 9 décembre 2026).
--
-- 1. Un cédant qui supprime son compte ne fait plus disparaître le dossier payé par les repreneurs : ses annonces
--    débloquées sont gardées, retirées et détachées de son compte (owner_id à null) ; ses autres annonces, son profil
--    et ses conversations sont effacés comme avant. Le repreneur garde le dossier, la messagerie est fermée.
-- 2. purge_expired_data() applique les durées annoncées : preuves d'engagement de confidentialité 10 ans après
--    l'acceptation une fois un compte supprimé, empreintes d'essai gratuit 3 ans, messages de contact 3 ans,
--    e-mails envoyés 90 jours. Planifiée chaque nuit avec pg_cron s'il est activé (Database > Extensions).
--
-- À exécuter après 2026-12-06-inscription-reprise-et-cession.sql. Rejouable.

-- 1. Annonces gardées sans propriétaire ------------------------------------------------------------------------------
alter table public.ma_listings alter column owner_id drop not null;

do $$
declare
  fk record;
begin
  for fk in
    select con.conname
    from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.ma_listings'::regclass
      and con.contype = 'f'
      and con.confrelid = 'public.profiles'::regclass
      and att.attname = 'owner_id'
      and con.confdeltype <> 'n'
  loop
    execute format('alter table public.ma_listings drop constraint %I', fk.conname);
  end loop;

  if not exists (
    select 1
    from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.ma_listings'::regclass
      and con.contype = 'f'
      and con.confrelid = 'public.profiles'::regclass
      and att.attname = 'owner_id'
  ) then
    alter table public.ma_listings
      add constraint ma_listings_owner_id_fkey foreign key (owner_id) references public.profiles(id) on delete set null;
  end if;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Connexion requise';
  end if;

  -- Annonces dont des repreneurs ont payé le dossier : gardées pour eux, retirées et détachées du compte.
  update public.ma_listings
  set status = case when status = 'sold' then status else 'withdrawn' end,
      owner_id = null
  where owner_id = me and public.listing_has_unlocks(id);

  delete from public.messages
  where sender_id = me
     or conversation_id in (
       select id from public.conversations where participant_a = me or participant_b = me
     );
  delete from public.conversations where participant_a = me or participant_b = me;
  delete from public.notifications where user_id = me;
  delete from public.usage_counters where user_id = me;
  delete from public.ma_listings where owner_id = me;
  delete from public.projects where owner_id = me;
  delete from public.profiles where id = me;
  delete from auth.users where id = me;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 2. Purge des données arrivées au terme de leur conservation ------------------------------------------------------
create or replace function public.purge_expired_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  listing_proofs integer;
  project_proofs integer;
  trials integer;
  contacts integer;
  emails integer;
begin
  -- Preuves d'engagement de confidentialité : gardées tant que les deux comptes existent (elles servent aussi d'accès),
  -- puis 10 ans après l'acceptation.
  delete from public.ma_access_requests
  where nda_accepted_at < now() - interval '10 years'
    and (buyer_id is null or owner_id is null or listing_id is null);
  get diagnostics listing_proofs = row_count;

  delete from public.project_access_requests
  where coalesce(nda_accepted_at, created_at) < now() - interval '10 years'
    and (requester_id is null or owner_id is null or project_id is null);
  get diagnostics project_proofs = row_count;

  delete from public.pro_trial_claims where created_at < now() - interval '3 years';
  get diagnostics trials = row_count;

  delete from public.contact_messages where created_at < now() - interval '3 years';
  get diagnostics contacts = row_count;

  delete from public.email_outbox where sent_at is not null and sent_at < now() - interval '90 days';
  get diagnostics emails = row_count;

  return jsonb_build_object(
    'listing_proofs', listing_proofs, 'project_proofs', project_proofs,
    'trials', trials, 'contacts', contacts, 'emails', emails
  );
end;
$$;
revoke all on function public.purge_expired_data() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'gofounders-purge';
    perform cron.schedule('gofounders-purge', '17 3 * * *', 'select public.purge_expired_data()');
  else
    raise notice 'pg_cron n''est pas activé : activez-le (Database > Extensions), puis rejouez ce fichier pour planifier la purge';
  end if;
end;
$$;
