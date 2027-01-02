-- KYUBI ART: back in stock notifications («نبّهني عند التوفر»). Run after backend/supabase-schema.sql; safe to run again.
--   stock_alerts    who waits for which work. One row for each account and work (primary key), so nobody is on the list twice.
--   stock_restocks  one row for each time people were told that a work is back, with how many.
--   notifications   what each account sees in the site. Kept general (kind), so a later feature can use the same table.
-- The stock itself stays where it was: qty of the product in docs 'pub/live', changed by publishing in the admin panel.
-- Sending happens inside the database, in the same step as the publish: a request is taken off the list and becomes a
-- notification, so publishing again can never send it twice. The switch is the document 'pub/alerts' {"on": true|false}.
-- No e-mail, no phone number: a request holds only the account, the work and the time.

create table if not exists public.stock_alerts (
  user_id uuid not null references auth.users(id) on delete cascade,
  product text not null check (product ~ '^[A-Za-z0-9_.:-]{1,80}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, product));
create index if not exists stock_alerts_product on public.stock_alerts(product);
create table if not exists public.stock_restocks (
  id bigint generated always as identity primary key,
  product text not null, name text not null default '', sent int not null default 0,
  created_at timestamptz not null default now());
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'stock', product text not null,
  na text not null default '', ne text not null default '',            -- the name at that time: the work can be renamed or removed later
  restock_id bigint references public.stock_restocks(id) on delete set null,
  created_at timestamptz not null default now(), read_at timestamptz,
  unique (restock_id, user_id));
create index if not exists notifications_user on public.notifications(user_id, id desc);

-- ---------- who may do what ----------
alter table public.stock_alerts enable row level security;
alter table public.stock_restocks enable row level security;
alter table public.notifications enable row level security;
revoke all on public.stock_alerts, public.stock_restocks, public.notifications from public, anon, authenticated;
grant select, delete on public.stock_alerts to authenticated;          -- adding goes only through stock_alert(), which checks the stock
grant select on public.stock_restocks to authenticated;
grant select, update (read_at) on public.notifications to authenticated;
drop policy if exists alerts_read on public.stock_alerts;
create policy alerts_read on public.stock_alerts for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists alerts_delete on public.stock_alerts;
create policy alerts_delete on public.stock_alerts for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists restocks_admin on public.stock_restocks;
create policy restocks_admin on public.stock_restocks for select to authenticated using ((select public.is_admin()));
drop policy if exists notes_read on public.notifications;
create policy notes_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists notes_mark on public.notifications;
create policy notes_mark on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- inside ----------
create schema if not exists kalert; revoke all on schema kalert from public, anon, authenticated;
-- the same rule as stk() in js/app.js: an empty quantity means "not counted", so it can be ordered
create or replace function kalert.is_out(i jsonb) returns boolean language sql immutable set search_path = pg_catalog as
$$ select case when btrim(coalesce(i ->> 'qty', '')) ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(i ->> 'qty')::numeric <= 0 else false end $$;
create or replace function kalert.is_on() returns boolean language sql stable set search_path = pg_catalog, public as
$$ select coalesce((select data ->> 'on' from public.docs where path = 'pub/alerts'), 'true') <> 'false' $$;
-- every published work that is in stock and still has people waiting: tell them, and take them off the list
create or replace function kalert.send() returns void language plpgsql security definer set search_path = pg_catalog, public, kalert as
$$ declare i jsonb; who uuid[]; r bigint; begin
  if not kalert.is_on() then return; end if;
  for i in select x from public.docs d, jsonb_array_elements(d.data -> 'items') x where d.path = 'pub/live' and coalesce(x ->> 'show', 'true') <> 'false'
      and not kalert.is_out(x) and exists(select 1 from public.stock_alerts a where a.product = x ->> 'id') loop
    with gone as (delete from public.stock_alerts where product = i ->> 'id' returning user_id) select array_agg(user_id) into who from gone;
    if who is null then continue; end if;
    insert into public.stock_restocks(product, name, sent) values (i ->> 'id', left(coalesce(nullif(i ->> 'na', ''), i ->> 'ne', ''), 200), cardinality(who)) returning id into r;
    insert into public.notifications(user_id, product, na, ne, restock_id)
      select u, i ->> 'id', left(coalesce(i ->> 'na', ''), 200), left(coalesce(i ->> 'ne', ''), 200), r from unnest(who) u;
  end loop; end $$;
-- a fault here must never stop the owner from publishing. Nothing is lost: the requests stay, and the next publish sends them
create or replace function kalert.on_publish() returns trigger language plpgsql security definer set search_path = pg_catalog, public, kalert as
$$ begin begin perform kalert.send(); exception when others then raise warning 'stock alerts: %', sqlerrm; end; return null; end $$;
drop trigger if exists stock_alerts_send on public.docs;
create trigger stock_alerts_send after insert or update on public.docs for each row when (new.path in ('pub/live', 'pub/alerts')) execute function kalert.on_publish();

-- ---------- visitor ----------
create or replace function public.stock_alert(p_product text, p_on boolean default true) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, kalert as
$$ declare u uuid := auth.uid(); d jsonb; i jsonb; n int; begin
  if u is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not coalesce(p_on, true) then delete from public.stock_alerts where user_id = u and product = p_product; return '{"status":"off"}'; end if;
  if not kalert.is_on() then return '{"status":"rejected","code":"off"}'; end if;
  select data into d from public.docs where path = 'pub/live' for share;  -- waits for a publish that is running, so a request can never slip in beside it
  select x into i from jsonb_array_elements(d -> 'items') x where x ->> 'id' = p_product and coalesce(x ->> 'show', 'true') <> 'false' limit 1;
  if i is null then return '{"status":"rejected","code":"gone"}'; end if;
  if not kalert.is_out(i) then return '{"status":"rejected","code":"in"}'; end if;
  if (select count(*) from public.stock_alerts where user_id = u) >= 200 then return '{"status":"rejected","code":"limit"}'; end if;
  insert into public.stock_alerts(user_id, product) values (u, p_product) on conflict do nothing; get diagnostics n = row_count;
  return jsonb_build_object('status', 'on', 'new', n = 1); end $$;
-- these two run with the visitor's own rights, so the rules above apply to them
create or replace function public.my_alerts() returns jsonb language sql stable security invoker set search_path = pg_catalog, public as
$$ select jsonb_build_object(
  'wait', (select coalesce(jsonb_agg(product order by created_at desc), '[]') from public.stock_alerts where user_id = auth.uid()),
  'new', (select count(*) from public.notifications where user_id = auth.uid() and read_at is null),
  'list', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'product', product, 'na', na, 'ne', ne, 'at', created_at, 'read', read_at is not null) order by id desc), '[]')
    from (select * from public.notifications where user_id = auth.uid() order by id desc limit 50) x)) $$;
create or replace function public.alerts_seen(p_id bigint default null) returns void language sql security invoker set search_path = pg_catalog, public as
$$ update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_id is null or id = p_id) $$;

-- ---------- owner ----------
create or replace function kalert.owner() returns void language plpgsql stable set search_path = pg_catalog, public as
$$ begin if not public.is_admin() then raise exception 'owner only' using errcode = '42501'; end if; end $$;
create or replace function public.alerts_admin() returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, kalert as
$$ begin perform kalert.owner(); return jsonb_build_object('on', kalert.is_on(),
  'wait', (select coalesce(jsonb_object_agg(product, n), '{}') from (select product, count(*) n from public.stock_alerts group by product) x),
  'people', (select count(distinct user_id) from public.stock_alerts),
  'sent', (select coalesce(sum(sent), 0) from public.stock_restocks),
  'sent_by', (select coalesce(jsonb_object_agg(product, n), '{}') from (select product, sum(sent) n from public.stock_restocks group by product) x),
  'log', (select coalesce(jsonb_agg(jsonb_build_object('product', product, 'name', name, 'sent', sent, 'at', created_at) order by id desc), '[]') from (select * from public.stock_restocks order by id desc limit 20) x)); end $$;
create or replace function public.alerts_who(p_product text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, kalert as
$$ begin perform kalert.owner(); return (select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', coalesce(m.display_name, '—'), 'at', a.created_at) order by a.created_at), '[]')
  from (select * from public.stock_alerts where product = p_product order by created_at limit 200) a left join public.members m on m.id = a.user_id); end $$;
create or replace function public.alerts_clear(p_product text, p_user uuid default null) returns int language plpgsql security definer set search_path = pg_catalog, public, kalert as
$$ declare n int; begin perform kalert.owner(); delete from public.stock_alerts where product = p_product and (p_user is null or user_id = p_user); get diagnostics n = row_count; return n; end $$;

-- ---------- rights ----------
revoke all on all functions in schema kalert from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['stock_alert(text,boolean)','my_alerts()','alerts_seen(bigint)','alerts_admin()','alerts_who(text)','alerts_clear(text,uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop; end $$;
notify pgrst, 'reload schema';
