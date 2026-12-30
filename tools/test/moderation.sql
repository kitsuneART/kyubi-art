-- Tests of the review moderation. Run on an EMPTY local PostgreSQL database, never on the live one:
--   psql -v ON_ERROR_STOP=1 -f tools/test/moderation-stub.sql -f backend/supabase-schema.sql -f backend/moderation.sql -f tools/test/moderation.sql
-- The words here are mild on purpose: the real list is private and lives only in the live database.
\set ON_ERROR_STOP 1
truncate kmod.words, kmod.log, kmod.bans;
insert into kmod.words(word, norm, rx, core, level, kind) values ('بطيخة','','','','block','insult'),('melonhead','','','','block','insult'),('رح اكسر راسك','','','','block','threat'),('غبي','','','','review','insult'),('stupid','','','','review','insult'),('حمار','','','','context','insult'),('بطيخ احمر','','','','allow','insult');
insert into auth.users(id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000a','owner@x.test','{"full_name":"Owner"}'),('00000000-0000-0000-0000-000000000001','v1@x.test','{"full_name":"Sami A"}'),('00000000-0000-0000-0000-000000000002','v2@x.test','{"full_name":"Lina B"}') on conflict do nothing;
insert into public.admins values ('00000000-0000-0000-0000-00000000000a') on conflict do nothing;
delete from public.docs;
insert into public.docs(path, data) values ('pub/live','{"items":[{"id":"p1"},{"id":"p2"},{"id":"p3"},{"id":"p4"},{"id":"hid","show":false}]}'),('reviews/00000000-0000-0000-0000-000000000002','{"r":{"p1":{"s":5,"t":"تقييم قديم","at":1}}}');
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAIL: %', m; end if; raise notice 'ok   %', m; end $$;
create or replace function pg_temp.denied(q text, m text) returns void language plpgsql as $$ begin begin execute q; exception when insufficient_privilege then raise notice 'ok   refused: %', m; return; end; raise exception 'FAIL: allowed: %', m; end $$;
create or replace function pg_temp.v(t text) returns text language sql as $$ select (kmod.check_text(t)).verdict $$;

-- the text
select pg_temp.ok(pg_temp.v(t) = e, e || ': ' || t) from (values
 ('ok','كتير حلو بجنن'),('ok','شغل مرتب يسلمو'),('ok','وصلتني القطعه مكسوره للأسف'),('ok','حلوووووو'),('ok','سيء'),('ok','10/10'),('ok','❤️❤️'),('ok','Great work, love it <3'),('ok','kteer 7elo'),('ok','مجسم حمار حلو لابني'),('ok','مش غبي الي بشتري منكم'),('ok','بطيخ احمر حلو'),
 ('bad','بطيخة'),('bad','ب ط ي خ ة'),('bad','ب.ط.ي.خ.ة'),('bad','بطيييييخة'),('bad','بـطـيـخـة'),('bad','بَطِيخَة'),('bad','m3l0nhead'),('bad','m e l o n h e a d'),('bad','meeelon-head'),('bad','melonh*ad'),('bad','يا حمار'),('bad','ياحمار'),('bad','انت غبي'),('bad','you are stupid'),('bad','رح اكسر راسك'),
 ('bad','ضصثقفغعه'),('bad','asdfghjkl'),('bad','jkhgfkjh'),('bad','ااااااااا'),('bad','!!!???'),('bad','123456'),('bad','ب'),('bad','حلو حلو حلو حلو حلو حلو'),('bad','<script>alert(1)</script>'),
 ('review','حمار'),('review','التصميم غبي'),('review','شوف https://evil.example.com هون'),('review','<b>حلو</b> كتير'),('review','رقمي 0599123456')) c(e, t);
select pg_temp.ok((kmod.check_text('حلو <img src=x onerror=alert(1)> كتير javascript:alert(2) شوف http://a.b/c')).body !~* '<|onerror|javascript|http', 'code and links are taken out of the text');

-- a visitor
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select pg_temp.denied($$insert into public.docs(path, data) values ('reviews/00000000-0000-0000-0000-000000000001', '{"r":{"p1":{"s":1,"t":"بطيخة"}}}')$$, 'writing a review straight into the database');
select pg_temp.denied($$insert into public.docs(path, data) values ('reviews/00000000-0000-0000-0000-000000000002', '{"r":{}}')$$, 'writing the review of another visitor');
select pg_temp.denied('select * from kmod.words', 'reading the word list');
select pg_temp.denied('select * from kmod.log', 'reading the log');
select pg_temp.denied($$select kmod.put(auth.uid(), 'p1', 5, 'بطيخة', now())$$, 'calling the inner writing function');
select pg_temp.denied($$select public.mod_words()$$, 'owner: words'); select pg_temp.denied($$select public.mod_list()$$, 'owner: list'); select pg_temp.denied($$select public.mod_decide(1, 'approve')$$, 'owner: decide');
select pg_temp.denied($$select public.mod_test('x')$$, 'owner: test'); select pg_temp.denied($$select public.mod_ban(auth.uid(), false)$$, 'owner: ban'); select pg_temp.denied($$select public.mod_word_add('حلو','block')$$, 'owner: add word'); select pg_temp.denied($$select public.mod_bans()$$, 'owner: bans'); select pg_temp.denied($$select public.mod_scan()$$, 'owner: scan'); select pg_temp.denied($$select public.mod_remove(auth.uid(), 'p1')$$, 'owner: remove'); select pg_temp.denied($$select public.mod_word_del(1)$$, 'owner: delete word');
select pg_temp.ok(public.submit_review('p1', 5, 'شغل مرتب كتير') = '{"status":"published","code":""}', 'a good review is published');
select pg_temp.ok((select data #>> '{r,p1,t}' from public.docs where path = 'reviews/' || auth.uid()) = 'شغل مرتب كتير', 'it is in the public document');
select pg_temp.ok(public.submit_review('p1', 1, 'بطيخة') = '{"status":"rejected","code":"rules"}', 'a bad one is refused, without saying which word');
select pg_temp.ok((select data #>> '{r,p1,t}' from public.docs where path = 'reviews/' || auth.uid()) = 'شغل مرتب كتير', 'and the good one stays');
select pg_temp.ok(public.submit_review('p2', 2, 'التصميم غبي') ->> 'status' = 'pending', 'an unclear one waits');
select pg_temp.ok((select data #> '{r,p2}' from public.docs where path = 'reviews/' || auth.uid()) is null and public.my_waiting_reviews() ? 'p2', 'it is not public, its writer sees that it waits');
select pg_temp.ok(public.submit_review('p3', 4, '') ->> 'status' = 'published', 'stars alone');
select pg_temp.ok(public.submit_review('hid', 5, '') ->> 'code' = 'gone' and public.submit_review('nope', 5, '') ->> 'code' = 'gone', 'no review of a hidden or missing work');
select pg_temp.ok(public.submit_review('p1', 3, 'شغل مرتب كتير') ->> 'status' = 'published', 'only the stars change');
select pg_temp.ok(public.submit_review('p3', 4, 'شغل مرتب كتير') ->> 'status' = 'published' and public.submit_review('p4', 4, 'شغل  مرتب كتييير') ->> 'code' = 'again', 'the same text on work after work is refused');
select public.submit_review('p4', 4, '');
select pg_temp.ok(public.submit_review('p4', 4, 'كلام جديد حلو') ->> 'code' = 'limit', 'too many in ten minutes');
insert into public.docs(path, data) values ('profiles/00000000-0000-0000-0000-000000000001', '{"nick":"س","favs":["p1"]}');
select pg_temp.ok(true, 'the profile and favourites still save');

-- the owner
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.ok((public.mod_list('pending') ->> 'pending')::int = 1 and public.mod_list('rejected') #>> '{rows,0,matched}' is not null, 'the owner sees what waits and why something was refused');
select public.mod_decide((public.mod_list('pending') #>> '{rows,0,id}')::bigint, 'approve');
select pg_temp.ok((select data #>> '{r,p2,t}' from public.docs where path = 'reviews/00000000-0000-0000-0000-000000000001') = 'التصميم غبي', 'approved: public now');
select public.mod_word_add('كلمةجديدة', 'block'); select pg_temp.ok(public.mod_test('هاي كلمةجديييدة') ->> 'verdict' = 'bad', 'a new word works at once');
select public.mod_word_del((public.mod_words() #>> '{0,id}')::bigint); select pg_temp.ok(public.mod_test('هاي كلمةجديدة') ->> 'verdict' <> 'bad', 'and is gone when removed');
select pg_temp.ok((select data #>> '{r,p1,t}' from public.docs where path = 'reviews/00000000-0000-0000-0000-000000000002') = 'تقييم قديم' and public.mod_scan(0) ->> 'n' = '5', 'old reviews are untouched and can be scanned');
select public.mod_remove('00000000-0000-0000-0000-000000000002', 'p1'); select pg_temp.ok((select data -> 'r' from public.docs where path = 'reviews/00000000-0000-0000-0000-000000000002') = '{}' and public.mod_list('rejected') #>> '{rows,0,body}' = 'تقييم قديم', 'taken down, the text is kept for the owner');
select public.mod_decide((public.mod_list('rejected') #>> '{rows,0,id}')::bigint, 'approve'); select pg_temp.ok((select data #>> '{r,p1,s}' from public.docs where path = 'reviews/00000000-0000-0000-0000-000000000002') = '5', 'and can be put back');
select public.mod_ban('00000000-0000-0000-0000-000000000002', true, 'x');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false); select pg_temp.ok(public.submit_review('p2', 5, 'حلو') ->> 'code' = 'banned', 'a banned visitor cannot review');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false); select public.mod_ban('00000000-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false); select pg_temp.ok(public.submit_review('p2', 5, 'حلو') ->> 'status' = 'published', 'and can again after the ban is lifted');
select public.delete_review('p2'); select pg_temp.ok((select data -> 'r' ? 'p2' from public.docs where path = 'reviews/' || auth.uid()) = false, 'a visitor deletes their own review');
-- nobody
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select pg_temp.denied($$select public.submit_review('p1', 5, 'حلو')$$, 'signed out: submit'); select pg_temp.denied($$select public.mod_list()$$, 'signed out: list'); select pg_temp.denied('select * from kmod.log', 'signed out: log');
reset role;
\echo ALL MODERATION TESTS PASSED
