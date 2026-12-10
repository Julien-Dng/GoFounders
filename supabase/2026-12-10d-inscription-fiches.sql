-- Choix rapides de l'inscription. À exécuter après 2026-12-10c-fiche-associe.sql.
-- L'associé peut indiquer son rôle souhaité et sa mobilité, le pro ses domaines d'intervention et s'il intervient à
-- distance. Le site les envoie dans les métadonnées (associate_details, pro_details) ; handle_new_auth_user les copie
-- dans le profil créé, seulement pour le type de compte concerné et seulement s'ils sont valides : une valeur hors
-- liste est ignorée, elle ne bloque jamais l'inscription.

begin;

do $migration$
declare
  definition text := pg_get_functiondef('public.handle_new_auth_user()'::regprocedure);
  patched text;
begin
  if position('associate_details' in definition) > 0 then
    return;
  end if;

  patched := replace(definition,
    'availability_label, ma_sector, ma_budget, ma_region, pro_category
  )',
    'availability_label, ma_sector, ma_budget, ma_region, pro_category, associate_details, pro_details
  )');
  patched := replace(patched,
    '    pro_category_value
  )',
    '    pro_category_value,
    case
      when ''associe'' = any(usages_value)
        and jsonb_typeof(new.raw_user_meta_data -> ''associate_details'') = ''object''
        and public.associate_details_valid(new.raw_user_meta_data -> ''associate_details'')
      then new.raw_user_meta_data -> ''associate_details''
      else ''{}''::jsonb
    end,
    case
      when selected_role::text = ''pro''
        and jsonb_typeof(new.raw_user_meta_data -> ''pro_details'') = ''object''
        and public.pro_details_valid(new.raw_user_meta_data -> ''pro_details'')
      then new.raw_user_meta_data -> ''pro_details''
      else ''{}''::jsonb
    end
  )');

  if patched = definition or position('associate_details_valid' in patched) = 0 then
    raise exception 'handle_new_auth_user : texte inattendu, migration à adapter';
  end if;

  execute patched;
end;
$migration$;

commit;
