-- ============ お知らせ(ベルのマーク) ============
-- 顧問・コーチが参加した・抜けた・外された、顧問・コーチどうしの連絡が来た、をお知らせにためる。
-- team.sql のあとに流す。何回流しても壊れない。

create table if not exists public.notices (
  id         bigserial primary key,
  user_id    uuid not null references auth.users (id) on delete cascade, -- だれへのお知らせか
  kind       text not null,             -- join / leave / removed / chat
  body       text not null,
  owner      uuid,                      -- どの練習試合か(主催の人)
  event_id   text,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists notices_user on public.notices (user_id, id desc);
alter table public.notices enable row level security; -- 表には直接さわらせず、下の関数だけを通す

-- 名前(ニックネーム・チーム名)と練習試合の名前
create or replace function public.notice_who(p uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(pr.nickname, ''), '名前なし') || coalesce('(' || nullif(pr.team, '') || ')', '')
  from (select 1) x left join public.profiles pr on pr.id = p;
$$;
create or replace function public.notice_event(p_owner uuid, p_event text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select data->>'name' from public.events where user_id = p_owner and id = p_event), '練習試合');
$$;
revoke all on function public.notice_who(uuid) from public, anon, authenticated;
revoke all on function public.notice_event(uuid, text) from public, anon, authenticated;

-- 参加した・抜けた・外された
create or replace function public.notices_on_coach()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ev text;
begin
  if tg_op = 'INSERT' then
    ev := public.notice_event(new.owner, new.event_id);
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (new.owner, 'join', public.notice_who(new.coach) || ' が「' || ev || '」に顧問・コーチとして参加しました', new.owner, new.event_id);
    return new;
  end if;
  ev := public.notice_event(old.owner, old.event_id);
  if auth.uid() = old.coach then
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (old.owner, 'leave', public.notice_who(old.coach) || ' が「' || ev || '」から抜けました', old.owner, old.event_id);
  else
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (old.coach, 'removed', '「' || ev || '」の主催の ' || public.notice_who(old.owner) || ' が、あなたを外しました', old.owner, old.event_id);
  end if;
  return old;
end;
$$;
drop trigger if exists notices_on_coach on public.event_coaches;
create trigger notices_on_coach after insert or delete on public.event_coaches
  for each row execute function public.notices_on_coach();

-- 顧問・コーチどうしの連絡が来た(書いた本人以外の、主催と顧問・コーチ全員へ)
create or replace function public.notices_on_chat()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ev text := public.notice_event(new.owner, new.event_id);
  msg text := public.notice_who(new.author) || ' から連絡(「' || ev || '」): ' || left(new.body, 40) || case when char_length(new.body) > 40 then '…' else '' end;
begin
  insert into public.notices (user_id, kind, body, owner, event_id)
  select u, 'chat', msg, new.owner, new.event_id
  from (select new.owner as u union select coach from public.event_coaches where owner = new.owner and event_id = new.event_id) m
  where u <> new.author;
  return new;
end;
$$;
drop trigger if exists notices_on_chat on public.event_chat;
create trigger notices_on_chat after insert on public.event_chat
  for each row execute function public.notices_on_chat();

-- 自分へのお知らせ(新しい順に50件)
create or replace function public.notices_get()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'body', body, 'owner', owner, 'event', event_id, 'at', created_at, 'read', read_at is not null) order by id desc)
    from (select * from public.notices where user_id = auth.uid() order by id desc limit 50) t), '[]'::jsonb);
end;
$$;
-- ぜんぶ読んだことにする
create or replace function public.notices_read()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  update public.notices set read_at = now() where user_id = auth.uid() and read_at is null;
  delete from public.notices where user_id = auth.uid() and id < (select coalesce(min(id), 0) from (select id from public.notices where user_id = auth.uid() order by id desc limit 200) k);
end;
$$;
revoke all on function public.notices_get() from public, anon;
revoke all on function public.notices_read() from public, anon;
grant execute on function public.notices_get() to authenticated;
grant execute on function public.notices_read() to authenticated;
