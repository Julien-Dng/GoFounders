-- Nouveau nom de la plateforme : Foundeel (au lieu de GoFounders). Relançable.
-- Les messages renvoyés par les fonctions SQL déjà en place (ex. « contactez l'équipe GoFounders ») sont réécrits
-- sur place : chaque fonction du schéma public qui contient l'ancien nom est recréée à l'identique, nom remplacé.
-- Droits, security definer et search_path sont conservés (create or replace). Les identifiants techniques
-- (tâches pg_cron gofounders-*, secrets du coffre gofounders_*) ne changent pas.

do $$
declare
  fn record;
begin
  for fn in
    select p.oid, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.prosrc like '%GoFounders%'
  loop
    execute replace(pg_get_functiondef(fn.oid), 'GoFounders', 'Foundeel');
    raise notice 'Fonction mise à jour : %', fn.proname;
  end loop;
end
$$;

-- E-mails encore en attente : objet et texte déjà préparés avec l'ancien nom.
update public.email_outbox
set payload = replace(payload::text, 'GoFounders', 'Foundeel')::jsonb
where sent_at is null
  and payload::text like '%GoFounders%';
