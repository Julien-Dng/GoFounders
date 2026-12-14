-- Fiche d'un pro : modes d'intervention cumulables, « sur place » et « à distance » (au moins un, demandé à
-- l'inscription). Jusqu'ici, seul « remote » existait : faux = sur place, vrai = à distance et sur place.
-- À exécuter après 2026-12-10d-inscription-fiches.sql. Le déclencheur d'inscription valide avec pro_details_valid :
-- il accepte la nouvelle clé sans autre changement.

create or replace function public.pro_details_valid(details jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(details) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(details) as detail_key
      where detail_key not in ('tagline', 'services', 'client_types', 'coverage', 'on_site', 'remote')
    )
    and (not details ? 'tagline' or (jsonb_typeof(details->'tagline') = 'string' and length(details->>'tagline') <= 90))
    and (not details ? 'services' or (jsonb_typeof(details->'services') = 'array' and not exists (
      select 1 from jsonb_array_elements_text(details->'services') as service
      where service not in ('preparer_cession', 'valoriser', 'rechercher_repreneur', 'negociation', 'audit', 'juridique', 'fiscalite', 'financement')
    )))
    and (not details ? 'client_types' or (jsonb_typeof(details->'client_types') = 'array' and not exists (
      select 1 from jsonb_array_elements_text(details->'client_types') as client_type
      where client_type not in ('tpe', 'pme', 'cession', 'reprise', 'fonds_commerce', 'en_ligne')
    )))
    and (not details ? 'coverage' or details->'coverage' = 'null'::jsonb or details->>'coverage' in ('regional', 'national'))
    and (not details ? 'on_site' or jsonb_typeof(details->'on_site') = 'boolean')
    and (not details ? 'remote' or jsonb_typeof(details->'remote') = 'boolean');
$$;

-- Fiches existantes : un mode choisi (« remote » renseigné) comprenait toujours le « sur place ».
update public.profiles
set pro_details = pro_details || '{"on_site": true}'::jsonb
where pro_details ? 'remote' and not pro_details ? 'on_site';
