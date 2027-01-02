-- Tests of the back in stock notifications. Run on an EMPTY local PostgreSQL database, never on the live one:
--   psql -v ON_ERROR_STOP=1 -f tools/test/moderation-stub.sql -f backend/supabase-schema.sql -f backend/moderation.sql -f backend/stock-alerts.sql -f tools/test/stock-alerts.sql
\set ON_ERROR_STOP 1
insert into auth.users(id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000a','owner@x.test','{"full_name":"Owner"}'),('00000000-0000-0000-0000-000000000001','v1@x.test','{"full_name":"Sami A"}'),('00000000-0000-0000-0000-000000000002','v2@x.test','{"full_name":"Lina B"}') on conflict do nothing;
insert into public.admins values ('00000000-0000-0000-0000-00000000000a') on conflict do nothing;
truncate public.stock_alerts, public.stock_restocks, public.notifications; delete from public.docs;
insert into public.docs(path, data) values ('pub/live','{"items":[{"id":"p0","na":"نافد","ne":"Sold","qty":0},{"id":"p1","na":"متوفر","qty":3},{"id":"p2","na":"بلا عدد","qty":""},{"id":"p3","na":"نافد ٢","qty":"0"},{"id":"hid","qty":0,"show":false}]}');
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAIL: %', m; end if; raise notice 'ok   %', m; end $$;
create or replace function pg_temp.denied(q text, m text) returns void language plpgsql as $$ begin begin execute q; exception when insufficient_privilege then raise notice 'ok   refused: %', m; return; end; raise exception 'FAIL: allowed: %', m; end $$;
create or replace function pg_temp.be(n text) returns void language sql as $$ select set_config('request.jwt.claim.sub', case when n = '' then '' else '00000000-0000-0000-0000-00000000000' || n end, false) $$;
-- what the admin panel does: publish with another quantity
create or replace function pg_temp.publish(pid text, q jsonb, sh boolean default true) returns void language sql as $$ insert into public.docs(path, data) select path, jsonb_set(data, '{items}', (select jsonb_agg(case when i ->> 'id' = pid then i || jsonb_build_object('qty', q, 'show', sh) else i end) from jsonb_array_elements(data -> 'items') i)) from public.docs where path = 'pub/live' on conflict (path) do update set data = excluded.data $$;
create or replace function pg_temp.news(k text default 'new') returns int language sql as $$ select (public.my_alerts() ->> k)::int $$;

set role authenticated; select pg_temp.be('1');
select pg_temp.ok(public.stock_alert('p0') = '{"status":"on","new":true}', '1. a request for a work that is out of stock');
select pg_temp.ok(public.stock_alert('p0') = '{"status":"on","new":false}' and (select count(*) from public.stock_alerts) = 1, '2. asking twice keeps one request');
select pg_temp.ok(public.stock_alert('p1') ->> 'code' = 'in' and public.stock_alert('p2') ->> 'code' = 'in', 'no request for a work in stock, or with no quantity');
select pg_temp.ok(public.stock_alert('hid') ->> 'code' = 'gone' and public.stock_alert('nope') ->> 'code' = 'gone', 'no request for a hidden or unknown work');
select pg_temp.ok(public.stock_alert('p3') ->> 'status' = 'on' and public.stock_alert('p3', false) ->> 'status' = 'off' and public.my_alerts() -> 'wait' = '["p0"]', '6. a request can be cancelled');
select pg_temp.denied($$insert into public.stock_alerts(user_id, product) values (auth.uid(), 'p1')$$, 'adding a request without the stock check');
select pg_temp.denied($$insert into public.notifications(user_id, product) values ('00000000-0000-0000-0000-000000000002', 'p1')$$, 'writing a notification for somebody');
select pg_temp.denied($$update public.notifications set product = 'x'$$, 'changing a notification'); select pg_temp.denied($$delete from public.notifications$$, 'deleting notifications');
select pg_temp.denied('select public.alerts_admin()', 'owner: numbers'); select pg_temp.denied($$select public.alerts_who('p0')$$, 'owner: names'); select pg_temp.denied($$select public.alerts_clear('p0')$$, 'owner: clearing');
select pg_temp.denied('select kalert.send()', 'sending by hand'); select pg_temp.denied($$insert into public.docs(path, data) values ('pub/alerts', '{"on":false}')$$, 'the switch');

select pg_temp.be('2');
select pg_temp.ok((select count(*) from public.stock_alerts) = 0 and public.my_alerts() -> 'wait' = '[]', 'another visitor sees nothing of it');
delete from public.stock_alerts; select public.stock_alert('p3');
reset role; select pg_temp.ok((select count(*) from public.stock_alerts) = 2, 'and cannot cancel it'); set role anon; select pg_temp.be('');
select pg_temp.denied('select * from public.stock_alerts', 'signed out: requests'); select pg_temp.denied('select * from public.notifications', 'signed out: notifications'); select pg_temp.denied($$select public.stock_alert('p0')$$, 'signed out: asking'); select pg_temp.denied('select public.my_alerts()', 'signed out: list');

set role authenticated; select pg_temp.be('a');
select pg_temp.ok(public.alerts_admin() -> 'wait' = '{"p0":1,"p3":1}' and (public.alerts_admin() ->> 'people')::int = 2, 'the owner sees how many wait for each work');
select pg_temp.ok(public.alerts_who('p0') -> 0 ->> 'name' = 'Sami A' and not public.alerts_who('p0') -> 0 ? 'email', 'and who, without an address');
select pg_temp.publish('p1', '9'); select pg_temp.ok((public.alerts_admin() ->> 'sent')::int = 0, 'publishing something else sends nothing');
select pg_temp.publish('p0', '5', false); select pg_temp.ok((public.alerts_admin() ->> 'sent')::int = 0, 'back in stock but hidden: not yet');
select pg_temp.publish('p0', '5'); select pg_temp.ok((public.alerts_admin() ->> 'sent')::int = 1 and public.alerts_admin() -> 'wait' = '{"p3":1}', '3. publishing it in stock sends, and empties its list');
select pg_temp.publish('p0', '5'); select pg_temp.publish('p0', '4'); select pg_temp.ok((public.alerts_admin() ->> 'sent')::int = 1, '7. publishing again sends nothing more');
select pg_temp.ok((select count(*) from public.notifications) = 0, 'the owner does not read the notifications of others');
select pg_temp.be('1'); select pg_temp.ok(pg_temp.news() = 1 and public.my_alerts() -> 'list' -> 0 ->> 'product' = 'p0' and public.my_alerts() -> 'list' -> 0 ->> 'na' = 'نافد', '4. it reached the one who asked');
select pg_temp.be('2'); select pg_temp.ok(pg_temp.news() = 0, 'and nobody else'); select public.alerts_seen();
select pg_temp.be('1'); select pg_temp.ok(pg_temp.news() = 1, 'another visitor cannot mark it as read'); select public.alerts_seen((public.my_alerts() -> 'list' -> 0 ->> 'id')::bigint); select pg_temp.ok(pg_temp.news() = 0, 'its owner can');

select pg_temp.be('a'); select pg_temp.publish('p0', '0'); select pg_temp.be('1'); select public.stock_alert('p0'); select pg_temp.be('a'); select pg_temp.publish('p0', '""');
select pg_temp.be('1'); select pg_temp.ok(pg_temp.news() = 1 and jsonb_array_length(public.my_alerts() -> 'list') = 2, 'a second restock later is a new notification');
select pg_temp.be('a'); insert into public.docs(path, data) values ('pub/alerts', '{"on":false}'); select pg_temp.publish('p3', '2'); select pg_temp.ok((public.alerts_admin() ->> 'sent')::int = 2 and public.alerts_admin() -> 'wait' = '{"p3":1}', 'switched off: nothing is sent, the requests stay');
select pg_temp.publish('p0', '0'); select pg_temp.be('1'); select pg_temp.ok(public.stock_alert('p0') ->> 'code' = 'off', 'switched off: no new requests');
select pg_temp.be('a'); update public.docs set data = '{"on":true}' where path = 'pub/alerts'; select pg_temp.ok((public.alerts_admin() ->> 'sent')::int = 3, 'switched on again: the waiting ones are sent');
select pg_temp.be('1'); select public.stock_alert('p0'); select pg_temp.be('2'); select public.stock_alert('p0'); select pg_temp.be('a');
select pg_temp.ok(public.alerts_clear('p0', '00000000-0000-0000-0000-000000000001') = 1 and public.alerts_clear('p0') = 1, 'the owner removes one request, or all of a work');
-- a fault in the sending never stops a publish
reset role; alter table public.stock_restocks add constraint broken check (sent < 0) not valid; set role authenticated; select pg_temp.be('1'); select public.stock_alert('p0'); select pg_temp.be('a'); select pg_temp.publish('p0', '7');
select pg_temp.ok((select data -> 'items' -> 0 ->> 'qty' from public.docs where path = 'pub/live') = '7' and public.alerts_admin() -> 'wait' = '{"p0":1}', 'a fault in sending: published all the same, the request stays');
reset role; alter table public.stock_restocks drop constraint broken; set role authenticated; select pg_temp.publish('p0', '7'); select pg_temp.ok(public.alerts_admin() -> 'wait' = '{}', 'and the next publish sends it');
reset role; delete from auth.users where id = '00000000-0000-0000-0000-000000000001'; select pg_temp.ok(not exists(select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000001'), 'a deleted account leaves nothing behind');
\echo all passed
