-- Photos de démonstration pour les associés des comptes de test (@gofounders.test). NE PAS exécuter en production.
-- Depuis 2026-12-10-photo-associes.sql, un associé sans photo n'apparaît plus dans la recherche : ce script remet les
-- associés de test en leur donnant une image quelconque (avatars générés par pravatar.cc), juste pour voir le rendu,
-- et en rend quelques-uns « Prêt à investir ».
-- À lancer dans le SQL Editor de Supabase après comptes-test.sql et demo-complete.sql. Relançable.

update public.profiles profile
set photo_url = 'https://i.pravatar.cc/400?u=' || account.email
from auth.users account
where account.id = profile.id
  and account.email like '%@gofounders.test'
  and profile.associate_offered_at is not null
  and length(btrim(coalesce(profile.photo_url, ''))) = 0;

-- Associés « Prêt à investir » (filtre de la recherche, mention sur la fiche, bonus de compatibilité).
update public.profiles profile
set investment_readiness = case account.email
  when 'associe.finance@gofounders.test' then 'yes'
  when 'associe.commercial@gofounders.test' then 'yes'
  when 'associe.cto@gofounders.test' then 'discuss'
  when 'talent.pro@gofounders.test' then 'yes'
end
from auth.users account
where account.id = profile.id
  and account.email in ('associe.finance@gofounders.test', 'associe.commercial@gofounders.test', 'associe.cto@gofounders.test', 'talent.pro@gofounders.test');

-- Contrôle : associés de test et leur photo.
select account.email, profile.display_name, profile.photo_url, profile.investment_readiness, public.is_associate(profile.id) as visible
from public.profiles profile
join auth.users account on account.id = profile.id
where account.email like '%@gofounders.test' and profile.associate_offered_at is not null
order by account.email;
