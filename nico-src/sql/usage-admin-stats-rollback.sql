-- usage-admin-stats.sql を元に戻す: admin_usage を、グラフを足す前(12/29 の最初の版)にもどす。ほかは触らない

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
revoke all on function public.admin_usage(text) from public, anon;
grant execute on function public.admin_usage(text) to authenticated;
