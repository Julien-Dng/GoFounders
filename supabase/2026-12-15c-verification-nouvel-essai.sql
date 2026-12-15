-- Dossier vérifié : après un refus, une nouvelle demande gratuite (une fois par paiement). Relançable.
-- Le cédant corrige ses justificatifs et redemande sans repayer ; si ce nouvel essai est refusé aussi,
-- une nouvelle demande est de nouveau payante. Règle écrite dans les CGU et la FAQ.

alter table public.ma_verification_requests add column if not exists free_retry boolean not null default false;

create or replace function public.resubmit_listing_verification(p_listing_id uuid, p_evidence text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  listing public.ma_listings%rowtype;
  latest public.ma_verification_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  select * into listing from public.ma_listings where id = p_listing_id;
  if listing.id is null or listing.owner_id is distinct from auth.uid() then
    raise exception 'ANNONCE_INTROUVABLE' using detail = 'Annonce introuvable ou qui ne vous appartient pas';
  end if;
  if listing.verified then
    raise exception 'DEJA_VERIFIEE' using detail = 'Cette annonce est déjà vérifiée';
  end if;
  if coalesce(length(btrim(p_evidence)), 0) < 20 then
    raise exception 'JUSTIFICATIFS_REQUIS' using detail = 'Décrivez vos justificatifs (au moins 20 caractères)';
  end if;

  -- Seulement juste après un refus d'une demande payée.
  select * into latest
  from public.ma_verification_requests
  where listing_id = p_listing_id
  order by created_at desc, free_retry desc -- même instant : l'essai gratuit suit la demande payée
  limit 1;

  if latest.id is null or latest.status <> 'rejected' or latest.free_retry then
    raise exception 'NOUVEL_ESSAI_INDISPONIBLE' using detail = 'Pas de nouvelle demande gratuite pour cette annonce';
  end if;

  insert into public.ma_verification_requests (listing_id, owner_id, evidence, free_retry)
  values (p_listing_id, auth.uid(), left(btrim(p_evidence), 3000), true);

  insert into public.notifications (user_id, title, body, link_url)
  select profile.id, 'Dossier à vérifier', 'Nouvelle demande de vérification (après correction) pour une annonce ' || listing.sector || '.', '/admin/verifications'
  from public.profiles profile
  where profile.is_admin;
end;
$$;

revoke all on function public.resubmit_listing_verification(uuid, text) from public, anon;
grant execute on function public.resubmit_listing_verification(uuid, text) to authenticated;
