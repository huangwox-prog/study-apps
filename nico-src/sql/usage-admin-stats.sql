-- 管理画面に分析のグラフを足す(2026-12-29、しだ「全部入れて」)。admin_usage(p_pw) の返す中身を増やすだけ(呼び方・パスワードの確認は同じ)。
-- 足すもの: reg(日ごとの新規登録) / visits(visit_daily の行。人・端末は元から残っていない) / act(日ごとの使った人数と先生の人数) /
--          weeks(週ごとの使った先生と2週続けた先生、12週) / events(大会ごとの作った日・種類・点数が入ったか) / paid(有料の人数、しだの3つを除く)
-- 元に戻すときは usage-admin-stats-rollback.sql(前の admin_usage にもどす)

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
    (select count(*) from public.event_coaches c where c.coach=u.id) coach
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
  'rows', (select jsonb_agg(jsonb_build_object('name',nm,'team',team,'reg',reg,'mine',mine,'days',days,'last',last_day,'d7',d7,'d30',d30,'wk',coalesce(wk,'{}'),'ev',ev,'ev7',ev7,'coach',coach) order by mine, last_day desc nulls last, days desc) from per),
  'reg', (select coalesce(jsonb_agg(jsonb_build_array(d, n) order by d), '[]') from (select (u.created_at at time zone 'Asia/Tokyo')::date d, count(*) n from auth.users u where u.id not in (select id from mine) group by 1) x),
  'visits', (select coalesce(jsonb_agg(jsonb_build_array(day, page, src, dev, br, n) order by day), '[]') from public.visit_daily),
  'act', (select coalesce(jsonb_agg(jsonb_build_array(d, n, m) order by d), '[]') from (select a.d, count(distinct a.uid) n, count(distinct a.uid) filter (where a.uid in (select id from mk)) m from a where a.uid not in (select id from mine) group by 1) x),
  'weeks', (select jsonb_agg(jsonb_build_array(w,
      (select count(*) from per where id in (select id from mk) and w = any(coalesce(wk_all,'{}'))),
      (select count(*) from per where id in (select id from mk) and w = any(coalesce(wk_all,'{}')) and (w+1) = any(coalesce(wk_all,'{}')))) order by w) from wks),
  'events', (select coalesce(jsonb_agg(jsonb_build_array(d, k, s) order by d), '[]') from evs),
  'paid', (select count(*) from public.profiles p where p.is_subscribed and p.id not in (select id from mine))
) into r;
  return r;
end;
$fn$;
revoke all on function public.admin_usage(text) from public, anon;
grant execute on function public.admin_usage(text) to authenticated;
