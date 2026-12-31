-- Foundeel : « Recevoir les notifications par e-mail » (Paramètres > Notifications) vaut pour toutes les notifications.
-- À exécuter après 2026-12-31b-associe-investisseur.sql. Rejouable.
--
-- Jusqu'ici, le réglage du membre (profiles.email_notifications, activé par défaut) ne coupait que les e-mails de nouveau
-- message ; les e-mails sur les annonces et les demandes d'accès partaient quand même. Désactivé, il coupe désormais
-- tous les e-mails de la file email_outbox. Les e-mails de compte (code d'inscription, mot de passe, changement
-- d'email) viennent de Supabase Auth et ne passent pas par cette file : ils sont toujours envoyés.

-- 1. Mise en file : rien si le membre a désactivé les notifications par e-mail ------------------------------------------
create or replace function public.enqueue_email(p_user uuid, p_template text, p_payload jsonb default '{}'::jsonb, p_dedupe text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user is null
     or not coalesce((select email_notifications from public.profiles where id = p_user), true) then
    return;
  end if;

  insert into public.email_outbox (user_id, template, payload, dedupe_key)
  values (p_user, p_template, coalesce(p_payload, '{}'::jsonb), p_dedupe)
  on conflict (dedupe_key) do nothing;
end;
$$;

revoke all on function public.enqueue_email(uuid, text, jsonb, text) from public, anon, authenticated;

-- 2. E-mails jamais essayés et périmés (plus d'un jour), ou destinés aux comptes de démonstration (@….test, adresses qui
--    n'existent pas) : abandonnés, pour ne pas envoyer de vieilles nouvelles à la mise en route de l'envoi.
update public.email_outbox o
set attempts = 5, last_error = 'Abandonné : trop ancien ou compte de démonstration'
from public.profiles p
where p.id = o.user_id
  and o.sent_at is null
  and o.attempts = 0
  and (o.created_at < now() - interval '1 day' or p.email ilike '%.test');
