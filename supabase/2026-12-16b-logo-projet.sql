-- Logo facultatif d'un projet (beaucoup n'en ont pas encore au stade de l'idée). À exécuter après 2026-12-16-fiche-projet.sql.
-- Relançable.
-- Fichiers dans le bucket public « project-logos », rangés dans un dossier au nom du porteur : <id>/logo-<date>.<ext>.
-- Le porteur n'en garde qu'un (l'appli efface les anciens) et l'appli les efface quand il supprime son compte.
-- Affiché sur les cartes et la fiche du projet, et sur la vitrine publique /associes si le porteur a accepté l'aperçu
-- (projects.public_listing, case qui le mentionne).

alter table public.projects add column if not exists logo_url text;
alter table public.projects drop constraint if exists projects_logo_url_valid;
alter table public.projects add constraint projects_logo_url_valid
  check (logo_url is null or (length(logo_url) <= 500 and logo_url like 'https://%'));
grant select (logo_url), insert (logo_url), update (logo_url) on public.projects to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-logos', 'project-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "project_logos_insert_own" on storage.objects;
create policy "project_logos_insert_own" on storage.objects for insert to authenticated
with check (bucket_id = 'project-logos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "project_logos_update_own" on storage.objects;
create policy "project_logos_update_own" on storage.objects for update to authenticated
using (bucket_id = 'project-logos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "project_logos_select_own" on storage.objects;
create policy "project_logos_select_own" on storage.objects for select to authenticated
using (bucket_id = 'project-logos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "project_logos_delete_own" on storage.objects;
create policy "project_logos_delete_own" on storage.objects for delete to authenticated
using (bucket_id = 'project-logos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Vitrine : même type de retour qu'en 2026-12-15-photo-vitrine-associes.sql ; photo_url porte le logo d'un projet.
create or replace function public.list_public_marketplace()
returns table (kind text, profile_id uuid, title text, skills text[], availability text, sector text, stage text,
               looking_for text[], nda_required boolean, open_to_equity boolean, updated_at timestamptz, photo_url text)
language sql
stable
security definer
set search_path = public
as $$
  (
    select 'talent'::text, profile.id, nullif(btrim(profile.title), ''), coalesce(profile.skills, '{}'),
           nullif(btrim(profile.availability_label), ''), null::text, null::text, null::text[],
           null::boolean, null::boolean, profile.updated_at,
           case when profile.public_photo then nullif(btrim(profile.photo_url), '') end
    from public.profiles profile
    where profile.associate_offered_at is not null
      -- Photo obligatoire pour apparaître comme associé (2026-12-10-photo-associes.sql).
      and length(btrim(coalesce(profile.photo_url, ''))) > 0
      and profile.role::text <> 'pro'
      and profile.public_listing
      and (nullif(btrim(profile.title), '') is not null or cardinality(coalesce(profile.skills, '{}')) > 0)
    order by profile.updated_at desc
    limit 60
  )
  union all
  (
    select 'project'::text, owner.id, null::text, coalesce(project.skills_needed, '{}'),
           null::text, nullif(btrim(project.sector), ''), nullif(btrim(project.stage), ''), coalesce(project.looking_for, '{}'),
           coalesce(project.nda_required, false), coalesce(project.open_to_equity, false), owner.updated_at,
           nullif(btrim(project.logo_url), '')
    from public.projects project
    join public.profiles owner on owner.id = project.owner_id
    where project.is_active
      and project.public_listing
      and owner.role::text <> 'pro'
    order by owner.updated_at desc
    limit 60
  );
$$;
revoke all on function public.list_public_marketplace() from public;
grant execute on function public.list_public_marketplace() to anon, authenticated;
