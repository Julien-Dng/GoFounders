-- Foundeel : met en route l'envoi des notifications par e-mail. À exécuter dans Supabase > SQL Editor, après toutes les
-- migrations. Rejouable : le secret déjà créé est gardé.
--
-- 1. active pg_cron et pg_net ; 2. crée dans le coffre (Vault) l'adresse des fonctions et un secret tiré au hasard ;
-- 3. planifie l'envoi (toutes les minutes) et les délais des dossiers et annonces (toutes les 15 minutes) ;
-- 4. affiche le secret, à recopier dans Edge Functions > Secrets sous le nom CRON_SECRET. Ne le partagez pas.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

do $$
begin
  if to_regprocedure('public.trigger_email_sending()') is null or to_regprocedure('public.process_ma_deadlines()') is null then
    raise exception 'Exécutez d''abord les migrations 2026-12-20 et 2026-12-29 (voir verifier-migrations.sql)';
  end if;

  if not exists (select 1 from vault.decrypted_secrets where name = 'gofounders_functions_url') then
    perform vault.create_secret('https://ukbxhlmvtevcellspeeb.supabase.co/functions/v1', 'gofounders_functions_url');
  end if;

  if not exists (select 1 from vault.decrypted_secrets where name = 'gofounders_cron_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'gofounders_cron_secret');
  end if;

  perform cron.unschedule(jobid) from cron.job where jobname in ('gofounders-emails', 'gofounders-delais');
  perform cron.schedule('gofounders-emails', '* * * * *', 'select public.trigger_email_sending()');
  perform cron.schedule('gofounders-delais', '*/15 * * * *', 'select public.process_ma_deadlines()');
end;
$$;

select 'CRON_SECRET' as nom, decrypted_secret as valeur_a_copier
from vault.decrypted_secrets
where name = 'gofounders_cron_secret';
