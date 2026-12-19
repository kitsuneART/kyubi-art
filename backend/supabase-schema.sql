-- Reference schema for hosting KYUBI ART on Supabase (NOT tested; adapt before use).
-- Mirrors the document store the site expects: path = 'collection/docId', data = JSON.
create table if not exists docs(path text primary key, data jsonb not null, updated_at timestamptz default now());
create table if not exists admins(user_id uuid primary key references auth.users(id));
alter table docs enable row level security;
create or replace function is_admin() returns boolean language sql stable security definer as
$$ select exists(select 1 from admins where user_id = auth.uid()) $$;

-- Visitors (even signed out) read published content, moderation list and reviews.
create policy pub_read on docs for select using (path like 'pub/%' or path like 'moderation/%' or path like 'reviews/%');
-- Admin: full access (draft/*, versions/*, profiles/*, writing pub/* and moderation/*).
create policy admin_all on docs for all using (is_admin()) with check (is_admin());
-- Signed-in users: only their own review document and profile document (doc id = their user id).
create policy own_reviews on docs for all using (path = 'reviews/' || auth.uid()::text) with check (path = 'reviews/' || auth.uid()::text);
create policy own_profile on docs for all using (path = 'profiles/' || auth.uid()::text) with check (path = 'profiles/' || auth.uid()::text);
-- Enable Realtime on table "docs" (for onSnapshot), create a public Storage bucket "images" (public read, admin write),
-- then insert your user into admins:  insert into admins values ('<your auth user uuid>');
