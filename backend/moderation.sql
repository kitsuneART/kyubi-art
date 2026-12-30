-- KYUBI ART: moderation of reviews. Run after supabase-schema.sql. Safe to run again: it keeps every review, decision, word and ban.
--
-- How it is enforced: a visitor can no longer write the reviews document at all (no rule allows it). The only way in is
-- submit_review(), which runs here, on the server, cleans the text, checks it and decides:
--   published  goes into docs 'reviews/<user>', which everyone reads
--   pending    is kept in kmod.log, which nobody but the owner can read, until the owner decides
--   rejected   is kept in kmod.log with the reason, and never reaches the public document
-- Schema kmod is not part of the web API and has no rights for visitors: word list, log and bans cannot be read from outside.
-- The word list itself is NOT in this repository (the repository is public). The owner manages it in the admin panel.
-- kmod.model: how usual it is for one letter to follow another in Arabic and English words (tools/moderation/README.md).

create schema if not exists kmod;
revoke all on schema kmod from public, anon, authenticated;

create table if not exists kmod.model(lang text primary key, p jsonb not null);
create table if not exists kmod.words(
  id bigint generated always as identity primary key,
  word text not null check (char_length(word) between 2 and 60),  -- as the owner wrote it
  norm text not null unique,                                       -- as it is compared
  rx text not null, core text not null,
  level text not null check (level in ('block','review','context','allow')),
  kind text not null default 'insult' check (kind in ('insult','threat')),
  created_at timestamptz not null default now()
);
-- block: never fits. review: the owner decides, refused when aimed at a person. context: an ordinary word (an animal) that is an
-- insult only when aimed at a person. allow: a word that only looks like a blocked one.
create table if not exists kmod.log(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  product text not null, stars int not null, body text not null default '', hash text not null default '',
  verdict text not null, code text not null default '', reasons text[] not null default '{}', matched text[] not null default '{}',
  status text not null check (status in ('published','pending','rejected','superseded','removed')),
  created_at timestamptz not null default now(), decided_at timestamptz
);
create index if not exists log_user on kmod.log(user_id, created_at desc);
create index if not exists log_status on kmod.log(status, created_at desc);
create index if not exists log_hash on kmod.log(hash, created_at desc);
create table if not exists kmod.bans(
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 200), created_at timestamptz not null default now()
);
alter table kmod.model enable row level security;
alter table kmod.words enable row level security;
alter table kmod.log enable row level security;
alter table kmod.bans enable row level security;
revoke all on all tables in schema kmod from public, anon, authenticated;

-- ---------- text ----------
-- what is stored: no invisible or direction-changing characters, no code, no links
create or replace function kmod.clean(t text, out body text, out code boolean, out link boolean) language plpgsql immutable set search_path = pg_catalog as
$$ declare a text; i int;
begin
  body := normalize(coalesce(t, ''), NFC);
  body := regexp_replace(body, '[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]', '', 'g');
  a := body; body := regexp_replace(body, '<\s*(script|style)[^>]*>.*?(<\s*/\s*\1\s*>|$)', '', 'gi');
  for i in 1..4 loop body := regexp_replace(body, '<[/!?]?[a-zA-Z][^<>]*>', '', 'g'); end loop;
  body := regexp_replace(body, '<(?=[/!?]?[a-zA-Z])', '', 'g');
  body := regexp_replace(body, '(javascript|vbscript|data)\s*:\s*\S*', '', 'gi');
  body := regexp_replace(body, '\mon[a-z]{3,20}\s*=\s*\S*', '', 'gi');
  code := body <> a or normalize(body, NFKC) ~* '<[/!?]?[a-z]|&(lt|#0*60|#x0*3c);\s*/?\s*(script|img|svg|iframe)|javascript\s*:';
  a := body;
  body := regexp_replace(body, '(https?|ftp)\s*:\s*/\s*/\s*\S*|\mwww\s*\.\s*\S+|\m[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*\.(com|net|org|info|biz|io|ru|cn|xyz|shop|store|top|site|online|link|live|club|app|dev|me|ps|co|il|jo|tk|ml|ga|cf|gg|ly|cc|to)\M(/\S*)?', '', 'gi');
  link := body <> a or normalize(body, NFKC) ~* 'https?\s*:\s*/|\mwww\s*\.';
  body := btrim(regexp_replace(regexp_replace(body, '[ \t\u00a0\u2000-\u200a\u202f\u205f\u3000]+', ' ', 'g'), '\s*\n\s*(\n\s*)+', E'\n\n', 'g'), E' \n\r\t');
end $$;
-- what is compared: one spelling for every way of writing a letter (hamza, taa marbuta, vowel marks, fancy and foreign look-alikes)
create or replace function kmod.norm(t text) returns text language sql immutable set search_path = pg_catalog as
$$ select translate(regexp_replace(translate(lower(normalize(coalesce(t, ''), NFKD)), 'аеорсухіјѕԁ', 'aeopcyxijsd'), '[\u0300-\u036f\u0483-\u0489\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u200c\u200d\ufe0e\ufe0f]', '', 'g'),
  'ٱىةکگپچڤیےہھە٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', 'ايهككبجفييههه01234567890123456789') $$;
create or replace function kmod.words_of(n text) returns text language sql immutable set search_path = pg_catalog as
$$ select btrim(regexp_replace(n, '[^a-z0-9ء-ي]+', ' ', 'g')) $$;

-- a word as a pattern: every letter may be stretched, and Arabic words may carry «و، يا، ال» before and «ك، ه، ها…» after
create or replace function kmod.core(w text) returns text language plpgsql immutable set search_path = pg_catalog as
$$ declare m text; r text := ''; begin
  for m in select x[1] from regexp_matches(w, '((.)\2*)', 'g') x loop
    r := r || case when left(m, 1) = ' ' then ' +' when char_length(m) = 1 then m || '+' else left(m, 1) || '{' || char_length(m) || ',}' end; end loop;
  return r; end $$;
create or replace function kmod.rx(w text) returns text language plpgsql immutable set search_path = pg_catalog, kmod as
$$ declare r text := kmod.core(w); l int := char_length(replace(w, ' ', '')); begin
  if w ~ '[ء-ي]$' then
    if w ~ 'ه$' and l > 2 then r := kmod.core(left(w, -1)) || '(?:ه+|ت+)'; end if;
    return case when l > 2 then '(?:و|ف)?(?:يا|هال|بال|كال|ال|لل|ه|ل|ب)?' else '(?:و|يا)?' end || r ||
           case when l > 2 then '(?:ها|هم|هن|ه|كم|كو|كن|ك|ين|يه|ي|ات|نا|ني|وا|و)?' else '(?:ي|كم|ك|ها|هم|ه)?' end;
  end if;
  return r || case when l > 3 then '(?:s|es|ed|er|ers|ing|in|y|z|a)?' when l = 3 then '(?:es|s)?' else '' end; end $$;
create or replace function kmod.words_fill() returns trigger language plpgsql set search_path = pg_catalog, kmod as
$$ begin new.norm := kmod.words_of(kmod.norm(new.word)); if char_length(new.norm) < 2 then raise exception 'word too short'; end if;
  new.core := kmod.core(new.norm); new.rx := kmod.rx(new.norm); return new; end $$;
drop trigger if exists words_fill on kmod.words;
create trigger words_fill before insert or update on kmod.words for each row execute function kmod.words_fill();

-- how much a word looks like a word: about -4 for real ones (dialect and typing mistakes too), below -6 for random letters
create or replace function kmod.likely(w text) returns numeric language plpgsql stable set search_path = pg_catalog, kmod as
$$ declare p jsonb; s text := '^' || w || '^'; t numeric := 0; i int; begin
  select m.p into p from kmod.model m where lang = case when w ~ '[ء-ي]' then 'ar' else 'en' end;
  if p is null then return 0; end if;
  for i in 1..char_length(s) - 1 loop t := t + coalesce((p ->> substr(s, i, 2))::numeric, -90); end loop;
  return t / 10 / (char_length(s) - 1); end $$;

-- ---------- the decision ----------
-- verdict: ok | review | bad. code: what the visitor may know. reasons and matched: for the owner only
create or replace function kmod.check_text(t text, out verdict text, out code text, out reasons text[], out matched text[], out body text)
language plpgsql stable set search_path = pg_catalog, kmod as
$$ declare
  c record; w record; n text; raw text; s1 text; s2 text := ''; s3 text := ''; s4 text := ''; s5 text := ''; s6 text := ''; tk text[]; x text; y text; i int; k int; m int;
  bad boolean := false; un boolean := false; doubt boolean := false; isart boolean; run text := ''; letters int; tot numeric := 0; wt int := 0; v numeric; d int; top int; hit boolean; way boolean; laugh int := 0;
  NEG constant text := '(?:مش|مو|مب|ما|ليس|ليست|لست|لستم|بدون|not|no|never|isnt|arent|aint|t)(?: +(?:انت|انتي|انتو|هو|هي|you|a|an|ي|ابدا|really|so))? +';
  AIM constant text := '(?:يا|انت|انتي|انته|انتا|انتو|انتوا|انتم|ياابن|ابن|يابن|اخو|صاحب|صاحبه|البايع|البياع|البائع|المصمم|الرسام|الفنان|محمود|you|u|ur|r|youre|owner|seller|designer|artist|mahmoud)(?: +(?:الموقع|المحل|المتجر|هاد|هذا|واحد|وحده|كلك|كلكم|كلكو|شو|اكبر|مجرد|الا|بس|are|r|is|a|an|such|the|so|just|really|fucking|all|bunch|of|re))* +';
  ART constant text := ' (?:و|ف)?(?:ال|هال|بال|لل|ب|ل)?(?:لوحه|لوحات|رسمه|رسمات|رسم|رسوم|رسومات|رسمت|مجسم|مجسمات|تمثال|تماثيل|صوره|صور|تصميم|تصاميم|شكل|هديه|لعبه|ميداليه|مقلمه|قطعه|قطع|طباعه|مطبوع|تفاصيل|الوان|لون|حجم|طلبت|اشتريت|وصلني|وصلتني|عندي|ابني|بنتي|اولادي|figurine|figure|statue|model|print|printed|painting|drawing|picture|sculpture|toy|gift|details|colors|colours|art|ordered|bought|design)(?:ي|ك|ه|ها)? ';
  FINE constant text := '^(?:حلو|حلوه|حلوين|رائع|رائعه|روعه|ممتاز|ممتازه|جميل|جميله|واو|بجنن|بتجنن|قمر|تحفه|فخم|فخمه|مرتب|مرتبه|منيح|منيحه|ابداع|مبدع|خرافي|جيد|جيده|كويس|كويسه|نار|فن|شكرا|يسلمو|يسلم|مبروك|سيء|سيئ|سيءه|سييه|عادي|عاديه|غالي|غاليه|رخيص|مقبول|زاكي|بطل|تمام|good|nice|wow|cool|great|love|loved|lovely|amazing|awesome|perfect|beautiful|best|ok|okay|bad|poor|fine|super|top|thanks|expensive|wonderful|excellent|gr8|7elo|7elw|7ilo|helo|raw3a|kwayes|mni7|bjnn)$';
begin
  reasons := '{}'; matched := '{}'; c := kmod.clean(t); body := c.body; code := '';
  if btrim(coalesce(t, '')) = '' then verdict := 'ok'; return; end if;                              -- stars alone
  if char_length(body) > 600 then verdict := 'bad'; code := 'long'; reasons := '{long}'; return; end if;
  if body = '' then verdict := 'bad'; code := 'code'; reasons := array[case when c.link then 'link' else 'code' end]; return; end if;
  if c.code then doubt := true; reasons := reasons || 'code'::text; end if;
  if c.link then doubt := true; reasons := reasons || 'link'::text; end if;

  n := kmod.norm(body); s1 := kmod.words_of(n); tk := string_to_array(s1, ' '); letters := char_length(regexp_replace(s1, '[^a-zء-ي]', '', 'g'));

  -- the same text read the way a trick is meant to be read: signs inside words taken out, digits as letters, single letters joined
  foreach raw in array regexp_split_to_array(n, '\s+') loop
    if raw ~ '[ء-ي]' then s2 := s2 || ' ' || regexp_replace(raw, '[^ء-ي]', '', 'g'); if raw ~ '[2-9]' then s3 := s3 || ' ' || regexp_replace(translate(raw, '735269', 'حعخاطص'), '[^ء-ي]', '', 'g'); end if;
    else s2 := s2 || ' ' || regexp_replace(raw, '[^a-z0-9]', '', 'g'); if raw ~ '[a-z]' then s3 := s3 || ' ' || regexp_replace(translate(raw, '@4031!57$|', 'aaoeiistsi'), '[^a-z]', '', 'g'); end if; end if;
  end loop;
  for i in 1..coalesce(array_length(tk, 1), 0) + 1 loop
    if i <= array_length(tk, 1) and char_length(tk[i]) = 1 then run := run || tk[i];
    else if char_length(run) > 2 then s4 := s4 || ' ' || run; for k in 2..least(char_length(run) - 2, 3) loop s4 := s4 || ' ' || substr(run, k); end loop; end if; run := ''; end if;
    if i < array_length(tk, 1) then
      if char_length(tk[i]) = 1 or char_length(tk[i + 1]) = 1 then if tk[i] <> 'و' and tk[i + 1] <> 'و' then s5 := s5 || ' ' || tk[i] || tk[i + 1]; if i + 1 < array_length(tk, 1) then s5 := s5 || ' ' || tk[i] || tk[i + 1] || tk[i + 2]; end if; end if;
      else s6 := s6 || ' ' || tk[i] || tk[i + 1]; if i + 1 < array_length(tk, 1) then s6 := s6 || ' ' || tk[i] || tk[i + 1] || tk[i + 2]; end if; end if;
    end if;
  end loop;
  s1 := ' ' || s1 || ' ';
  for w in select word, norm, rx from kmod.words where level = 'allow' loop
    s1 := regexp_replace(s1, '(?<= )' || kmod.core(w.norm) || '(?= )', '0', 'g'); s2 := regexp_replace(s2 || ' ', '(?<= )' || kmod.core(w.norm) || '(?= )', '0', 'g'); s3 := regexp_replace(s3 || ' ', '(?<= )' || kmod.core(w.norm) || '(?= )', '0', 'g'); end loop;
  s2 := s2 || ' '; s3 := s3 || ' '; s4 := s4 || ' '; s5 := s5 || ' '; s6 := s6 || ' ';
  isart := s1 ~ ART;

  for w in select word, norm, core, rx, level, kind from kmod.words where level <> 'allow' loop
    hit := s1 ~ (' ' || w.rx || ' '); way := not hit and ((s2 || s3 || s4) ~ (' ' || w.rx || ' ') or w.norm ~ ' ' and (s2 || s4) ~ (' ' || replace(w.rx, ' +', '') || ' '));
    if w.level = 'block' then
      if hit or way then bad := true; matched := matched || w.word; reasons := reasons || (w.kind || case when way then ':hidden' else '' end); continue; end if;
      if char_length(replace(w.norm, ' ', '')) >= 5 and s6 ~ (' ' || kmod.core(replace(w.norm, ' ', '')) || ' ') then doubt := true; matched := matched || w.word; reasons := reasons || 'split'::text; continue; end if;
    elsif hit then
      if s1 ~ (' (?:ي+ا+|' || AIM || '(?:[^ ]+ و)?)' || w.rx || ' ') and not s1 ~ (' (?:مش|مو|ما|not) +(?:انت|انتي|انتو|you)? *' || w.rx || ' ') or s1 ~ (' ' || w.rx || ' (?:انت|انتي|انتو|you) *$') then
        bad := true; matched := matched || w.word; reasons := reasons || (w.kind || ':aimed');
      elsif regexp_replace(s1, ' ' || NEG || w.rx || ' ', ' 0 ', 'g') ~ (' ' || w.rx || ' ') and not (w.level = 'context' and isart) then
        doubt := true; matched := matched || w.word; reasons := reasons || 'unclear'::text; end if;
      continue;
    elsif way then if s1 ~ ' (?:يا|انت|انتي|انتو|you|u) ' or (s2 || s3 || s4) ~ (' ي+ا+' || w.core || ' ') then bad := true; reasons := reasons || (w.kind || ':hidden'); else doubt := true; reasons := reasons || 'hidden'::text; end if; matched := matched || w.word; continue; end if;
    if char_length(w.norm) > 2 and s5 ~ (' ' || w.core || ' ') then doubt := true; matched := matched || w.word; reasons := reasons || 'split'::text; end if;
  end loop;
  -- a letter hidden behind a sign: ك*ب, f*ck
  foreach raw in array regexp_split_to_array(n, '\s+') loop
    raw := regexp_replace(raw, '^[^a-zء-ي]+|[^a-zء-ي*#]+$', '', 'g');
    if raw ~ '[a-zء-ي][*#@$%&_.^~x×+-]+' and raw !~ '\\' and char_length(raw) between 3 and 14 then
      x := regexp_replace(raw, '[*#@$%&_.^~×+-]', '.', 'g');
      if x ~ '^[a-z0-9ء-ي.]+$' and x ~ '\.' and char_length(replace(x, '.', '')) >= 2 then
        for w in select word, norm, level, kind from kmod.words where level <> 'allow' and norm ~ ('^' || x || '$') loop
          matched := matched || w.word; if w.level = 'block' and char_length(w.norm) >= 4 and char_length(replace(x, '.', '')) >= char_length(w.norm) - 1 then bad := true; reasons := reasons || (w.kind || ':hidden'); else doubt := true; reasons := reasons || 'hidden'::text; end if; end loop;
      end if; end if;
  end loop;
  if bad then verdict := 'bad'; code := 'rules'; reasons := (select array_agg(distinct r) from unnest(reasons) r); matched := (select array_agg(distinct r) from unnest(matched) r); return; end if;

  -- does it say anything?
  m := coalesce(array_length(tk, 1), 0);
  if letters = 0 then
    x := regexp_replace(body, '\s', '', 'g');
    if x ~ '^\d{1,3}(/\d{1,3}|%|٪)[!.]*$' or (regexp_replace(x, '[\u2190-\u2bff\u3030\u303d\ufe0f\u200d\U0001f000-\U0001faff!.♥]', '', 'g') = '' and x ~ '[\u2600-\u27bf\u2b50\u2764\U0001f300-\U0001faff]' and char_length(x) <= 24) then null;
    else un := true; reasons := reasons || 'noise'::text; code := 'unclear'; end if;
  else
    foreach x in array tk loop
      y := regexp_replace(x, '(.)\1{2,}', '\1', 'g'); y := regexp_replace(y, '[^a-zء-ي]', '', 'g'); d := char_length(regexp_replace(x, '[^0-9]', '', 'g'));
      if x ~ '^(?:ه{2,}|خ{2,}|(?:ها?){2,}|(?:ha?){2,}h?|(?:he){2,}|lo+l|م{2,}|w+o+w+|و+ا+و+)$' then wt := wt + 2; tot := tot - 8; laugh := laugh + 1; continue; end if;
      if char_length(x) > 28 then wt := wt + char_length(x); tot := tot - 8 * char_length(x); continue; end if;
      if char_length(y) = 0 then continue; end if;
      v := case when x ~ '(?:qwert|asdfg|zxcvb|trewq|gfdsa|bvcxz|ضصثقفغ|شسيبلا|ئءؤرلا|غفقثصض|تالبيسش)' then -9
                when y !~ '[aeiouy2-9]' and y ~ '^[a-z]{5,}$' and x !~ '[2-9]' then least(-7, kmod.likely(y))
                when d >= 3 and char_length(y) >= 1 and x ~ '[a-zء-ي][0-9]+[a-zء-ي]|[0-9][a-zء-ي]+[0-9]' then -8
                when (select count(distinct q) from regexp_split_to_table(x, '') q) <= 2 and char_length(x) >= 6 then -8
                when char_length(y) >= 4 then kmod.likely(y) when char_length(y) = 1 then -5 else -4 end;
      k := char_length(y); tot := tot + v * k; wt := wt + k;
    end loop;
    v := case when wt > 0 then tot / wt else -4 end;
    if v < -6.1 then un := true; reasons := reasons || 'noise'::text; code := 'unclear'; elsif v < -5.45 then doubt := true; reasons := reasons || 'noise?'::text; end if;
    -- too short to be an opinion
    if laugh = m then if not s1 ~ '[وw]' then doubt := true; reasons := reasons || 'short?'::text; end if;
    elsif m = 1 and not un and cardinality(matched) = 0 and s1 !~ '0' and regexp_replace(tk[1], '(.)\1{2,}', '\1', 'g') !~ FINE and regexp_replace(tk[1], '(.)\1+', '\1', 'g') !~ FINE then
      if letters <= 2 then un := true; reasons := reasons || 'short'::text; code := 'short'; elsif letters = 3 or v <= -8 then doubt := true; reasons := reasons || 'short?'::text; end if;
    elsif m > 1 and letters <= 2 and cardinality(matched) = 0 then un := true; reasons := reasons || 'short'::text; code := 'short'; end if;
    -- the same thing again and again
    select max(q), count(*) into top, d from (select count(*) q from unnest(tk) z group by z) g;
    if (top >= 5 and top >= m * .6) or (m >= 10 and d <= m * .34) then un := true; reasons := reasons || 'repeat'::text; code := 'repeat';
    elsif (top >= 5 and top >= m * .4 and m < 25) or (m >= 8 and d <= m * .5) then doubt := true; reasons := reasons || 'repeat?'::text; end if;
  end if;
  if regexp_replace(n, '[ ().+-]', '', 'g') ~ '\d{8,}' or n ~ '[a-z0-9._-]+ ?@ ?[a-z0-9-]+ ?\. ?[a-z]' then doubt := true; reasons := reasons || 'contact'::text; end if;
  verdict := case when un then 'bad' when doubt then 'review' else 'ok' end;
  if verdict = 'review' then code := 'review'; end if;
  reasons := coalesce((select array_agg(distinct r) from unnest(reasons) r), '{}'); matched := coalesce((select array_agg(distinct r) from unnest(matched) r), '{}');
end $$;

-- ---------- writing: only these functions touch the public reviews ----------
create or replace function kmod.put(u uuid, pid text, s int, t text, at_ timestamptz) returns void language plpgsql set search_path = pg_catalog, public, kmod as
$$ declare e jsonb := jsonb_build_object(pid, jsonb_build_object('s', s, 't', t, 'at', (extract(epoch from at_) * 1000)::bigint)); begin
  insert into public.docs(path, data, updated_at) values ('reviews/' || u, jsonb_build_object('r', e), now())
  on conflict (path) do update set data = jsonb_build_object('r', coalesce(docs.data -> 'r', '{}') || e), updated_at = now(); end $$;
create or replace function kmod.take(u uuid, pid text) returns void language sql set search_path = pg_catalog, public as
$$ update public.docs set data = jsonb_build_object('r', coalesce(data -> 'r', '{}') - pid), updated_at = now() where path = 'reviews/' || u and data -> 'r' ? pid $$;

create or replace function public.submit_review(p_product text, p_stars int, p_text text default '') returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, kmod as
$$ declare u uuid := auth.uid(); r record; h text; prev text; st text;
begin
  if u is null then raise exception 'sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 7));                                       -- one at a time for each visitor
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'invalid stars'; end if;
  if not exists(select 1 from public.docs d, jsonb_array_elements(d.data -> 'items') i where d.path = 'pub/live' and i ->> 'id' = p_product and coalesce(i ->> 'show', 'true') <> 'false') then return '{"status":"rejected","code":"gone"}'; end if;
  if exists(select 1 from kmod.bans where user_id = u) then return '{"status":"rejected","code":"banned"}'; end if;
  if (select count(*) from kmod.log where user_id = u and created_at > now() - interval '10 minutes') >= 8
     or (select count(*) from kmod.log where user_id = u and created_at > now() - interval '1 day') >= 40 then return '{"status":"rejected","code":"limit"}'; end if;
  if char_length(p_text) > 4000 then return '{"status":"rejected","code":"long"}'; end if;
  select data #>> array['r', p_product, 't'] into prev from public.docs where path = 'reviews/' || u;
  r := kmod.check_text(p_text); h := case when r.body = '' then '' else md5(regexp_replace(kmod.words_of(kmod.norm(r.body)), '(.)\1+', '\1', 'g') || case when kmod.words_of(kmod.norm(r.body)) = '' then r.body else '' end) end;
  if r.body <> '' and prev is not distinct from r.body then r.verdict := 'ok'; r.code := '';           -- only the stars changed: the text was accepted before
  elsif h <> '' and r.verdict <> 'bad' then
    if (select count(distinct product) from kmod.log where user_id = u and hash = h and product <> p_product and created_at > now() - interval '1 day') >= 2
       or (select count(*) from kmod.log where user_id = u and hash = h and created_at > now() - interval '1 hour') >= 3 then r.verdict := 'bad'; r.code := 'again'; r.reasons := r.reasons || 'again'::text;
    elsif char_length(r.body) > 20 and (select count(distinct user_id) from kmod.log where hash = h and user_id <> u and created_at > now() - interval '1 day') >= 2 then r.verdict := 'review'; r.code := 'review'; r.reasons := r.reasons || 'flood'::text; end if;
  end if;
  st := case r.verdict when 'ok' then 'published' when 'review' then 'pending' else 'rejected' end;
  if st <> 'rejected' then update kmod.log set status = 'superseded' where user_id = u and product = p_product and status in ('pending', 'published'); end if;
  insert into kmod.log(user_id, product, stars, body, hash, verdict, code, reasons, matched, status) values (u, p_product, p_stars, left(r.body, 1000), h, r.verdict, r.code, r.reasons, r.matched, st);
  if st = 'published' then perform kmod.put(u, p_product, p_stars, r.body, now()); end if;
  return jsonb_build_object('status', st, 'code', r.code); end $$;

create or replace function public.delete_review(p_product text) returns void language plpgsql security definer set search_path = pg_catalog, public, kmod as
$$ begin if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  perform kmod.take(auth.uid(), p_product); update kmod.log set status = 'superseded' where user_id = auth.uid() and product = p_product and status in ('pending', 'published'); end $$;
-- a visitor sees only their own waiting reviews
create or replace function public.my_waiting_reviews() returns jsonb language sql stable security definer set search_path = pg_catalog, public, kmod as
$$ select coalesce(jsonb_object_agg(product, jsonb_build_object('s', stars, 't', body)), '{}') from kmod.log where user_id = auth.uid() and status = 'pending' $$;

-- ---------- the owner ----------
create or replace function kmod.owner() returns void language plpgsql stable set search_path = pg_catalog, public as
$$ begin if not public.is_admin() then raise exception 'owner only' using errcode = '42501'; end if; end $$;
create or replace function public.mod_list(p_status text default 'pending') returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, kmod as
$$ begin perform kmod.owner(); return jsonb_build_object(
  'rows', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (select l.id, l.user_id, coalesce(m.display_name, '—') as name, l.product, l.stars, l.body, l.reasons, l.matched, l.status, l.created_at,
      (select count(*) from kmod.log b where b.user_id = l.user_id and b.verdict = 'bad' and b.code = 'rules') as strikes, exists(select 1 from kmod.bans b where b.user_id = l.user_id) as banned
      from kmod.log l left join public.members m on m.id = l.user_id where l.status = p_status order by l.created_at desc limit 100) x),
  'pending', (select count(*) from kmod.log where status = 'pending'), 'rejected', (select count(*) from kmod.log where status = 'rejected')); end $$;
create or replace function public.mod_decide(p_id bigint, p_action text) returns void language plpgsql security definer set search_path = pg_catalog, public, kmod as
$$ declare l kmod.log; begin perform kmod.owner(); select * into l from kmod.log where id = p_id for update; if not found then return; end if;
  if p_action = 'approve' and l.status in ('pending', 'rejected') then
    update kmod.log set status = 'superseded' where user_id = l.user_id and product = l.product and status in ('pending', 'published') and id <> l.id;
    update kmod.log set status = 'published', decided_at = now() where id = l.id; perform kmod.put(l.user_id, l.product, l.stars, l.body, now());
  elsif p_action = 'reject' and l.status = 'pending' then update kmod.log set status = 'rejected', decided_at = now(), reasons = reasons || 'owner'::text where id = l.id;
  elsif p_action = 'delete' then if l.status = 'published' then perform kmod.take(l.user_id, l.product); end if; delete from kmod.log where id = l.id;
  else raise exception 'unknown action'; end if; end $$;
-- take down a published review, new or old; the text stays in the owner's log
create or replace function public.mod_remove(p_user uuid, p_product text) returns void language plpgsql security definer set search_path = pg_catalog, public, kmod as
$$ declare e jsonb; begin perform kmod.owner(); select data -> 'r' -> p_product into e from public.docs where path = 'reviews/' || p_user; if e is null then return; end if;
  update kmod.log set status = 'superseded' where user_id = p_user and product = p_product and status = 'published';
  insert into kmod.log(user_id, product, stars, body, verdict, reasons, status, decided_at) values (p_user, p_product, (e ->> 's')::numeric::int, coalesce(e ->> 't', ''), 'removed', '{owner}', 'rejected', now());
  perform kmod.take(p_user, p_product); end $$;
-- check the reviews that are public already, a few at a time. It only reports: nothing is removed
create or replace function public.mod_scan(p_from int default 0) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, kmod as
$$ begin perform kmod.owner(); return (with a as (select substr(d.path, 9) as u, e.key as pid, e.value as v from public.docs d, jsonb_each(d.data -> 'r') e where d.path like 'reviews/%' order by 1, 2 offset greatest(p_from, 0) limit 20)
  select jsonb_build_object('n', count(*), 'rows', coalesce(jsonb_agg(jsonb_build_object('user_id', a.u, 'product', a.pid, 'stars', a.v -> 's', 'body', a.v ->> 't', 'reasons', c.reasons, 'matched', c.matched, 'verdict', c.verdict)) filter (where c.verdict <> 'ok'), '[]')) from a, lateral kmod.check_text(a.v ->> 't') c); end $$;
create or replace function public.mod_words() returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, kmod as
$$ begin perform kmod.owner(); return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'word', word, 'level', level, 'kind', kind) order by id desc), '[]') from kmod.words); end $$;
create or replace function public.mod_word_add(p_word text, p_level text, p_kind text default 'insult') returns void language plpgsql security definer set search_path = pg_catalog, public, kmod as
$$ begin perform kmod.owner(); insert into kmod.words(word, norm, rx, core, level, kind) values (btrim(p_word), '', '', '', p_level, p_kind) on conflict (norm) do update set level = excluded.level, kind = excluded.kind; end $$;
create or replace function public.mod_word_del(p_id bigint) returns void language plpgsql security definer set search_path = pg_catalog, public, kmod as
$$ begin perform kmod.owner(); delete from kmod.words where id = p_id; end $$;
create or replace function public.mod_ban(p_user uuid, p_on boolean, p_reason text default '') returns void language plpgsql security definer set search_path = pg_catalog, public, kmod as
$$ begin perform kmod.owner(); if p_on then if exists(select 1 from public.admins where user_id = p_user) then raise exception 'the owner cannot be banned'; end if;
  insert into kmod.bans(user_id, reason) values (p_user, left(coalesce(p_reason, ''), 200)) on conflict (user_id) do nothing; else delete from kmod.bans where user_id = p_user; end if; end $$;
create or replace function public.mod_bans() returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, kmod as
$$ begin perform kmod.owner(); return (select coalesce(jsonb_agg(jsonb_build_object('user_id', b.user_id, 'name', coalesce(m.display_name, '—'), 'at', b.created_at) order by b.created_at desc), '[]') from kmod.bans b left join public.members m on m.id = b.user_id); end $$;
create or replace function public.mod_test(p_text text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, kmod as
$$ declare c record; begin perform kmod.owner(); c := kmod.check_text(left(p_text, 2000)); return jsonb_build_object('verdict', c.verdict, 'reasons', c.reasons, 'matched', c.matched, 'body', c.body); end $$;

-- ---------- rights ----------
revoke all on all functions in schema kmod from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['submit_review(text,int,text)','delete_review(text)','my_waiting_reviews()','mod_list(text)','mod_decide(bigint,text)','mod_remove(uuid,text)','mod_scan(int)','mod_words()','mod_word_add(text,text,text)','mod_word_del(bigint)','mod_ban(uuid,boolean,text)','mod_bans()','mod_test(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop; end $$;
-- a visitor writes only their own profile; reviews go through submit_review(). Deleting one's own document stays possible
drop policy if exists own_insert on public.docs;
drop policy if exists own_update on public.docs;
create policy own_insert on public.docs for insert to authenticated
  with check (path = 'profiles/' || auth.uid()::text and octet_length(data::text) < 60000);
create policy own_update on public.docs for update to authenticated
  using (path = 'profiles/' || auth.uid()::text)
  with check (path = 'profiles/' || auth.uid()::text and octet_length(data::text) < 60000);

-- ---------- letter pairs (generated by tools/moderation/model.py) ----------
insert into kmod.model(lang, p) values
('ar', '{"^^":-173,"^ا":-16,"^ب":-38,"^ت":-40,"^ث":-86,"^ج":-61,"^ح":-60,"^خ":-67,"^د":-64,"^ذ":-87,"^ر":-60,"^ز":-78,"^س":-53,"^ش":-63,"^ص":-68,"^ض":-83,"^ط":-73,"^ظ":-99,"^ع":-58,"^غ":-75,"^ف":-56,"^ق":-63,"^ك":-58,"^ل":-39,"^م":-37,"^ن":-55,"^ه":-69,"^و":-31,"^ي":-45,"^ء":-173,"ا^":-32,"اا":-122,"اب":-51,"ات":-40,"اث":-74,"اج":-59,"اح":-57,"اخ":-63,"اد":-52,"اذ":-82,"ار":-43,"از":-71,"اس":-49,"اش":-68,"اص":-66,"اض":-72,"اط":-67,"اظ":-99,"اع":-52,"اغ":-78,"اف":-57,"اق":-59,"اك":-63,"ال":-16,"ام":-47,"ان":-41,"اه":-58,"او":-60,"اي":-47,"اء":-58,"ب^":-28,"با":-21,"بب":-68,"بت":-46,"بث":-84,"بج":-74,"بح":-54,"بخ":-76,"بد":-51,"بذ":-82,"بر":-39,"بز":-86,"بس":-61,"بش":-68,"بص":-72,"بض":-79,"بط":-57,"بظ":-117,"بع":-48,"بغ":-79,"بف":-82,"بق":-55,"بك":-59,"بل":-47,"بم":-57,"بن":-50,"به":-39,"بو":-43,"بي":-33,"بء":-131,"ت^":-21,"تا":-43,"تب":-51,"تت":-58,"تث":-84,"تج":-54,"تح":-47,"تخ":-56,"تد":-57,"تذ":-79,"تر":-42,"تز":-69,"تس":-53,"تش":-54,"تص":-56,"تض":-72,"تط":-63,"تظ":-76,"تع":-46,"تغ":-67,"تف":-52,"تق":-47,"تك":-53,"تل":-54,"تم":-47,"تن":-48,"ته":-38,"تو":-43,"تي":-44,"تء":-157,"ث^":-24,"ثا":-30,"ثب":-50,"ثت":-61,"ثث":-87,"ثج":-121,"ثح":-121,"ثخ":-121,"ثد":-83,"ثذ":-121,"ثر":-34,"ثز":-121,"ثس":-121,"ثش":-121,"ثص":-121,"ثض":-121,"ثط":-121,"ثظ":-121,"ثع":-73,"ثغ":-77,"ثف":-80,"ثق":-40,"ثك":-75,"ثل":-33,"ثم":-42,"ثن":-43,"ثه":-41,"ثو":-39,"ثي":-29,"ثء":-121,"ج^":-33,"جا":-27,"جب":-47,"جت":-53,"جث":-87,"جج":-110,"جح":-70,"جخ":-139,"جد":-43,"جذ":-74,"جر":-36,"جز":-53,"جس":-59,"جش":-118,"جص":-139,"جض":-139,"جط":-139,"جظ":-139,"جع":-49,"جغ":-93,"جف":-80,"جق":-139,"جك":-86,"جل":-42,"جم":-37,"جن":-45,"جه":-35,"جو":-36,"جي":-34,"جء":-139,"ح^":-32,"حا":-30,"حب":-45,"حت":-40,"حث":-65,"حج":-60,"حح":-103,"حخ":-142,"حد":-40,"حذ":-71,"حر":-38,"حز":-65,"حس":-49,"حش":-70,"حص":-54,"حض":-60,"حط":-72,"حظ":-62,"حع":-142,"حغ":-142,"حف":-54,"حق":-48,"حك":-51,"حل":-43,"حم":-42,"حن":-59,"حه":-44,"حو":-45,"حي":-36,"حء":-142,"خ^":-44,"خا":-32,"خب":-42,"خت":-35,"خث":-110,"خج":-84,"خح":-132,"خخ":-110,"خد":-43,"خذ":-51,"خر":-32,"خز":-62,"خس":-61,"خش":-67,"خص":-42,"خض":-64,"خط":-38,"خظ":-132,"خع":-132,"خغ":-132,"خف":-49,"خق":-132,"خك":-102,"خل":-30,"خم":-57,"خن":-64,"خه":-63,"خو":-42,"خي":-37,"خء":-132,"د^":-22,"دا":-29,"دب":-68,"دت":-52,"دث":-65,"دج":-94,"دح":-88,"دخ":-65,"دد":-60,"دذ":-147,"در":-39,"دز":-94,"دس":-68,"دش":-93,"دص":-147,"دض":-147,"دط":-147,"دظ":-147,"دع":-51,"دغ":-104,"دف":-57,"دق":-61,"دك":-67,"دل":-55,"دم":-45,"دن":-56,"ده":-34,"دو":-38,"دي":-27,"دء":-101,"ذ^":-30,"ذا":-25,"ذب":-39,"ذت":-64,"ذث":-118,"ذج":-62,"ذح":-118,"ذخ":-72,"ذد":-118,"ذذ":-118,"ذر":-37,"ذز":-118,"ذس":-118,"ذش":-118,"ذص":-118,"ذض":-118,"ذط":-118,"ذظ":-118,"ذع":-67,"ذغ":-118,"ذف":-60,"ذق":-96,"ذك":-29,"ذل":-52,"ذم":-70,"ذن":-44,"ذه":-30,"ذو":-47,"ذي":-32,"ذء":-118,"ر^":-23,"را":-26,"رب":-47,"رت":-48,"رث":-84,"رج":-55,"رح":-60,"رخ":-80,"رد":-55,"رذ":-110,"رر":-74,"رز":-77,"رس":-55,"رش":-71,"رص":-77,"رض":-59,"رط":-76,"رظ":-156,"رع":-62,"رغ":-77,"رف":-51,"رق":-56,"رك":-48,"رل":-84,"رم":-60,"رن":-60,"ره":-36,"رو":-40,"ري":-28,"رء":-121,"ز^":-23,"زا":-26,"زب":-60,"زت":-63,"زث":-130,"زج":-70,"زح":-69,"زخ":-77,"زد":-59,"زذ":-130,"زر":-51,"زز":-77,"زس":-95,"زش":-130,"زص":-130,"زض":-130,"زط":-130,"زظ":-130,"زع":-47,"زغ":-100,"زف":-69,"زق":-67,"زك":-74,"زل":-43,"زم":-39,"زن":-49,"زه":-39,"زو":-35,"زي":-26,"زء":-82,"س^":-32,"سا":-29,"سب":-46,"ست":-26,"سث":-147,"سج":-65,"سح":-68,"سخ":-70,"سد":-66,"سذ":-118,"سر":-46,"سز":-147,"سس":-74,"سش":-147,"سص":-147,"سض":-147,"سط":-60,"سظ":-147,"سع":-53,"سغ":-126,"سف":-62,"سق":-71,"سك":-50,"سل":-40,"سم":-42,"سن":-52,"سه":-49,"سو":-41,"سي":-29,"سء":-147,"ش^":-38,"شا":-25,"شب":-50,"شت":-44,"شث":-134,"شج":-61,"شح":-62,"شخ":-59,"شد":-54,"شذ":-100,"شر":-28,"شز":-134,"شس":-105,"شش":-134,"شص":-134,"شض":-134,"شط":-60,"شظ":-100,"شع":-43,"شغ":-58,"شف":-48,"شق":-54,"شك":-46,"شل":-62,"شم":-53,"شن":-62,"شه":-41,"شو":-43,"شي":-32,"شء":-134,"ص^":-37,"صا":-26,"صب":-46,"صت":-70,"صث":-134,"صج":-134,"صح":-44,"صخ":-84,"صد":-36,"صذ":-134,"صر":-34,"صز":-134,"صس":-134,"صش":-134,"صص":-62,"صض":-134,"صط":-70,"صظ":-134,"صع":-62,"صغ":-64,"صف":-41,"صق":-75,"صك":-88,"صل":-33,"صم":-51,"صن":-48,"صه":-50,"صو":-38,"صي":-34,"صء":-134,"ض^":-25,"ضا":-27,"ضب":-52,"ضت":-62,"ضث":-127,"ضج":-69,"ضح":-45,"ضخ":-68,"ضد":-81,"ضذ":-127,"ضر":-36,"ضز":-127,"ضس":-127,"ضش":-127,"ضص":-127,"ضض":-127,"ضط":-60,"ضظ":-127,"ضع":-41,"ضغ":-62,"ضف":-71,"ضق":-106,"ضك":-92,"ضل":-45,"ضم":-44,"ضن":-68,"ضه":-39,"ضو":-41,"ضي":-27,"ضء":-127,"ط^":-30,"طا":-25,"طب":-40,"طت":-65,"طث":-133,"طج":-112,"طح":-71,"طخ":-133,"طد":-89,"طذ":-133,"طر":-34,"طز":-133,"طس":-84,"طش":-92,"طص":-133,"طض":-133,"طط":-69,"طظ":-133,"طع":-47,"طغ":-84,"طف":-45,"طق":-59,"طك":-133,"طل":-35,"طم":-59,"طن":-48,"طه":-40,"طو":-36,"طي":-31,"طء":-99,"ظ^":-31,"ظا":-25,"ظب":-75,"ظت":-62,"ظث":-113,"ظج":-113,"ظح":-113,"ظخ":-113,"ظد":-113,"ظذ":-113,"ظر":-29,"ظز":-113,"ظس":-113,"ظش":-113,"ظص":-113,"ظض":-113,"ظط":-113,"ظظ":-113,"ظع":-92,"ظغ":-113,"ظف":-46,"ظق":-113,"ظك":-79,"ظل":-39,"ظم":-32,"ظن":-49,"ظه":-29,"ظو":-48,"ظي":-31,"ظء":-113,"ع^":-28,"عا":-28,"عب":-47,"عت":-43,"عث":-75,"عج":-61,"عح":-147,"عخ":-147,"عد":-40,"عذ":-81,"عر":-41,"عز":-64,"عس":-74,"عش":-65,"عص":-67,"عض":-68,"عط":-59,"عظ":-73,"عع":-147,"عغ":-147,"عف":-70,"عق":-56,"عك":-70,"عل":-37,"عم":-42,"عن":-51,"عه":-37,"عو":-45,"عي":-36,"عء":-147,"غ^":-38,"غا":-26,"غب":-48,"غت":-50,"غث":-89,"غج":-123,"غح":-123,"غخ":-123,"غد":-61,"غذ":-60,"غر":-28,"غز":-54,"غس":-61,"غش":-75,"غص":-77,"غض":-58,"غط":-48,"غظ":-123,"غع":-123,"غغ":-123,"غف":-54,"غق":-123,"غك":-94,"غل":-33,"غم":-56,"غن":-42,"غه":-53,"غو":-41,"غي":-30,"غء":-123,"ف^":-26,"فا":-28,"فب":-86,"فت":-43,"فث":-114,"فج":-70,"فح":-64,"فخ":-74,"فد":-75,"فذ":-78,"فر":-35,"فز":-70,"فس":-54,"فش":-77,"فص":-64,"فض":-56,"فط":-76,"فظ":-63,"فع":-45,"فغ":-91,"فف":-89,"فق":-49,"فك":-56,"فل":-47,"فم":-81,"فن":-57,"فه":-37,"فو":-42,"في":-29,"فء":-105,"ق^":-27,"قا":-26,"قب":-46,"قت":-42,"قث":-143,"قج":-122,"قح":-97,"قخ":-143,"قد":-40,"قذ":-78,"قر":-41,"قز":-99,"قس":-63,"قش":-75,"قص":-52,"قض":-63,"قط":-52,"قظ":-94,"قع":-56,"قغ":-143,"قف":-57,"قق":-72,"قك":-87,"قل":-41,"قم":-60,"قن":-58,"قه":-38,"قو":-40,"قي":-33,"قء":-143,"ك^":-22,"كا":-30,"كب":-53,"كت":-41,"كث":-65,"كج":-113,"كح":-90,"كخ":-108,"كد":-68,"كذ":-75,"كر":-34,"كز":-70,"كس":-49,"كش":-68,"كص":-108,"كض":-98,"كط":-108,"كظ":-142,"كع":-81,"كغ":-113,"كف":-63,"كق":-104,"كك":-80,"كل":-40,"كم":-42,"كن":-45,"كه":-47,"كو":-36,"كي":-36,"كء":-142,"ل^":-35,"لا":-27,"لب":-49,"لت":-40,"لث":-78,"لج":-57,"لح":-51,"لخ":-63,"لد":-57,"لذ":-80,"لر":-58,"لز":-72,"لس":-51,"لش":-59,"لص":-62,"لض":-79,"لط":-64,"لظ":-95,"لع":-50,"لغ":-66,"لف":-52,"لق":-52,"لك":-53,"لل":-42,"لم":-30,"لن":-54,"له":-44,"لو":-48,"لي":-40,"لء":-127,"م^":-27,"ما":-32,"مب":-60,"مت":-42,"مث":-67,"مج":-58,"مح":-50,"مخ":-63,"مد":-54,"مذ":-86,"مر":-44,"مز":-69,"مس":-44,"مش":-56,"مص":-62,"مض":-72,"مط":-68,"مظ":-94,"مع":-45,"مغ":-74,"مف":-68,"مق":-56,"مك":-57,"مل":-45,"مم":-65,"من":-42,"مه":-41,"مو":-39,"مي":-38,"مء":-157,"ن^":-17,"نا":-28,"نب":-59,"نت":-42,"نث":-92,"نج":-58,"نح":-64,"نخ":-81,"ند":-52,"نذ":-92,"نر":-77,"نز":-62,"نس":-51,"نش":-60,"نص":-65,"نض":-80,"نط":-69,"نظ":-62,"نع":-59,"نغ":-78,"نف":-54,"نق":-56,"نك":-60,"نل":-96,"نم":-67,"نن":-74,"نه":-41,"نو":-49,"ني":-31,"نء":-154,"ه^":-6,"ها":-30,"هب":-74,"هت":-75,"هث":-135,"هج":-76,"هح":-157,"هخ":-157,"هد":-57,"هذ":-89,"هر":-57,"هز":-79,"هس":-127,"هش":-98,"هص":-157,"هض":-95,"هط":-122,"هظ":-122,"هع":-157,"هغ":-157,"هف":-113,"هق":-101,"هك":-92,"هل":-67,"هم":-42,"هن":-68,"هه":-69,"هو":-57,"هي":-56,"هء":-157,"و^":-50,"وا":-20,"وب":-50,"وت":-45,"وث":-72,"وج":-53,"وح":-57,"وخ":-76,"ود":-50,"وذ":-81,"ور":-39,"وز":-64,"وس":-50,"وش":-70,"وص":-64,"وض":-64,"وط":-68,"وظ":-78,"وع":-52,"وغ":-80,"وف":-55,"وق":-52,"وك":-58,"ول":-38,"وم":-44,"ون":-34,"وه":-59,"وو":-67,"وي":-39,"وء":-90,"ي^":-23,"يا":-37,"يب":-55,"يت":-48,"يث":-81,"يج":-65,"يح":-60,"يخ":-72,"يد":-47,"يذ":-85,"ير":-41,"يز":-63,"يس":-52,"يش":-66,"يص":-74,"يض":-74,"يط":-69,"يظ":-99,"يع":-55,"يغ":-82,"يف":-55,"يق":-53,"يك":-56,"يل":-45,"يم":-50,"ين":-33,"يه":-30,"يو":-52,"يي":-51,"يء":-91,"ء^":-2,"ءا":-46,"ءب":-117,"ءت":-64,"ءث":-117,"ءج":-117,"ءح":-117,"ءخ":-117,"ءد":-117,"ءذ":-117,"ءر":-117,"ءز":-117,"ءس":-117,"ءش":-117,"ءص":-117,"ءض":-117,"ءط":-117,"ءظ":-117,"ءع":-117,"ءغ":-117,"ءف":-117,"ءق":-117,"ءك":-83,"ءل":-65,"ءم":-96,"ءن":-83,"ءه":-41,"ءو":-96,"ءي":-117,"ءء":-117}'),
('en', '{"^^":-173,"^a":-39,"^b":-40,"^c":-34,"^d":-41,"^e":-47,"^f":-46,"^g":-48,"^h":-46,"^i":-48,"^j":-63,"^k":-59,"^l":-48,"^m":-40,"^n":-54,"^o":-55,"^p":-38,"^q":-79,"^r":-42,"^s":-32,"^t":-44,"^u":-57,"^v":-59,"^w":-52,"^x":-94,"^y":-76,"^z":-82,"a^":-37,"aa":-84,"ab":-50,"ac":-43,"ad":-47,"ae":-78,"af":-67,"ag":-52,"ah":-69,"ai":-49,"aj":-89,"ak":-60,"al":-32,"am":-46,"an":-28,"ao":-86,"ap":-51,"aq":-97,"ar":-31,"as":-42,"at":-30,"au":-57,"av":-60,"aw":-67,"ax":-81,"ay":-58,"az":-74,"b^":-50,"ba":-27,"bb":-52,"bc":-75,"bd":-80,"be":-28,"bf":-93,"bg":-99,"bh":-78,"bi":-33,"bj":-77,"bk":-116,"bl":-28,"bm":-79,"bn":-85,"bo":-31,"bp":-84,"bq":-116,"br":-33,"bs":-49,"bt":-70,"bu":-35,"bv":-93,"bw":-96,"bx":-124,"by":-58,"bz":-116,"c^":-40,"ca":-29,"cb":-96,"cc":-57,"cd":-87,"ce":-33,"cf":-93,"cg":-93,"ch":-30,"ci":-39,"cj":-121,"ck":-38,"cl":-47,"cm":-88,"cn":-96,"co":-26,"cp":-89,"cq":-91,"cr":-41,"cs":-61,"ct":-38,"cu":-45,"cv":-108,"cw":-108,"cx":-126,"cy":-62,"cz":-114,"d^":-15,"da":-41,"db":-81,"dc":-81,"dd":-58,"de":-24,"df":-79,"dg":-64,"dh":-75,"di":-29,"dj":-89,"dk":-107,"dl":-57,"dm":-69,"dn":-76,"do":-41,"dp":-85,"dq":-116,"dr":-50,"ds":-48,"dt":-85,"du":-51,"dv":-75,"dw":-75,"dx":-125,"dy":-63,"dz":-111,"e^":-28,"ea":-45,"eb":-71,"ec":-50,"ed":-32,"ee":-54,"ef":-65,"eg":-64,"eh":-80,"ei":-65,"ej":-98,"ek":-85,"el":-42,"em":-52,"en":-33,"eo":-70,"ep":-59,"eq":-84,"er":-26,"es":-31,"et":-47,"eu":-74,"ev":-62,"ew":-68,"ex":-61,"ey":-64,"ez":-85,"f^":-41,"fa":-32,"fb":-89,"fc":-78,"fd":-92,"fe":-30,"ff":-36,"fg":-91,"fh":-102,"fi":-25,"fj":-106,"fk":-106,"fl":-36,"fm":-83,"fn":-94,"fo":-30,"fp":-87,"fq":-140,"fr":-36,"fs":-62,"ft":-47,"fu":-37,"fv":-119,"fw":-89,"fx":-106,"fy":-59,"fz":-119,"g^":-15,"ga":-36,"gb":-85,"gc":-99,"gd":-89,"ge":-29,"gf":-92,"gg":-53,"gh":-43,"gi":-39,"gj":-116,"gk":-109,"gl":-48,"gm":-74,"gn":-55,"go":-43,"gp":-93,"gq":-121,"gr":-37,"gs":-50,"gt":-71,"gu":-46,"gv":-121,"gw":-87,"gx":-121,"gy":-62,"gz":-116,"h^":-33,"ha":-24,"hb":-76,"hc":-86,"hd":-81,"he":-23,"hf":-82,"hg":-101,"hh":-80,"hi":-29,"hj":-119,"hk":-98,"hl":-63,"hm":-63,"hn":-69,"ho":-28,"hp":-86,"hq":-110,"hr":-50,"hs":-62,"ht":-48,"hu":-45,"hv":-114,"hw":-77,"hx":-149,"hy":-50,"hz":-114,"i^":-51,"ia":-44,"ib":-61,"ic":-36,"id":-50,"ie":-42,"if":-59,"ig":-51,"ih":-100,"ii":-96,"ij":-103,"ik":-73,"il":-42,"im":-50,"in":-20,"io":-37,"ip":-57,"iq":-90,"ir":-50,"is":-34,"it":-37,"iu":-78,"iv":-52,"iw":-109,"ix":-85,"iy":-108,"iz":-60,"j^":-47,"ja":-20,"jb":-95,"jc":-95,"jd":-117,"je":-25,"jf":-82,"jg":-95,"jh":-95,"ji":-36,"jj":-87,"jk":-87,"jl":-95,"jm":-95,"jn":-82,"jo":-23,"jp":-69,"jq":-95,"jr":-82,"js":-71,"jt":-95,"ju":-23,"jv":-87,"jw":-87,"jx":-117,"jy":-82,"jz":-117,"k^":-26,"ka":-34,"kb":-73,"kc":-91,"kd":-80,"ke":-19,"kf":-74,"kg":-93,"kh":-59,"ki":-27,"kj":-96,"kk":-76,"kl":-47,"km":-72,"kn":-53,"ko":-46,"kp":-73,"kq":-137,"kr":-59,"ks":-37,"kt":-76,"ku":-56,"kv":-99,"kw":-66,"kx":-116,"ky":-50,"kz":-137,"l^":-33,"la":-30,"lb":-74,"lc":-77,"ld":-54,"le":-24,"lf":-72,"lg":-80,"lh":-96,"li":-27,"lj":-124,"lk":-73,"ll":-32,"lm":-68,"ln":-91,"lo":-35,"lp":-75,"lq":-159,"lr":-92,"ls":-51,"lt":-55,"lu":-49,"lv":-72,"lw":-92,"lx":-138,"ly":-39,"lz":-108,"m^":-35,"ma":-23,"mb":-45,"mc":-61,"md":-91,"me":-25,"mf":-86,"mg":-94,"mh":-93,"mi":-29,"mj":-122,"mk":-112,"ml":-76,"mm":-46,"mn":-76,"mo":-32,"mp":-37,"mq":-130,"mr":-88,"ms":-52,"mt":-82,"mu":-46,"mv":-97,"mw":-91,"mx":-116,"my":-66,"mz":-116,"n^":-26,"na":-38,"nb":-78,"nc":-44,"nd":-38,"ne":-34,"nf":-63,"ng":-26,"nh":-77,"ni":-40,"nj":-87,"nk":-64,"nl":-79,"nm":-84,"nn":-55,"no":-48,"np":-85,"nq":-93,"nr":-81,"ns":-37,"nt":-32,"nu":-65,"nv":-70,"nw":-86,"nx":-108,"ny":-72,"nz":-86,"o^":-43,"oa":-58,"ob":-58,"oc":-51,"od":-51,"oe":-70,"of":-67,"og":-52,"oh":-77,"oi":-61,"oj":-98,"ok":-62,"ol":-39,"om":-42,"on":-22,"oo":-45,"op":-48,"oq":-107,"or":-29,"os":-44,"ot":-46,"ou":-39,"ov":-54,"ow":-50,"ox":-77,"oy":-69,"oz":-88,"p^":-42,"pa":-30,"pb":-85,"pc":-80,"pd":-84,"pe":-26,"pf":-89,"pg":-90,"ph":-41,"pi":-36,"pj":-115,"pk":-93,"pl":-37,"pm":-80,"pn":-88,"po":-32,"pp":-42,"pq":-129,"pr":-30,"ps":-47,"pt":-47,"pu":-47,"pv":-102,"pw":-95,"px":-120,"py":-68,"pz":-120,"q^":-45,"qa":-58,"qb":-81,"qc":-81,"qd":-89,"qe":-81,"qf":-81,"qg":-110,"qh":-110,"qi":-64,"qj":-110,"qk":-110,"ql":-72,"qm":-89,"qn":-110,"qo":-81,"qp":-81,"qq":-89,"qr":-89,"qs":-72,"qt":-89,"qu":-2,"qv":-81,"qw":-89,"qx":-110,"qy":-110,"qz":-110,"r^":-31,"ra":-29,"rb":-65,"rc":-57,"rd":-51,"re":-25,"rf":-73,"rg":-59,"rh":-79,"ri":-30,"rj":-113,"rk":-64,"rl":-63,"rm":-55,"rn":-55,"ro":-35,"rp":-68,"rq":-106,"rr":-53,"rs":-38,"rt":-45,"ru":-53,"rv":-69,"rw":-83,"rx":-118,"ry":-54,"rz":-105,"s^":-14,"sa":-47,"sb":-80,"sc":-49,"sd":-87,"se":-36,"sf":-84,"sg":-95,"sh":-43,"si":-40,"sj":-115,"sk":-68,"sl":-60,"sm":-59,"sn":-72,"so":-49,"sp":-50,"sq":-82,"sr":-87,"ss":-42,"st":-29,"su":-49,"sv":-99,"sw":-70,"sx":-120,"sy":-68,"sz":-123,"t^":-30,"ta":-35,"tb":-83,"tc":-64,"td":-97,"te":-25,"tf":-81,"tg":-99,"th":-41,"ti":-24,"tj":-141,"tk":-114,"tl":-59,"tm":-78,"tn":-84,"to":-37,"tp":-90,"tq":-133,"tr":-38,"ts":-43,"tt":-48,"tu":-50,"tv":-103,"tw":-76,"tx":-121,"ty":-52,"tz":-84,"u^":-54,"ua":-46,"ub":-50,"uc":-46,"ud":-50,"ue":-46,"uf":-65,"ug":-51,"uh":-85,"ui":-47,"uj":-95,"uk":-75,"ul":-35,"um":-41,"un":-28,"uo":-74,"up":-48,"uq":-106,"ur":-28,"us":-30,"ut":-36,"uu":-108,"uv":-80,"uw":-104,"ux":-80,"uy":-87,"uz":-79,"v^":-48,"va":-27,"vb":-115,"vc":-87,"vd":-93,"ve":-11,"vf":-93,"vg":-91,"vh":-115,"vi":-21,"vj":-115,"vk":-107,"vl":-81,"vm":-102,"vn":-102,"vo":-36,"vp":-86,"vq":-137,"vr":-74,"vs":-77,"vt":-98,"vu":-73,"vv":-102,"vw":-115,"vx":-115,"vy":-73,"vz":-137,"w^":-37,"wa":-22,"wb":-68,"wc":-76,"wd":-64,"we":-25,"wf":-80,"wg":-94,"wh":-42,"wi":-27,"wj":-114,"wk":-69,"wl":-54,"wm":-77,"wn":-42,"wo":-32,"wp":-89,"wq":-114,"wr":-49,"ws":-46,"wt":-71,"wu":-83,"wv":-114,"ww":-82,"wx":-135,"wy":-68,"wz":-135,"x^":-23,"xa":-43,"xb":-74,"xc":-37,"xd":-96,"xe":-33,"xf":-74,"xg":-118,"xh":-53,"xi":-26,"xj":-96,"xk":-118,"xl":-68,"xm":-74,"xn":-96,"xo":-50,"xp":-29,"xq":-88,"xr":-79,"xs":-79,"xt":-31,"xu":-53,"xv":-76,"xw":-96,"xx":-60,"xy":-62,"xz":-118,"y^":-7,"ya":-46,"yb":-69,"yc":-58,"yd":-65,"ye":-47,"yf":-82,"yg":-80,"yh":-88,"yi":-54,"yj":-113,"yk":-96,"yl":-53,"ym":-53,"yn":-51,"yo":-55,"yp":-55,"yq":-121,"yr":-59,"ys":-44,"yt":-61,"yu":-68,"yv":-89,"yw":-71,"yx":-96,"yy":-101,"yz":-84,"z^":-28,"za":-25,"zb":-82,"zc":-100,"zd":-100,"ze":-16,"zf":-100,"zg":-91,"zh":-62,"zi":-29,"zj":-121,"zk":-79,"zl":-59,"zm":-77,"zn":-86,"zo":-40,"zp":-100,"zq":-91,"zr":-82,"zs":-91,"zt":-82,"zu":-54,"zv":-91,"zw":-79,"zx":-100,"zy":-55,"zz":-43}')
on conflict (lang) do update set p = excluded.p;
notify pgrst, 'reload schema';
