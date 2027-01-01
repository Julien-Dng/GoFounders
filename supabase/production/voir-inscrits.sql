-- Qui s'est inscrit, et pourquoi un membre n'apparaît pas encore sur le site. Ne modifie RIEN.
-- À lancer dans le SQL Editor de Supabase ; les 30 derniers inscrits, le plus récent en premier.

select
  to_char(users.created_at at time zone 'Europe/Paris', 'DD/MM HH24:MI') as inscrit_le,
  coalesce(profiles.display_name, '(aucun profil)') as nom,
  case when users.email_confirmed_at is null then 'NON : code à saisir' else 'oui' end as email_confirme,
  case when profiles.role::text = 'pro' then 'compte pro' else coalesce(nullif(array_to_string(profiles.usages, ', '), ''), '-') end as objectifs,
  case
    when profiles.id is null or profiles.role::text = 'pro' then '-'
    when not ('associe' = any (coalesce(profiles.usages::text[], '{}'))) and profiles.associate_offered_at is null then '-'
    when public.is_associate(profiles.id) and profiles.is_visible and users.email_confirmed_at is not null then 'VISIBLE'
    else 'pas visible, il manque : ' || concat_ws(', ',
      case when users.email_confirmed_at is null then 'email confirmé' end,
      case when length(btrim(coalesce(profiles.photo_url, ''))) = 0 then 'photo' end,
      case when length(btrim(coalesce(profiles.title, ''))) = 0 then 'métier' end,
      case when cardinality(coalesce(profiles.skills, '{}')) = 0
             and coalesce(profiles.associate_details ->> 'role', '') <> 'investisseur' then 'compétence' end,
      case when length(btrim(coalesce(profiles.bio, ''))) < 50 then 'présentation de 50 caractères' end,
      case when profiles.associate_offered_at is null then 'case « Rendre mon profil visible »' end,
      case when not profiles.is_visible then 'profil masqué dans Paramètres' end)
  end as associe,
  coalesce((
    select string_agg(projects.name || ' : ' || case when projects.is_active then 'PUBLIÉ' else 'brouillon, à compléter puis publier' end, ' / ')
    from public.projects projects where projects.owner_id = users.id
  ), case when 'projet' = any (coalesce(profiles.usages::text[], '{}')) then 'aucun projet' else '-' end) as projet
from auth.users users
left join public.profiles profiles on profiles.id = users.id
where users.email not like '%@gofounders.test'
order by users.created_at desc
limit 30;
