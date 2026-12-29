-- 先生ごとの使われ方を見る管理画面(2026-12-29)。しだのOKのあとで入れる。元に戻すときは usage-admin-rollback.sql
-- 1. active_days: ログインした人が顧問・コーチの画面を開いた日を「人と日」だけ1行で残す(何回開いても1日1行)。
--    選手用コード・審判・Web申込の画面では記録しない(選手は人ごとに数えない方針のまま。visit_daily も今のまま)。
--    画面からは読めない・書けない(ポリシーなし)。書くのは touch_active() だけ。400日より前の行はときどき消す
-- 2. admin_usage(): しだのアカウント3つ(しだ・シダサブ・テスト用しだ)からだけ呼べる。ほかの人が呼ぶとエラー。
--    使った日は active_days に、前からあるもの(大会の保存の時刻・ログインの続きの記録・コーチとして入った日)を足して数える

create table if not exists public.active_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null,
  primary key (user_id, day)
);
alter table public.active_days enable row level security;
revoke all on table public.active_days from anon, authenticated;

create or replace function public.touch_active()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  u uuid := auth.uid();
  d date := (now() at time zone 'Asia/Tokyo')::date;
begin
  if u is null then return; end if;
  insert into public.active_days (user_id, day) values (u, d) on conflict do nothing;
  if random() < 0.005 then
    delete from public.active_days where day < d - 400;
  end if;
end;
$$;
revoke all on function public.touch_active() from public, anon;
grant execute on function public.touch_active() to authenticated;

create or replace function public.admin_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $fn$
declare
  r jsonb;
begin
  if auth.uid() is null or auth.uid() not in ('21dcfb26-f9ba-49d4-9eba-6362af6c3d9b'::uuid, 'a81a0811-b3fe-40d5-9cee-2b5ae4a8e8a6'::uuid, '93fad920-d9c0-4ad7-b36b-65c321292371'::uuid) then
    raise exception 'not allowed' using errcode = '42501';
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
    (select count(*) from public.events e where e.user_id=u.id and coalesce(e.data->>'guestSample','') <> 'true') ev,
    (select count(*) from public.events e, today where e.user_id=u.id and coalesce(e.data->>'guestSample','') <> 'true' and (e.updated_at at time zone 'Asia/Tokyo')::date > today.td-7) ev7,
    (select count(*) from public.event_coaches c where c.coach=u.id) coach
  from auth.users u left join public.profiles p on p.id=u.id
)
select jsonb_build_object(
  'today', (select td from today),
  'total', (select count(*) from per where not mine),
  'active7', (select count(*) from per where not mine and 0 = any(coalesce(wk,'{}'))),
  'keep', (select count(*) from per where not mine and 0 = any(coalesce(wk,'{}')) and 1 = any(coalesce(wk,'{}'))),
  'made', (select count(*) from per where not mine and ev > 0),
  'active7m', (select count(*) from per where not mine and ev > 0 and 0 = any(coalesce(wk,'{}'))),
  'keepm', (select count(*) from per where not mine and ev > 0 and 0 = any(coalesce(wk,'{}')) and 1 = any(coalesce(wk,'{}'))),
  'gone', (select count(*) from per, today where not mine and last_day is not null and last_day <= today.td-14),
  'rows', (select jsonb_agg(jsonb_build_object('name',nm,'team',team,'reg',reg,'mine',mine,'days',days,'last',last_day,'d7',d7,'d30',d30,'wk',coalesce(wk,'{}'),'ev',ev,'ev7',ev7,'coach',coach) order by mine, last_day desc nulls last, days desc) from per)
) into r;
  return r;
end;
$fn$;
revoke all on function public.admin_usage() from public, anon;
grant execute on function public.admin_usage() to authenticated;
