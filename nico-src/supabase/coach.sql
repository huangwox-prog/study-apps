-- ============ コーチ用コード(ほかの学校の先生が、主催の練習試合に入る) ============
-- 主催の先生が「コーチ用コード」(8桁)を作る。ほかの学校の先生が自分のアカウントでログインしてコードを入れると、
-- その練習試合が自分のはじめの画面に出る。できること:
--   ・自分のマイ選手を、その練習試合に入れる(coach_add_players)
--   ・成績(各選手の強さ)を見る、点数・コート・試合中を入れる(選手用コードと同じ関数 share_* を使う)
-- 対戦を組む・選手を消す・設定を変えるのは、主催の先生だけ(表には直接さわれず、下の関数だけを通る)

create table if not exists public.coach_codes (
  code       text primary key check (code ~ '^[0-9]{8}$'),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_id   text not null,
  created_at timestamptz not null default now(),
  unique (user_id, event_id)
);
alter table public.coach_codes enable row level security;
grant select, delete on public.coach_codes to authenticated;
drop policy if exists "coach_codes own" on public.coach_codes;
create policy "coach_codes own" on public.coach_codes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- だれが、どの練習試合にコーチとして入っているか
create table if not exists public.event_coaches (
  owner     uuid not null references auth.users (id) on delete cascade,
  event_id  text not null,
  coach     uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (owner, event_id, coach)
);
alter table public.event_coaches enable row level security;
grant select, delete on public.event_coaches to authenticated;
drop policy if exists "event_coaches see" on public.event_coaches;
create policy "event_coaches see" on public.event_coaches
  for select to authenticated
  using ((select auth.uid()) = coach or (select auth.uid()) = owner);
drop policy if exists "event_coaches leave" on public.event_coaches;
create policy "event_coaches leave" on public.event_coaches
  for delete to authenticated
  using ((select auth.uid()) = coach or (select auth.uid()) = owner);

-- コーチ用コードを作る(作り直すと、前のコードでは新しく入れない。もう入っているコーチはそのまま)。主催だけ
create or replace function public.coach_create(p_event text)
returns text
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c text;
begin
  if uid is null then raise exception 'login required'; end if;
  if not exists (select 1 from public.events where user_id = uid and id = p_event) then
    raise exception 'event not found';
  end if;
  delete from public.coach_codes where user_id = uid and event_id = p_event;
  loop
    c := lpad(floor(random() * 100000000)::int::text, 8, '0');
    exit when not exists (select 1 from public.coach_codes where code = c)
          and not exists (select 1 from public.shares where code = c);
  end loop;
  insert into public.coach_codes (code, user_id, event_id) values (c, uid, p_event);
  return c;
end;
$$;
revoke all on function public.coach_create(text) from public, anon;
grant execute on function public.coach_create(text) to authenticated;

-- 選手用コード(なければ作る)。止めているときは null
create or replace function public.coach_share_code(p_owner uuid, p_event text)
returns text
language plpgsql
security definer set search_path = ''
as $$
declare
  s public.shares;
  c text;
begin
  select * into s from public.shares where user_id = p_owner and event_id = p_event;
  if s.code is not null then
    return case when s.enabled then s.code else null end;
  end if;
  loop
    c := lpad(floor(random() * 100000000)::int::text, 8, '0');
    exit when not exists (select 1 from public.shares where code = c)
          and not exists (select 1 from public.coach_codes where code = c);
  end loop;
  insert into public.shares (code, user_id, event_id) values (c, p_owner, p_event);
  return c;
end;
$$;
revoke all on function public.coach_share_code(uuid, text) from public, anon, authenticated;

-- コーチ用コードで入る。まちがいが続くと止める(選手用コードと同じ数え方)
create or replace function public.coach_join(p_code text)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  k public.coach_codes;
  me text := public.share_ip();
begin
  if uid is null then raise exception 'login required'; end if;
  delete from public.share_tries where at < now() - interval '1 day';
  if (select count(*) from public.share_tries where ip = me and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too many tries';
  end if;
  if p_code ~ '^[0-9]{8}$' then
    select * into k from public.coach_codes where code = p_code;
  end if;
  if k.code is null then
    insert into public.share_tries (ip) values (me);
    return null;
  end if;
  if k.user_id = uid then raise exception 'own event'; end if;
  insert into public.event_coaches (owner, event_id, coach) values (k.user_id, k.event_id, uid)
    on conflict do nothing;
  return jsonb_build_object('owner', k.user_id, 'event', k.event_id);
end;
$$;
revoke all on function public.coach_join(text) from public, anon;
grant execute on function public.coach_join(text) to authenticated;

-- コーチとして入っている練習試合の一覧(名前・日付・選手用コード・自分が入れた選手)
create or replace function public.coach_events()
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  out jsonb := '[]'::jsonb;
  r record;
  d jsonb;
begin
  if uid is null then raise exception 'login required'; end if;
  for r in select owner, event_id, joined_at from public.event_coaches where coach = uid order by joined_at desc loop
    select data into d from public.events where user_id = r.owner and id = r.event_id;
    if d is null or d->>'mode' is distinct from 'practice' then continue; end if;
    out := out || jsonb_build_array(jsonb_build_object(
      'owner', r.owner,
      'event', r.event_id,
      'name', d->'name',
      'date', d->'date',
      'share', public.coach_share_code(r.owner, r.event_id),
      'mine', coalesce((select jsonb_agg(p->'rid') from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p
                         where p->>'by' = uid::text and p ? 'rid'), '[]'::jsonb)
    ));
  end loop;
  return out;
end;
$$;
revoke all on function public.coach_events() from public, anon;
grant execute on function public.coach_events() to authenticated;

-- 自分のマイ選手を入れる。名前・学校・ランク・学年だけ。同じ名前・同じ学校の人、同じマイ選手はとばす。入れた人数を返す
create or replace function public.coach_add_players(p_owner uuid, p_event text, p_players jsonb)
returns int
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  d jsonb;
  x jsonb;
  nm text;
  sc text;
  n int := 0;
begin
  if uid is null then raise exception 'login required'; end if;
  if not exists (select 1 from public.event_coaches where owner = p_owner and event_id = p_event and coach = uid) then
    raise exception 'not a coach';
  end if;
  if jsonb_typeof(p_players) is distinct from 'array' or jsonb_array_length(p_players) > 200 then
    raise exception 'bad players';
  end if;
  select data into d from public.events where user_id = p_owner and id = p_event for update;
  if d is null or d->>'mode' is distinct from 'practice' then raise exception 'event not found'; end if;
  for x in select * from jsonb_array_elements(p_players) loop
    nm := btrim(coalesce(x->>'name', ''));
    sc := btrim(coalesce(x->>'school', ''));
    if nm = '' or length(nm) > 30 or length(sc) > 30 then continue; end if;
    if exists (select 1 from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p
               where (p->>'name' = nm and coalesce(p->>'school', '') = sc)
                  or (p->>'by' = uid::text and p->>'rid' = x->>'rid')) then
      continue;
    end if;
    d := jsonb_set(d, '{players}', coalesce(d->'players', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'id', 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
      'rid', left(coalesce(x->>'rid', ''), 40),
      'by', uid::text,
      'name', nm,
      'school', sc,
      'level', case when x->>'level' ~ '^[1-5]$' then (x->>'level')::int else 3 end,
      'grade', case when x->>'grade' ~ '^[0-6]$' then (x->>'grade')::int else 0 end,
      'pref', '',
      'block', '',
      'single', false
    )));
    n := n + 1;
  end loop;
  if n > 0 then
    d := jsonb_set(d, '{updatedAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint));
    update public.events set data = d, updated_at = now() where user_id = p_owner and id = p_event;
  end if;
  return n;
end;
$$;
revoke all on function public.coach_add_players(uuid, text, jsonb) from public, anon;
grant execute on function public.coach_add_players(uuid, text, jsonb) to authenticated;
