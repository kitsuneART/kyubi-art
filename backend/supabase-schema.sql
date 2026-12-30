-- KYUBI ART on Supabase: accounts (Google), visitor profiles, shared site data, image storage.
-- Run the whole file once in Supabase → SQL Editor → New query → Run. It is safe to run again (idempotent).
-- Security model (enforced by the database with Row Level Security, whatever the browser does):
--   * anyone (even signed out) reads only: the published site (pub/*), the moderation list and product reviews
--   * a signed-in visitor writes ONLY their own profile; their reviews go through the check in moderation.sql
--   * only users listed in table `admins` (the owner) edit the site, see drafts/versions and manage reviews
--   * visitors can never add themselves to `admins`: that table has no API access at all (SQL editor only)
--   * what a visitor writes is checked by the database itself (shape, sizes, ratings 1–5), not only by the browser
--   * a visitor cannot rename themselves (no impersonating the owner or another visitor in reviews)

-- ---------- tables ----------
create table if not exists public.docs(
  path text primary key check (path ~ '^[a-z]+/[A-Za-z0-9_.:-]+$'),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.admins(
  user_id uuid primary key references auth.users(id) on delete cascade
);
-- one profile per account, created automatically at the first Google sign-in
create table if not exists public.members(
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  avatar_url text check (char_length(avatar_url) <= 600),
  email text,
  created_at timestamptz not null default now()
);

alter table public.docs enable row level security;
alter table public.admins enable row level security;   -- no policies: unreachable from the website
alter table public.members enable row level security;
revoke all on public.admins from anon, authenticated;

-- ---------- helpers ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from public.admins where user_id = auth.uid()) $$;

-- public display names of reviewers (only the name: no email, no photo, no private data)
create or replace function public.member_names(ids uuid[]) returns table(id uuid, name text)
language sql stable security definer set search_path = public as
$$ select m.id, coalesce(nullif(split_part(m.display_name, ' ', 1), ''), 'KYUBI') from public.members m where m.id = any(ids) limit 500 $$;

revoke all on function public.is_admin() from public;
revoke all on function public.member_names(uuid[]) from public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.member_names(uuid[]) to anon, authenticated;

-- profile row for every new account
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  insert into public.members(id, display_name, avatar_url, email)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), 80),
          left(coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'), 600),
          new.email)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- docs: who reads / writes what ----------
drop policy if exists pub_read on public.docs;
drop policy if exists admin_all on public.docs;
drop policy if exists own_reviews on public.docs;
drop policy if exists own_profile on public.docs;
drop policy if exists own_read on public.docs;
drop policy if exists own_insert on public.docs;
drop policy if exists own_update on public.docs;
drop policy if exists own_delete on public.docs;

-- everyone: the published site, the moderation list and the reviews
create policy pub_read on public.docs for select
  using (path like 'pub/%' or path like 'moderation/%' or path like 'reviews/%');
-- the owner: everything
create policy admin_all on public.docs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- a visitor: reads their own two documents (profile = nick, bio, favourites; reviews = their ratings) and writes the profile, size-limited.
-- Reviews are written only by submit_review(), which checks the text first: run moderation.sql after this file
create policy own_read on public.docs for select to authenticated
  using (path in ('profiles/' || auth.uid()::text, 'reviews/' || auth.uid()::text));
create policy own_insert on public.docs for insert to authenticated
  with check (path = 'profiles/' || auth.uid()::text and octet_length(data::text) < 60000);
create policy own_update on public.docs for update to authenticated
  using (path = 'profiles/' || auth.uid()::text)
  with check (path = 'profiles/' || auth.uid()::text and octet_length(data::text) < 60000);
create policy own_delete on public.docs for delete to authenticated
  using (path in ('profiles/' || auth.uid()::text, 'reviews/' || auth.uid()::text));

-- a visitor's two documents must have the shape the site writes: anything else is refused by the database
-- (stops broken or hostile data from reaching other visitors' screens, and keeps documents small)
create or replace function public.check_visitor_doc() returns trigger
language plpgsql set search_path = public as
$$ declare k text; v jsonb;
begin
  if public.is_admin() then return new; end if;
  if jsonb_typeof(new.data) <> 'object' then raise exception 'invalid document'; end if;
  if new.path like 'reviews/%' then
    if exists(select 1 from jsonb_object_keys(new.data) x where x <> 'r') or jsonb_typeof(new.data->'r') is distinct from 'object'
       or (select count(*) from jsonb_object_keys(new.data->'r')) > 300 then raise exception 'invalid reviews'; end if;
    for k, v in select * from jsonb_each(new.data->'r') loop
      if k !~ '^[A-Za-z0-9_.:-]{1,80}$' or jsonb_typeof(v) <> 'object'
         or exists(select 1 from jsonb_object_keys(v) x where x not in ('s','t','at'))
         or jsonb_typeof(v->'s') is distinct from 'number' or (v->>'s')::numeric not in (1,2,3,4,5)
         or (v ? 't' and (jsonb_typeof(v->'t') <> 'string' or char_length(v->>'t') > 600))
         or (v ? 'at' and jsonb_typeof(v->'at') <> 'number')
      then raise exception 'invalid review'; end if;
    end loop;
  elsif new.path like 'profiles/%' then
    if exists(select 1 from jsonb_object_keys(new.data) x where x not in ('nick','bio','favs','at','light'))
       or (new.data ? 'light' and (jsonb_typeof(new.data->'light') <> 'string' or new.data->>'light' not in ('day','night')))
       or (new.data ? 'nick' and (jsonb_typeof(new.data->'nick') <> 'string' or char_length(new.data->>'nick') > 40))
       or (new.data ? 'bio' and (jsonb_typeof(new.data->'bio') <> 'string' or char_length(new.data->>'bio') > 300))
       or (new.data ? 'at' and jsonb_typeof(new.data->'at') <> 'number')
       or (new.data ? 'favs' and (jsonb_typeof(new.data->'favs') <> 'array' or jsonb_array_length(new.data->'favs') > 500
           or exists(select 1 from jsonb_array_elements(new.data->'favs') f where jsonb_typeof(f) <> 'string' or char_length(f #>> '{}') > 80)))
    then raise exception 'invalid profile'; end if;
  end if;
  return new;
end $$;
revoke all on function public.check_visitor_doc() from public, anon, authenticated;
drop trigger if exists check_visitor_doc on public.docs;
create trigger check_visitor_doc before insert or update on public.docs for each row execute function public.check_visitor_doc();
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- only the rights the site needs (Supabase grants everything to the API roles by default; RLS above still applies)
revoke all on public.docs from anon, authenticated;
grant select on public.docs to anon;
grant select, insert, update, delete on public.docs to authenticated;

-- ---------- members: own row only (the owner sees all) ----------
drop policy if exists member_read on public.members;
drop policy if exists member_update on public.members;
create policy member_read on public.members for select to authenticated
  using (id = auth.uid() or public.is_admin());
-- no update policy and no update right: the name comes from Google at sign-up and visitors cannot change it
revoke all on public.members from anon, authenticated;
grant select on public.members to authenticated;

-- ---------- live updates (Realtime respects the rules above) ----------
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'docs') then
    alter publication supabase_realtime add table public.docs;
  end if;
end $$;

-- ---------- images: public to view, only the owner uploads ----------
-- raster images only (no SVG: an SVG can carry scripts), plus product 3D models (.glb); at most 25 MB each
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 26214400, array['image/png','image/jpeg','image/webp','image/gif','image/avif','model/gltf-binary'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists images_read on storage.objects;
drop policy if exists images_admin_insert on storage.objects;
drop policy if exists images_admin_update on storage.objects;
drop policy if exists images_admin_delete on storage.objects;
-- images open by their public link for everyone; listing the bucket's files is for the owner only
drop policy if exists images_admin_read on storage.objects;
create policy images_admin_read on storage.objects for select to authenticated using (bucket_id = 'images' and public.is_admin());
create policy images_admin_insert on storage.objects for insert to authenticated with check (bucket_id = 'images' and public.is_admin());
create policy images_admin_update on storage.objects for update to authenticated using (bucket_id = 'images' and public.is_admin());
create policy images_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'images' and public.is_admin());

-- ---------- make yourself the owner (run AFTER you have signed in once with Google on the site) ----------
-- insert into public.admins(user_id) select id from auth.users where email = 'YOUR-GOOGLE-EMAIL@gmail.com';
