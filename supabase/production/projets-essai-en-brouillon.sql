-- Avant l'ouverture au public : retire du site les anciens projets d'essai (« TEST », « zrtgrg »…) créés avec de vrais
-- comptes avant 2027 et publiés sans accroche. Ils redeviennent des brouillons : RIEN n'est supprimé, leur auteur les
-- retrouve dans « Mon projet » et peut les compléter puis les republier. Relançable sans risque.

update public.projects
set is_active = false
where is_active
  and created_at < '2027-01-01'
  and nullif(btrim(coalesce(project_details ->> 'tagline', '')), '') is null;

-- Résultat : ce qui reste visible sur le site, puis les brouillons. Les profils d'associés ne sont pas modifiés.
select
  case when projects.is_active then 'visible' else 'brouillon' end as etat,
  'projet' as type,
  projects.name as nom,
  users.email::text as compte
from public.projects projects
left join auth.users users on users.id = projects.owner_id
union all
select 'visible', 'associé', coalesce(profiles.title, '') || ' · ' || coalesce(profiles.display_name, ''), users.email::text
from public.profiles profiles
left join auth.users users on users.id = profiles.id
where public.is_associate(profiles.id) and profiles.is_visible
order by 1 desc, 2, 3;
