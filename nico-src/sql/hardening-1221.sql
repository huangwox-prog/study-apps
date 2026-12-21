-- 2026-12-21 ハッキング対策(しだOK済み)
-- 1) 選手用コード・閲覧用コード(shares)は、試合の日(events.data.date)から30日(1か月)たつと使えない(12/21 に7日→30日)。
--    日付を変える(今日にする)と、また使える。日付がない試合は今までどおり。
-- 2) 8けたのコード(選手用・顧問コーチ用)は、暗号用の乱数(gen_random_bytes)で作る。random() は先が読めることがあるため
-- 3) anon・authenticated から、表の TRUNCATE・TRIGGER・REFERENCES の権限を外す(REST からは使わない。念のため)

create or replace function public.code8()
returns text
language sql
volatile
set search_path = ''
as $$
  select lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 100000000)::text, 8, '0')
$$;
revoke all on function public.code8() from public, anon, authenticated;

-- 選手用コードの期限(試合の日から何日まで使えるか)
create or replace function public.share_alive(p_user uuid, p_event text)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select coalesce((
    select case when e.data->>'date' ~ '^\d{4}-\d{2}-\d{2}$'
                then (e.data->>'date')::date >= (now() at time zone 'Asia/Tokyo')::date - 30
                else true end
    from public.events e where e.user_id = p_user and e.id = p_event), false)
$$;
revoke all on function public.share_alive(uuid, text) from public, anon, authenticated;

create or replace function public.share_find(p_code text)
returns public.shares
language plpgsql
security definer set search_path = ''
as $$
declare
  s public.shares;
  me text := public.share_ip();
begin
  delete from public.share_tries where at < now() - interval '1 day';
  if (select count(*) from public.share_tries where ip = me and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too many tries';
  end if;
  if p_code ~ '^[0-9]{8}$' then
    select * into s from public.shares where code = p_code and enabled;
  end if;
  -- 試合の日から30日たったコードは、無いのと同じ(当てずっぽうで当たる先を減らす)
  if s.code is not null and not public.share_alive(s.user_id, s.event_id) then
    s := null;
  end if;
  if s.code is null then
    insert into public.share_tries (ip) values (me);
  end if;
  return s;
end;
$$;
revoke all on function public.share_find(text) from public, anon, authenticated;

create or replace function public.share_create(p_event text)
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
  perform public.code_make_check(uid);
  delete from public.shares where user_id = uid and event_id = p_event;
  loop
    c := public.code8();
    exit when not exists (select 1 from public.shares where code = c)
          and not exists (select 1 from public.coach_codes where code = c);
  end loop;
  insert into public.shares (code, user_id, event_id) values (c, uid, p_event);
  return c;
end;
$$;
revoke all on function public.share_create(text) from public, anon;
grant execute on function public.share_create(text) to authenticated;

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
  perform public.code_make_check(uid);
  delete from public.coach_codes where user_id = uid and event_id = p_event;
  loop
    c := public.code8();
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
    c := public.code8();
    exit when not exists (select 1 from public.shares where code = c)
          and not exists (select 1 from public.coach_codes where code = c);
  end loop;
  insert into public.shares (code, user_id, event_id) values (c, p_owner, p_event);
  return c;
end;
$$;
revoke all on function public.coach_share_code(uuid, text) from public, anon, authenticated;

-- 3) 使わない表の権限を外す(これから作る表にも付けない)
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;
