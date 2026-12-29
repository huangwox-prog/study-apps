-- 点数を入れた人と使った時間の記録(2026-12-29、しだ「この形で作って」)。元に戻すときは score-time-rollback.sql
-- 1. score_by: 試合ごとに、点数を最後に入れたのが選手(選手用コード share_score)か審判(審判用QR ref_score)かだけを残す。
--    どの選手・審判かは残さない。先生が入れた点数は記録しない(管理画面で「選手・審判の記録がない点数 = 先生」と数える)。
--    記録に失敗しても点数の保存は止めない(score_note の中でエラーを握りつぶす)。400日より前の行はときどき消す
-- 2. active_days.minutes: 先生が顧問・コーチの画面を開いて使っている分数を、人と日ごとに足す(add_minutes、1回10分まで・1日1440分まで)
-- 3. admin_usage: scoreby(作った日ごとの 選手・審判・先生 の点数の数、12/30 に作った大会から)、mins(日ごとの分数)、名簿に m7・mall を足す
-- 画面から呼ばれる関数に、条件のない DELETE/UPDATE を書かない(safeupdate で止まる)

create table if not exists public.score_by (
  owner    uuid not null,
  event_id text not null,
  mkey     text not null,
  by       text not null check (by in ('p', 'r')),
  at       timestamptz not null default now(),
  primary key (owner, event_id, mkey)
);
alter table public.score_by enable row level security;
revoke all on table public.score_by from anon, authenticated;

create or replace function public.score_note(p_owner uuid, p_event text, p_key text, p_by text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.score_by (owner, event_id, mkey, by, at) values (p_owner, p_event, left(p_key, 200), p_by, now())
  on conflict (owner, event_id, mkey) do update set by = excluded.by, at = excluded.at;
  if random() < 0.002 then
    delete from public.score_by where at < now() - interval '400 days';
  end if;
exception when others then
  null; -- 記録できなくても、点数の保存は続ける
end;
$$;
revoke all on function public.score_note(uuid, text, text, text) from public, anon, authenticated;

-- share_score(1か所)と ref_score(2か所)の「点数を書いたあと」に1行足す。ほかは今のまま
do $do$
declare src text; n int;
begin
  src := pg_get_functiondef('public.share_score(text,text,text,jsonb,jsonb)'::regprocedure);
  n := (select count(*) from regexp_matches(src, 'update public\.events set data = d, updated_at = now\(\) where user_id = s\.user_id and id = s\.event_id;', 'g'));
  if n <> 1 then raise exception 'share_score: 足す所が見つからない (%)', n; end if;
  src := replace(src, 'update public.events set data = d, updated_at = now() where user_id = s.user_id and id = s.event_id;',
    'update public.events set data = d, updated_at = now() where user_id = s.user_id and id = s.event_id;' || chr(10) ||
    '  perform public.score_note(s.user_id, s.event_id, ''p:'' || p_round || '':'' || p_mid, ''p'');');
  execute src;

  src := pg_get_functiondef('public.ref_score(text,text,text,jsonb,text,text,jsonb)'::regprocedure);
  n := (select count(*) from regexp_matches(src, 'update public\.events set data = d, updated_at = now\(\) where user_id = r\.user_id and id = p_event;', 'g'));
  if n <> 2 then raise exception 'ref_score: 足す所が見つからない (%)', n; end if;
  src := replace(src, 'update public.events set data = d, updated_at = now() where user_id = r.user_id and id = p_event;',
    'update public.events set data = d, updated_at = now() where user_id = r.user_id and id = p_event;' || chr(10) ||
    '    perform public.score_note(r.user_id, p_event, p_key, ''r'');');
  execute src;
end $do$;

-- 使った時間
alter table public.active_days add column if not exists minutes int not null default 0;
create or replace function public.add_minutes(p_min int)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  u uuid := auth.uid();
  d date := (now() at time zone 'Asia/Tokyo')::date;
  m int := least(greatest(coalesce(p_min, 0), 0), 10);
begin
  if u is null or m = 0 then return; end if;
  insert into public.active_days (user_id, day, minutes) values (u, d, m)
  on conflict (user_id, day) do update set minutes = least(1440, public.active_days.minutes + excluded.minutes);
end;
$$;
revoke all on function public.add_minutes(int) from public, anon;
grant execute on function public.add_minutes(int) to authenticated;


-- 管理画面: 点数を入れた人(scoreby)と使った時間(mins, 名簿の m7・mall)を足した admin_usage
create or replace function public.admin_usage(p_pw text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  r jsonb;
  c text;
begin
  c := public.admin_check(p_pw);
  if c <> 'ok' then
    return jsonb_build_object('error', c);
  end if;
with mine(id) as (values ('21dcfb26-f9ba-49d4-9eba-6362af6c3d9b'::uuid),('a81a0811-b3fe-40d5-9cee-2b5ae4a8e8a6'::uuid),('93fad920-d9c0-4ad7-b36b-65c321292371'::uuid)),
today as (select (now() at time zone 'Asia/Tokyo')::date td),
act as (
  select user_id uid, day d from public.active_days
  union select user_id::uuid, (created_at at time zone 'Asia/Tokyo')::date from auth.refresh_tokens where user_id is not null
  union select user_id, (updated_at at time zone 'Asia/Tokyo')::date from public.events
  union select coach, (joined_at at time zone 'Asia/Tokyo')::date from public.event_coaches
  union select e.user_id, (to_timestamp((v#>>'{}')::numeric/1000) at time zone 'Asia/Tokyo')::date
    from public.events e, jsonb_path_query(e.data, 'strict $.**') v
    where (jsonb_typeof(v)='number' and (v#>>'{}')::numeric between 1764000000000 and 1830000000000)
       or (jsonb_typeof(v)='string' and (v#>>'{}') ~ '^1(7[6-9]|8[0-2])[0-9]{10}$')
),
a as (select act.uid, act.d from act, today where act.d <= today.td),
per as (
  select u.id, coalesce(nullif(trim(p.nickname),''),'(名前なし)') nm, nullif(trim(p.team),'') team,
    (u.created_at at time zone 'Asia/Tokyo')::date reg,
    u.id in (select id from mine) mine,
    (select count(distinct a.d) from a where a.uid=u.id) days,
    (select max(a.d) from a where a.uid=u.id) last_day,
    (select count(distinct a.d) from a, today where a.uid=u.id and a.d > today.td-7) d7,
    (select count(distinct a.d) from a, today where a.uid=u.id and a.d > today.td-30) d30,
    (select array_agg(w order by w) from (select distinct ((today.td - a.d)/7)::int w from a, today where a.uid=u.id and today.td - a.d < 42) x) wk,
    (select array_agg(w order by w) from (select distinct ((today.td - a.d)/7)::int w from a, today where a.uid=u.id and today.td - a.d < 91) x) wk_all,
    (select count(*) from public.events e where e.user_id=u.id and coalesce(e.data->>'guestSample','') <> 'true') ev,
    (select count(*) from public.events e, today where e.user_id=u.id and coalesce(e.data->>'guestSample','') <> 'true' and (e.updated_at at time zone 'Asia/Tokyo')::date > today.td-7) ev7,
    (select count(*) from public.event_coaches c where c.coach=u.id) coach,
    (select coalesce(sum(ad.minutes),0) from public.active_days ad, today where ad.user_id=u.id and ad.day > today.td-7) m7,
    (select coalesce(sum(ad.minutes),0) from public.active_days ad where ad.user_id=u.id) mall
  from auth.users u left join public.profiles p on p.id=u.id
),
mk as (select id from per where not mine and (ev > 0 or coach > 0)),
evs as (
  select
    case when coalesce(e.data->>'createdAt','') ~ '^[0-9]{13}$'
      then (to_timestamp((e.data->>'createdAt')::numeric/1000) at time zone 'Asia/Tokyo')::date
      else (e.updated_at at time zone 'Asia/Tokyo')::date end d,
    case when e.data ? 'taikai' then 't' when e.data->>'mode' = 'practice' then 'p' else 'l' end k,
    case when e.data->>'mode' = 'practice'
      then jsonb_path_exists(e.data, '$.practice.rounds[*].matches[*] ? (@.win != null || exists(@.g[*][*] ? (@ > 0)))')
      else coalesce(e.data->'results', '{}'::jsonb) <> '{}'::jsonb end s
  from public.events e
  where coalesce(e.data->>'guestSample','') <> 'true' and e.user_id not in (select id from mine)
),
sb as (
  select owner, event_id, by, regexp_replace(regexp_replace(mkey, '#[0-9]$', ''), '^[blp]:', '') mk from public.score_by
),
sev as (
  select
    case when coalesce(e.data->>'date','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (e.data->>'date')::date
      else (to_timestamp((e.data->>'createdAt')::numeric/1000) at time zone 'Asia/Tokyo')::date end d,
    case when e.data ? 'taikai' then 't' when e.data->>'mode' = 'practice' then 'p' else 'l' end k,
    jsonb_array_length(jsonb_path_query_array(e.data, '$.practice.rounds[*].matches[*] ? (@.win != null || exists(@.g[*][*] ? (@ > 0)))'))
    + (select count(*) from jsonb_each(case when jsonb_typeof(e.data->'results') = 'object' then e.data->'results' else '{}' end) x(k2, v)
        where jsonb_typeof(v) = 'object' and (v ? 'win' or jsonb_path_exists(v, '$.g[*][*] ? (@ > 0)')))
    + (select count(*) from jsonb_each(case when jsonb_typeof(e.data#>'{bracket,results}') = 'object' then e.data#>'{bracket,results}' else '{}' end) x(k2, v)
        where jsonb_typeof(v) = 'object' and (v ? 'win' or jsonb_path_exists(v, '$.g[*][*] ? (@ > 0)'))) nt,
    (select count(distinct sb.mk) from sb where sb.owner = e.user_id and sb.event_id = e.id and sb.by = 'p') np,
    (select count(distinct sb.mk) from sb where sb.owner = e.user_id and sb.event_id = e.id and sb.by = 'r'
       and sb.mk not in (select s2.mk from sb s2 where s2.owner = e.user_id and s2.event_id = e.id and s2.by = 'p')) nr
  from public.events e
  where coalesce(e.data->>'guestSample','') <> 'true' and coalesce(e.data->>'tkShell','') <> 'true'
    and e.user_id not in (select id from mine)
    and coalesce(e.data->>'createdAt','') ~ '^[0-9]{13}$'
    and to_timestamp((e.data->>'createdAt')::numeric/1000) >= timestamptz '2026-12-30 00:00+09'
),
wks as (select g w from generate_series(0, 11) g)
select jsonb_build_object(
  'today', (select td from today),
  'total', (select count(*) from per where not mine),
  'active7', (select count(*) from per where not mine and 0 = any(coalesce(wk,'{}'))),
  'keep', (select count(*) from per where not mine and 0 = any(coalesce(wk,'{}')) and 1 = any(coalesce(wk,'{}'))),
  'made', (select count(*) from per where not mine and ev > 0),
  'active7m', (select count(*) from per where not mine and ev > 0 and 0 = any(coalesce(wk,'{}'))),
  'keepm', (select count(*) from per where not mine and ev > 0 and 0 = any(coalesce(wk,'{}')) and 1 = any(coalesce(wk,'{}'))),
  'gone', (select count(*) from per, today where not mine and last_day is not null and last_day <= today.td-14),
  'rows', (select jsonb_agg(jsonb_build_object('name',nm,'team',team,'reg',reg,'mine',mine,'days',days,'last',last_day,'d7',d7,'d30',d30,'wk',coalesce(wk,'{}'),'ev',ev,'ev7',ev7,'coach',coach,'m7',m7,'mall',mall) order by mine, last_day desc nulls last, days desc) from per),
  'reg', (select coalesce(jsonb_agg(jsonb_build_array(d, n) order by d), '[]') from (select (u.created_at at time zone 'Asia/Tokyo')::date d, count(*) n from auth.users u where u.id not in (select id from mine) group by 1) x),
  'visits', (select coalesce(jsonb_agg(jsonb_build_array(day, page, src, dev, br, n) order by day), '[]') from public.visit_daily),
  'act', (select coalesce(jsonb_agg(jsonb_build_array(d, n, m) order by d), '[]') from (select a.d, count(distinct a.uid) n, count(distinct a.uid) filter (where a.uid in (select id from mk)) m from a where a.uid not in (select id from mine) group by 1) x),
  'weeks', (select jsonb_agg(jsonb_build_array(w,
      (select count(*) from per where id in (select id from mk) and w = any(coalesce(wk_all,'{}'))),
      (select count(*) from per where id in (select id from mk) and w = any(coalesce(wk_all,'{}')) and (w+1) = any(coalesce(wk_all,'{}')))) order by w) from wks),
  'events', (select coalesce(jsonb_agg(jsonb_build_array(d, k, s) order by d), '[]') from evs),
  'paid', (select count(*) from public.profiles p where p.is_subscribed and p.id not in (select id from mine)),
  'sbStart', '2026-12-30',
  'scoreby', (select coalesce(jsonb_agg(jsonb_build_array(d, k, np, nr, greatest(0, nt - np - nr)) order by d), '[]') from sev where nt > 0 or np > 0 or nr > 0),
  'mins', (select coalesce(jsonb_agg(jsonb_build_array(d, coalesce(mt, 0), ma) order by d), '[]') from (
      select ad.day d, sum(ad.minutes) filter (where ad.user_id in (select id from mk)) mt, sum(ad.minutes) ma
      from public.active_days ad where ad.minutes > 0 and ad.user_id not in (select id from mine) group by 1) x)
) into r;
  return r;
end;
$fn$;
revoke all on function public.admin_usage(text) from public, anon;
grant execute on function public.admin_usage(text) to authenticated;
