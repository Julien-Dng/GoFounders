-- Listes fermées : secteur, localisation, région et budget (décembre 2026).
-- FICHIER GÉNÉRÉ par supabase/outils/generer-listes-fermees.mjs à partir de src/app/core/config/sectors.ts et
-- places.ts (source unique) : ne pas le modifier à la main, modifier les listes du site puis relancer le script.
--
-- 1. Listes : gf_sectors(), gf_budget_ranges(), gf_regions(), gf_region_choices(), gf_locations(), gf_departments().
-- 2. Normalisation des anciennes saisies libres (« Lyon » → « Rhône (69) », « SaaS » → « SaaS et logiciel »,
--    « 150 k€ - 400 k€ » → « 100 à 300 k€ ») : appliquée une fois aux données existantes ; ce qui ne se reconnaît pas
--    reste tel quel (affiché, à corriger quand la personne modifie la fiche).
-- 3. Contrôle à l'enregistrement (profiles, projects, ma_listings), seulement quand la valeur change : une valeur hors
--    liste est d'abord normalisée ; sinon refusée (VALEUR_HORS_LISTE), ou effacée à la création d'un profil ou d'un
--    projet (inscription) pour ne jamais bloquer un compte.

create or replace function public.gf_sectors()
returns text[] language sql immutable as $$
  select array[
    'SaaS et logiciel',
    'E-commerce',
    'Services aux entreprises',
    'Commerce et distribution',
    'Restauration et hôtellerie',
    'Métiers de bouche',
    'Artisanat et bâtiment',
    'Industrie',
    'Santé et bien-être',
    'Éducation et formation',
    'Finance et assurance',
    'Immobilier',
    'Environnement et impact',
    'Transport et logistique',
    'Tourisme et loisirs',
    'Médias, marketing et communication',
    'Agriculture et agroalimentaire',
    'Beauté et services à la personne',
    'Autre'
  ]::text[];
$$;

create or replace function public.gf_budget_ranges()
returns text[] language sql immutable as $$
  select array[
    'Moins de 100 k€',
    '100 à 300 k€',
    '300 k€ à 1 M€',
    '1 à 3 M€',
    '3 à 10 M€',
    'Plus de 10 M€'
  ]::text[];
$$;

create or replace function public.gf_regions()
returns text[] language sql immutable as $$
  select array[
    'Auvergne-Rhône-Alpes',
    'Bourgogne-Franche-Comté',
    'Bretagne',
    'Centre-Val de Loire',
    'Corse',
    'Grand Est',
    'Hauts-de-France',
    'Île-de-France',
    'Normandie',
    'Nouvelle-Aquitaine',
    'Occitanie',
    'Pays de la Loire',
    'Provence-Alpes-Côte d’Azur',
    'Guadeloupe',
    'Martinique',
    'Guyane',
    'La Réunion',
    'Mayotte'
  ]::text[];
$$;

create or replace function public.gf_departments()
returns table (code text, name text, region text, label text)
language sql immutable as $$
  select code, name, region, name || ' (' || code || ')'
  from (values
    ('01', 'Ain', 'Auvergne-Rhône-Alpes'),
    ('02', 'Aisne', 'Hauts-de-France'),
    ('03', 'Allier', 'Auvergne-Rhône-Alpes'),
    ('04', 'Alpes-de-Haute-Provence', 'Provence-Alpes-Côte d’Azur'),
    ('05', 'Hautes-Alpes', 'Provence-Alpes-Côte d’Azur'),
    ('06', 'Alpes-Maritimes', 'Provence-Alpes-Côte d’Azur'),
    ('07', 'Ardèche', 'Auvergne-Rhône-Alpes'),
    ('08', 'Ardennes', 'Grand Est'),
    ('09', 'Ariège', 'Occitanie'),
    ('10', 'Aube', 'Grand Est'),
    ('11', 'Aude', 'Occitanie'),
    ('12', 'Aveyron', 'Occitanie'),
    ('13', 'Bouches-du-Rhône', 'Provence-Alpes-Côte d’Azur'),
    ('14', 'Calvados', 'Normandie'),
    ('15', 'Cantal', 'Auvergne-Rhône-Alpes'),
    ('16', 'Charente', 'Nouvelle-Aquitaine'),
    ('17', 'Charente-Maritime', 'Nouvelle-Aquitaine'),
    ('18', 'Cher', 'Centre-Val de Loire'),
    ('19', 'Corrèze', 'Nouvelle-Aquitaine'),
    ('2A', 'Corse-du-Sud', 'Corse'),
    ('2B', 'Haute-Corse', 'Corse'),
    ('21', 'Côte-d’Or', 'Bourgogne-Franche-Comté'),
    ('22', 'Côtes-d’Armor', 'Bretagne'),
    ('23', 'Creuse', 'Nouvelle-Aquitaine'),
    ('24', 'Dordogne', 'Nouvelle-Aquitaine'),
    ('25', 'Doubs', 'Bourgogne-Franche-Comté'),
    ('26', 'Drôme', 'Auvergne-Rhône-Alpes'),
    ('27', 'Eure', 'Normandie'),
    ('28', 'Eure-et-Loir', 'Centre-Val de Loire'),
    ('29', 'Finistère', 'Bretagne'),
    ('30', 'Gard', 'Occitanie'),
    ('31', 'Haute-Garonne', 'Occitanie'),
    ('32', 'Gers', 'Occitanie'),
    ('33', 'Gironde', 'Nouvelle-Aquitaine'),
    ('34', 'Hérault', 'Occitanie'),
    ('35', 'Ille-et-Vilaine', 'Bretagne'),
    ('36', 'Indre', 'Centre-Val de Loire'),
    ('37', 'Indre-et-Loire', 'Centre-Val de Loire'),
    ('38', 'Isère', 'Auvergne-Rhône-Alpes'),
    ('39', 'Jura', 'Bourgogne-Franche-Comté'),
    ('40', 'Landes', 'Nouvelle-Aquitaine'),
    ('41', 'Loir-et-Cher', 'Centre-Val de Loire'),
    ('42', 'Loire', 'Auvergne-Rhône-Alpes'),
    ('43', 'Haute-Loire', 'Auvergne-Rhône-Alpes'),
    ('44', 'Loire-Atlantique', 'Pays de la Loire'),
    ('45', 'Loiret', 'Centre-Val de Loire'),
    ('46', 'Lot', 'Occitanie'),
    ('47', 'Lot-et-Garonne', 'Nouvelle-Aquitaine'),
    ('48', 'Lozère', 'Occitanie'),
    ('49', 'Maine-et-Loire', 'Pays de la Loire'),
    ('50', 'Manche', 'Normandie'),
    ('51', 'Marne', 'Grand Est'),
    ('52', 'Haute-Marne', 'Grand Est'),
    ('53', 'Mayenne', 'Pays de la Loire'),
    ('54', 'Meurthe-et-Moselle', 'Grand Est'),
    ('55', 'Meuse', 'Grand Est'),
    ('56', 'Morbihan', 'Bretagne'),
    ('57', 'Moselle', 'Grand Est'),
    ('58', 'Nièvre', 'Bourgogne-Franche-Comté'),
    ('59', 'Nord', 'Hauts-de-France'),
    ('60', 'Oise', 'Hauts-de-France'),
    ('61', 'Orne', 'Normandie'),
    ('62', 'Pas-de-Calais', 'Hauts-de-France'),
    ('63', 'Puy-de-Dôme', 'Auvergne-Rhône-Alpes'),
    ('64', 'Pyrénées-Atlantiques', 'Nouvelle-Aquitaine'),
    ('65', 'Hautes-Pyrénées', 'Occitanie'),
    ('66', 'Pyrénées-Orientales', 'Occitanie'),
    ('67', 'Bas-Rhin', 'Grand Est'),
    ('68', 'Haut-Rhin', 'Grand Est'),
    ('69', 'Rhône', 'Auvergne-Rhône-Alpes'),
    ('70', 'Haute-Saône', 'Bourgogne-Franche-Comté'),
    ('71', 'Saône-et-Loire', 'Bourgogne-Franche-Comté'),
    ('72', 'Sarthe', 'Pays de la Loire'),
    ('73', 'Savoie', 'Auvergne-Rhône-Alpes'),
    ('74', 'Haute-Savoie', 'Auvergne-Rhône-Alpes'),
    ('75', 'Paris', 'Île-de-France'),
    ('76', 'Seine-Maritime', 'Normandie'),
    ('77', 'Seine-et-Marne', 'Île-de-France'),
    ('78', 'Yvelines', 'Île-de-France'),
    ('79', 'Deux-Sèvres', 'Nouvelle-Aquitaine'),
    ('80', 'Somme', 'Hauts-de-France'),
    ('81', 'Tarn', 'Occitanie'),
    ('82', 'Tarn-et-Garonne', 'Occitanie'),
    ('83', 'Var', 'Provence-Alpes-Côte d’Azur'),
    ('84', 'Vaucluse', 'Provence-Alpes-Côte d’Azur'),
    ('85', 'Vendée', 'Pays de la Loire'),
    ('86', 'Vienne', 'Nouvelle-Aquitaine'),
    ('87', 'Haute-Vienne', 'Nouvelle-Aquitaine'),
    ('88', 'Vosges', 'Grand Est'),
    ('89', 'Yonne', 'Bourgogne-Franche-Comté'),
    ('90', 'Territoire de Belfort', 'Bourgogne-Franche-Comté'),
    ('91', 'Essonne', 'Île-de-France'),
    ('92', 'Hauts-de-Seine', 'Île-de-France'),
    ('93', 'Seine-Saint-Denis', 'Île-de-France'),
    ('94', 'Val-de-Marne', 'Île-de-France'),
    ('95', 'Val-d’Oise', 'Île-de-France'),
    ('971', 'Guadeloupe', 'Guadeloupe'),
    ('972', 'Martinique', 'Martinique'),
    ('973', 'Guyane', 'Guyane'),
    ('974', 'La Réunion', 'La Réunion'),
    ('976', 'Mayotte', 'Mayotte')
  ) as department(code, name, region);
$$;

create or replace function public.gf_region_choices()
returns text[] language sql immutable as $$
  select array['France entière'::text] || public.gf_regions();
$$;

create or replace function public.gf_locations()
returns text[] language sql immutable as $$
  select array[(public.gf_region_choices())[1], 'À distance'::text] || array(select label from public.gf_departments());
$$;

-- Clé de comparaison : minuscules, sans accents, apostrophes et tirets remplacés par des espaces.
create or replace function public.gf_key(value text)
returns text language sql immutable as $$
  select btrim(regexp_replace(
    translate(lower(coalesce(value, '')), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœ’''-', 'aaaaaaceeeeiiiinooooouuuuyyo   '),
    '\s+', ' ', 'g'));
$$;

create or replace function public.gf_normalize_sector(value text)
returns text language plpgsql immutable as $$
declare
  key text := public.gf_key(value);
  found text;
begin
  if key = '' then
    return null;
  end if;
  select sector into found from unnest(public.gf_sectors()) as sector where public.gf_key(sector) = key;
  if found is not null then
    return found;
  end if;
  return case
    when key ~ 'saas|logiciel|\mtech|numerique|digital|\mdata|\mia\M|\mweb|application|startup' then 'SaaS et logiciel'
    when key ~ 'e ?commerce|vente en ligne|boutique en ligne|marketplace|place de marche' then 'E-commerce'
    when key ~ 'restaura|\mcafe|hotel|\mbar\M|brasserie|traiteur|pizz|snack' then 'Restauration et hôtellerie'
    when key ~ 'boulang|patiss|boucher|charcut|alimentaire|epicerie|fromag|primeur|bouche' then 'Métiers de bouche'
    when key ~ 'sante|medic|bien etre|pharma|kine|soin' then 'Santé et bien-être'
    when key ~ 'education|formation|ecole|edtech|enseign' then 'Éducation et formation'
    when key ~ 'financ|assuranc|banque|fintech|comptab' then 'Finance et assurance'
    when key ~ 'immobili|logement' then 'Immobilier'
    when key ~ 'environnement|ecolo|energie|green|durable|impact|recycl' then 'Environnement et impact'
    when key ~ 'transport|logisti|livraison' then 'Transport et logistique'
    when key ~ 'touris|loisir|voyage|\msport' then 'Tourisme et loisirs'
    when key ~ 'marketing|communication|media|evenement|agence|contenu|\mblog|\msite' then 'Médias, marketing et communication'
    when key ~ '\magri|agroalim|\mvin\M|viticul' then 'Agriculture et agroalimentaire'
    when key ~ 'beaute|coiff|esthet|services a la personne|onglerie' then 'Beauté et services à la personne'
    when key ~ 'artisan|btp|batiment|plomb|electric|menuis|macon|couvreur|peintr|charpent|renovation' then 'Artisanat et bâtiment'
    when key ~ 'industr|usine|fabrication|mecanique|production' then 'Industrie'
    when key ~ 'commerce|boutique|magasin|distribution|retail|detail|fleur|librair|tabac|presse|opticien' then 'Commerce et distribution'
    when key ~ 'service|conseil|\mb2b\M|cabinet|nettoyage' then 'Services aux entreprises'
    else null
  end;
end;
$$;

-- Ville, département, code postal ou mention « à distance » / « France » → valeur de gf_locations().
create or replace function public.gf_normalize_location(value text)
returns text language plpgsql immutable as $$
declare
  key text := public.gf_key(value);
  head text;
  dep_code text;
  found text;
begin
  if key = '' then
    return null;
  end if;
  select location into found from unnest(public.gf_locations()) as location where public.gf_key(location) = key;
  if found is not null then
    return found;
  end if;
  if key ~ 'distance|remote|teletravail|en ligne' then
    return 'À distance';
  end if;
  if key in ('france', 'toute la france', 'partout', 'partout en france', 'national', 'france metropolitaine') then
    return (public.gf_region_choices())[1];
  end if;

  -- Premier morceau : « Lyon, France » → « lyon » ; « Lyon (69) » → « lyon ».
  head := btrim(split_part(split_part(key, ',', 1), '(', 1));
  head := regexp_replace(head, '\s+\d+(e|er|eme)?$', '');

  -- Code postal ou code de département.
  dep_code := substring(key from '\m(\d{5})\M');
  if dep_code is not null then
    dep_code := case
      when left(dep_code, 2) = '97' then left(dep_code, 3)
      when left(dep_code, 2) = '20' then case when dep_code < '20200' then '2A' else '2B' end
      else left(dep_code, 2)
    end;
  else
    dep_code := upper(substring(key from '\((\d{2,3}|2a|2b)\)'));
  end if;
  if dep_code is not null then
    select department.label into found from public.gf_departments() department where department.code = dep_code;
    if found is not null then
      return found;
    end if;
  end if;

  select department.label into found from public.gf_departments() department where public.gf_key(department.name) = head;
  if found is not null then
    return found;
  end if;

  dep_code := case head
    when 'paris' then '75' when 'lyon' then '69' when 'villeurbanne' then '69' when 'marseille' then '13'
    when 'aix en provence' then '13' when 'toulouse' then '31' when 'nice' then '06' when 'cannes' then '06'
    when 'antibes' then '06' when 'nantes' then '44' when 'saint nazaire' then '44' when 'strasbourg' then '67'
    when 'montpellier' then '34' when 'bordeaux' then '33' when 'lille' then '59' when 'roubaix' then '59'
    when 'tourcoing' then '59' when 'rennes' then '35' when 'reims' then '51' when 'grenoble' then '38'
    when 'dijon' then '21' when 'angers' then '49' when 'toulon' then '83' when 'saint etienne' then '42'
    when 'le havre' then '76' when 'rouen' then '76' when 'brest' then '29' when 'quimper' then '29'
    when 'tours' then '37' when 'clermont ferrand' then '63' when 'limoges' then '87' when 'amiens' then '80'
    when 'annecy' then '74' when 'chambery' then '73' when 'metz' then '57' when 'nancy' then '54'
    when 'caen' then '14' when 'orleans' then '45' when 'mulhouse' then '68' when 'colmar' then '68'
    when 'perpignan' then '66' when 'besancon' then '25' when 'avignon' then '84' when 'nimes' then '30'
    when 'poitiers' then '86' when 'pau' then '64' when 'bayonne' then '64' when 'biarritz' then '64'
    when 'la rochelle' then '17' when 'le mans' then '72' when 'lorient' then '56' when 'vannes' then '56'
    when 'saint malo' then '35' when 'ajaccio' then '2A' when 'bastia' then '2B' when 'versailles' then '78'
    when 'boulogne billancourt' then '92' when 'nanterre' then '92' when 'neuilly sur seine' then '92'
    when 'issy les moulineaux' then '92' when 'montreuil' then '93' when 'saint denis' then '93'
    when 'creteil' then '94' when 'vincennes' then '94' when 'argenteuil' then '95' when 'cergy' then '95'
    when 'evry' then '91' when 'melun' then '77' when 'troyes' then '10' when 'valence' then '26'
    when 'la roche sur yon' then '85' when 'niort' then '79' when 'angouleme' then '16' when 'perigueux' then '24'
    when 'agen' then '47' when 'montauban' then '82' when 'albi' then '81' when 'beziers' then '34'
    when 'calais' then '62' when 'arras' then '62' when 'dunkerque' then '59' when 'valenciennes' then '59'
    when 'beauvais' then '60' when 'laval' then '53' when 'cholet' then '49' when 'bourges' then '18'
    when 'chartres' then '28' when 'blois' then '41' when 'auxerre' then '89' when 'macon' then '71'
    when 'belfort' then '90' when 'epinal' then '88' when 'saint brieuc' then '22' when 'cherbourg' then '50'
    when 'fort de france' then '972' when 'pointe a pitre' then '971' when 'cayenne' then '973'
    else null
  end;
  if dep_code is not null then
    select department.label into found from public.gf_departments() department where department.code = dep_code;
    return found;
  end if;
  return null;
end;
$$;

create or replace function public.gf_normalize_region(value text)
returns text language plpgsql immutable as $$
declare
  key text := public.gf_key(value);
  found text;
  loc text;
begin
  if key = '' then
    return null;
  end if;
  select choice into found from unnest(public.gf_region_choices()) as choice where public.gf_key(choice) = key;
  if found is not null then
    return found;
  end if;
  if key in ('france', 'toute la france', 'partout', 'partout en france', 'national', 'france metropolitaine', 'a distance', 'en ligne') then
    return (public.gf_region_choices())[1];
  end if;
  if key in ('paca', 'sud') then
    return 'Provence-Alpes-Côte d’Azur';
  end if;
  if key = 'idf' then
    return 'Île-de-France';
  end if;
  loc := public.gf_normalize_location(value);
  select department.region into found from public.gf_departments() department where department.label = loc;
  return found;
end;
$$;

-- « 150 k€ - 400 k€ », « CA 600 k€ », « 1,5 M€ » → tranche, d'après le premier montant.
create or replace function public.gf_normalize_budget(value text)
returns text language plpgsql immutable as $$
declare
  key text := replace(public.gf_key(value), ',', '.');
  parts text[];
  amount numeric;
  found text;
begin
  if key = '' then
    return null;
  end if;
  select budget into found from unnest(public.gf_budget_ranges()) as budget where public.gf_key(budget) = public.gf_key(value);
  if found is not null then
    return found;
  end if;
  parts := regexp_match(key, '(\d+(?:\.\d+)?) ?(k|m|million)?');
  if parts is null then
    return null;
  end if;
  amount := parts[1]::numeric;
  amount := case
    when parts[2] = 'k' then amount
    when parts[2] in ('m', 'million') then amount * 1000
    when amount >= 1000 then amount / 1000
    else null
  end;
  if amount is null then
    return null;
  end if;
  return (public.gf_budget_ranges())[
    case when amount < 100 then 1 when amount < 300 then 2 when amount < 1000 then 3
         when amount < 3000 then 4 when amount < 10000 then 5 else 6 end];
end;
$$;

-- Valeur proposée pour une colonne : null ou vide → null ; dans la liste → telle quelle ; sinon normalisée (null si
-- rien ne correspond).
create or replace function public.gf_closed_value(kind text, value text)
returns text language sql immutable as $$
  select case
    when nullif(btrim(coalesce(value, '')), '') is null then null
    when kind = 'sector' and value = any(public.gf_sectors()) then value
    when kind = 'location' and value = any(public.gf_locations()) then value
    when kind = 'region' and value = any(public.gf_region_choices()) then value
    when kind = 'budget' and value = any(public.gf_budget_ranges()) then value
    when kind = 'sector' then public.gf_normalize_sector(value)
    when kind = 'location' then public.gf_normalize_location(value)
    when kind = 'region' then public.gf_normalize_region(value)
    when kind = 'budget' then public.gf_normalize_budget(value)
  end;
$$;

-- Contrôle d'une valeur qui change : renvoie la valeur à enregistrer, ou lève VALEUR_HORS_LISTE.
create or replace function public.gf_check_closed(kind text, value text, on_insert_clear boolean)
returns text language plpgsql immutable as $$
declare
  result text := public.gf_closed_value(kind, value);
begin
  if result is null and nullif(btrim(coalesce(value, '')), '') is not null then
    if on_insert_clear then
      return null;
    end if;
    raise exception 'VALEUR_HORS_LISTE' using detail = kind;
  end if;
  return result;
end;
$$;

-- 1. Données existantes : ce qui se reconnaît est normalisé, le reste ne bouge pas.
update public.profiles set location = coalesce(public.gf_closed_value('location', location), location)
where location is distinct from coalesce(public.gf_closed_value('location', location), location);
update public.profiles set ma_sector = coalesce(public.gf_closed_value('sector', ma_sector), ma_sector)
where ma_sector is distinct from coalesce(public.gf_closed_value('sector', ma_sector), ma_sector);
update public.profiles set ma_budget = coalesce(public.gf_closed_value('budget', ma_budget), ma_budget)
where ma_budget is distinct from coalesce(public.gf_closed_value('budget', ma_budget), ma_budget);
update public.profiles set ma_region = coalesce(public.gf_closed_value('region', ma_region), ma_region)
where ma_region is distinct from coalesce(public.gf_closed_value('region', ma_region), ma_region);
update public.projects set sector = coalesce(public.gf_closed_value('sector', sector), sector)
where sector is distinct from coalesce(public.gf_closed_value('sector', sector), sector);
update public.projects set location = coalesce(public.gf_closed_value('location', location), location)
where location is distinct from coalesce(public.gf_closed_value('location', location), location);
update public.ma_listings set sector = coalesce(public.gf_closed_value('sector', sector), sector)
where sector is distinct from coalesce(public.gf_closed_value('sector', sector), sector);
update public.ma_listings set region = coalesce(public.gf_closed_value('region', region), region)
where region is distinct from coalesce(public.gf_closed_value('region', region), region);

-- 2. Contrôle à l'enregistrement, seulement pour une valeur nouvelle ou modifiée (les anciennes saisies restent).
create or replace function public.gf_enforce_profile_lists()
returns trigger language plpgsql as $$
declare
  creating boolean := tg_op = 'INSERT';
begin
  if creating or new.location is distinct from old.location then
    new.location := public.gf_check_closed('location', new.location, creating);
  end if;
  if creating or new.ma_sector is distinct from old.ma_sector then
    new.ma_sector := public.gf_check_closed('sector', new.ma_sector, creating);
  end if;
  if creating or new.ma_budget is distinct from old.ma_budget then
    new.ma_budget := public.gf_check_closed('budget', new.ma_budget, creating);
  end if;
  if creating or new.ma_region is distinct from old.ma_region then
    new.ma_region := public.gf_check_closed('region', new.ma_region, creating);
  end if;
  return new;
end;
$$;
drop trigger if exists gf_enforce_profile_lists on public.profiles;
create trigger gf_enforce_profile_lists
  before insert or update of location, ma_sector, ma_budget, ma_region on public.profiles
  for each row execute function public.gf_enforce_profile_lists();

create or replace function public.gf_enforce_project_lists()
returns trigger language plpgsql as $$
declare
  creating boolean := tg_op = 'INSERT';
begin
  if creating or new.sector is distinct from old.sector then
    new.sector := public.gf_check_closed('sector', new.sector, creating);
  end if;
  if creating or new.location is distinct from old.location then
    new.location := public.gf_check_closed('location', new.location, creating);
  end if;
  return new;
end;
$$;
drop trigger if exists gf_enforce_project_lists on public.projects;
create trigger gf_enforce_project_lists
  before insert or update of sector, location on public.projects
  for each row execute function public.gf_enforce_project_lists();

-- Annonces : secteur et région obligatoires, une valeur inconnue est refusée.
create or replace function public.gf_enforce_listing_lists()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.sector is distinct from old.sector then
    -- Brouillon : la valeur vide reste vide (colonne NOT NULL).
    new.sector := coalesce(public.gf_check_closed('sector', new.sector, false), '');
  end if;
  if tg_op = 'INSERT' or new.region is distinct from old.region then
    new.region := coalesce(public.gf_check_closed('region', new.region, false), '');
  end if;
  return new;
end;
$$;
drop trigger if exists gf_enforce_listing_lists on public.ma_listings;
create trigger gf_enforce_listing_lists
  before insert or update of sector, region on public.ma_listings
  for each row execute function public.gf_enforce_listing_lists();
