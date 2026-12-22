-- KYUBI ART, December 2026: run once in Supabase (SQL Editor). Safe to run again. No data is changed or deleted.
-- 1) lets the owner upload product 3D models (.glb, up to 25 MB) next to images; visitors still cannot upload anything
update storage.buckets set file_size_limit = 26214400,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif','image/avif','model/gltf-binary'] where id = 'images';
-- 2) lets a signed-in member save day / night lighting in their own profile; every other check stays the same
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
-- the result should say: true, true
select (select 'model/gltf-binary' = any(allowed_mime_types) from storage.buckets where id = 'images') as models_allowed,
       (select prosrc like '%''light''%' from pg_proc where proname = 'check_visitor_doc') as lighting_allowed;
