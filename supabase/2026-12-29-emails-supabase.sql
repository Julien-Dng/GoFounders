-- GoFounders : envoi des e-mails par Supabase (fonction « envoyer-emails », supabase/functions/envoyer-emails/).
-- À exécuter après 2026-12-22b-ia-protections.sql. Rejouable.
--
-- La file email_outbox (2026-10-28-lancement.sql) ne change pas : les fonctions SQL y mettent les e-mails, sans
-- jamais d'information confidentielle. Ce n'est plus le back Python qui la vide, mais une fonction Supabase appelée
-- toutes les minutes par pg_cron (extension pg_net). Elle prend un lot d'e-mails (claim_pending_emails), les envoie
-- avec Resend et rend compte de chaque envoi (finish_email). Un envoi en échec est retenté de plus en plus tard
-- (2, 4, 8 puis 16 minutes), 5 essais au plus.
--
-- Après ce fichier (détail dans supabase/functions/README.md) :
--   1. déployer la fonction envoyer-emails, sans vérification du jeton (elle vérifie son propre secret) ;
--   2. renseigner ses secrets : RESEND_API_KEY, RESEND_FROM, SITE_URL, CRON_SECRET ;
--   3. ranger dans le coffre (Vault) l'adresse des fonctions et le même CRON_SECRET ;
--   4. activer pg_cron et pg_net (Database > Extensions), puis rejouer ce fichier pour planifier l'envoi.

-- 1. Verrou d'envoi : deux lancements qui se chevauchent n'envoient jamais deux fois le même e-mail -----------------
alter table public.email_outbox add column if not exists locked_until timestamptz;

-- 2. Lot d'e-mails à envoyer, avec l'adresse du destinataire -----------------------------------------------------------
create or replace function public.claim_pending_emails(p_limit integer default 20)
returns table (id uuid, template text, payload jsonb, attempts integer, email text, display_name text)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with picked as (
    select o.id
    from public.email_outbox o
    where o.sent_at is null
      and o.attempts < 5
      and (o.locked_until is null or o.locked_until < now())
    order by o.created_at
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    for update skip locked
  ), locked as (
    update public.email_outbox o
    set locked_until = now() + interval '5 minutes'
    from picked
    where o.id = picked.id
    returning o.id, o.user_id, o.template, o.payload, o.attempts, o.created_at
  )
  select l.id, l.template, l.payload, l.attempts, p.email, p.display_name
  from locked l
  left join public.profiles p on p.id = l.user_id
  order by l.created_at;
end;
$$;

-- 3. Compte rendu d'un envoi. p_final : erreur définitive (adresse ou modèle introuvable), sans nouvel essai ----------
create or replace function public.finish_email(p_id uuid, p_sent boolean, p_error text default null, p_final boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_sent then
    update public.email_outbox
    set sent_at = now(), last_error = null, locked_until = null
    where id = p_id;
  else
    update public.email_outbox
    set attempts = case when p_final then 5 else least(attempts + 1, 5) end,
        last_error = left(coalesce(p_error, 'Erreur inconnue'), 300),
        locked_until = now() + make_interval(mins => power(2, least(attempts + 1, 4))::integer)
    where id = p_id;
  end if;
end;
$$;

revoke all on function public.claim_pending_emails(integer) from public, anon, authenticated;
revoke all on function public.finish_email(uuid, boolean, text, boolean) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_pending_emails(integer) to service_role;
    grant execute on function public.finish_email(uuid, boolean, text, boolean) to service_role;
  end if;
end;
$$;

-- 4. Appel de la fonction envoyer-emails. Adresse et secret lus dans le coffre (Vault) à chaque appel :
--    gofounders_functions_url (https://<projet>.supabase.co/functions/v1) et gofounders_cron_secret.
--    Sans pg_net ou sans ces secrets, ne fait rien et le dit.
create or replace function public.trigger_email_sending()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') or to_regclass('vault.decrypted_secrets') is null then
    raise notice 'pg_net ou le coffre (Vault) est indisponible : e-mails non envoyés';
    return;
  end if;

  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'gofounders_functions_url'$q$ into v_url;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'gofounders_cron_secret'$q$ into v_secret;

  if v_url is null or v_secret is null then
    raise notice 'Secrets gofounders_functions_url / gofounders_cron_secret absents du coffre : e-mails non envoyés';
    return;
  end if;

  -- Seulement s'il y a quelque chose à envoyer : pas d'appel inutile toutes les minutes.
  if not exists (
    select 1 from public.email_outbox
    where sent_at is null and attempts < 5 and (locked_until is null or locked_until < now())
  ) then
    return;
  end if;

  execute $q$select net.http_post(url := $1, headers := $2, body := '{}'::jsonb, timeout_milliseconds := 30000)$q$
  using rtrim(v_url, '/') || '/envoyer-emails',
        jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret);
end;
$$;

revoke all on function public.trigger_email_sending() from public, anon, authenticated;

-- 5. Planification : toutes les minutes ---------------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'gofounders-emails';
    perform cron.schedule('gofounders-emails', '* * * * *', 'select public.trigger_email_sending()');
  else
    raise notice 'pg_cron n''est pas activé : activez-le (Database > Extensions), puis rejouez ce fichier pour planifier l''envoi des e-mails';
  end if;
end;
$$;
