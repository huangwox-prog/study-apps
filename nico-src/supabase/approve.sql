-- ============ 顧問・コーチ用コードの参加は、主催が許可してから ============
-- Supabase の「SQL Editor」に全部貼って「Run」を1回押す。何回流しても壊れない。
-- coach.sql・cohost.sql・notify.sql のあとに流す。
-- 流す前: コードを入れた人はすぐ参加できる(今までどおり)。
-- 流したあと: コードを入れると「申請」になり、主催が「許可する」を押すまで練習試合は見られない。

-- ---- 参加の申請(許可を待っている人) ----
create table if not exists public.coach_requests (
  owner    uuid not null references auth.users (id) on delete cascade, -- 主催
  event_id text not null,
  coach    uuid not null references auth.users (id) on delete cascade, -- 申請した人
  at       timestamptz not null default now(),
  primary key (owner, event_id, coach)
);
alter table public.coach_requests enable row level security; -- 方針なし = 下の関数だけを通す

-- ---- コードを入れる: すでに入っていればそのまま、まだなら申請にする ----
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
  if exists (select 1 from public.event_coaches where owner = k.user_id and event_id = k.event_id and coach = uid) then
    return jsonb_build_object('owner', k.user_id, 'event', k.event_id);
  end if;
  -- 申請が多すぎる人(いたずら)を止める: 1人が待っている申請は10件まで
  if (select count(*) from public.coach_requests where coach = uid) >= 10
     and not exists (select 1 from public.coach_requests where owner = k.user_id and event_id = k.event_id and coach = uid) then
    raise exception 'too many requests';
  end if;
  if not exists (select 1 from public.coach_requests where owner = k.user_id and event_id = k.event_id and coach = uid) then
    insert into public.coach_requests (owner, event_id, coach) values (k.user_id, k.event_id, uid);
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (k.user_id, 'request', public.notice_who(uid) || ' が「' || public.notice_event(k.user_id, k.event_id) || '」に顧問・コーチとして参加したいと申請しています', k.user_id, k.event_id);
  end if;
  return jsonb_build_object('owner', k.user_id, 'event', k.event_id, 'pending', true,
    'name', public.notice_event(k.user_id, k.event_id), 'owner_name', public.notice_who(k.user_id));
end;
$$;
revoke all on function public.coach_join(text) from public, anon;
grant execute on function public.coach_join(text) to authenticated;

-- ---- 申請の一覧: 自分に来ている申請(incoming)と、自分が出して待っている申請(outgoing) ----
create or replace function public.coach_requests_get()
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  return jsonb_build_object(
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('event', r.event_id, 'coach', r.coach,
        'who', public.notice_who(r.coach), 'name', public.notice_event(r.owner, r.event_id), 'at', r.at) order by r.at)
      from public.coach_requests r where r.owner = uid), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(jsonb_build_object('owner', r.owner, 'event', r.event_id,
        'who', public.notice_who(r.owner), 'name', public.notice_event(r.owner, r.event_id), 'at', r.at) order by r.at)
      from public.coach_requests r where r.coach = uid), '[]'::jsonb));
end;
$$;
revoke all on function public.coach_requests_get() from public, anon;
grant execute on function public.coach_requests_get() to authenticated;

-- ---- 主催が決める: p_ok = true で許可、false で断る ----
create or replace function public.coach_decide(p_event text, p_coach uuid, p_ok boolean)
returns boolean
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  ev text;
begin
  if uid is null then raise exception 'login required'; end if;
  delete from public.coach_requests where owner = uid and event_id = p_event and coach = p_coach;
  if not found then return false; end if;
  ev := public.notice_event(uid, p_event);
  if p_ok then
    -- event_coaches に入れると、notify.sql の仕組みで主催に「参加しました」が届く
    insert into public.event_coaches (owner, event_id, coach) values (uid, p_event, p_coach) on conflict do nothing;
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (p_coach, 'approved', '「' || ev || '」の主催の ' || public.notice_who(uid) || ' が、参加を許可しました', uid, p_event);
  else
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (p_coach, 'rejected', '「' || ev || '」への参加は、主催の ' || public.notice_who(uid) || ' に断られました', uid, p_event);
  end if;
  return true;
end;
$$;
revoke all on function public.coach_decide(text, uuid, boolean) from public, anon;
grant execute on function public.coach_decide(text, uuid, boolean) to authenticated;

-- ---- 申請した人が取り消す ----
create or replace function public.coach_request_cancel(p_owner uuid, p_event text)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  delete from public.coach_requests where owner = p_owner and event_id = p_event and coach = auth.uid();
end;
$$;
revoke all on function public.coach_request_cancel(uuid, text) from public, anon;
grant execute on function public.coach_request_cancel(uuid, text) to authenticated;
