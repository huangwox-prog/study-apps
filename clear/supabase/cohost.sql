-- ============ 共同開催(顧問・コーチも主催と同じように使う)とニックネーム ============
-- Supabase の「SQL Editor」に全部貼って「Run」を1回押す。何回流しても壊れない。coach.sql のあとに流す。

-- ---- ニックネーム(必須。1〜20文字) ----
alter table public.profiles add column if not exists nickname text;

-- 登録のときに入れたニックネームを profiles に写す
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  nn text := left(btrim(coalesce(new.raw_user_meta_data->>'nickname', '')), 20);
begin
  insert into public.profiles (id, email, nickname) values (new.id, new.email, nullif(nn, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 自分のニックネームを決める・変える(profiles は本人が直接書き換えられないので、この関数だけを通る)
create or replace function public.set_nickname(p_name text)
returns text
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nn text := btrim(coalesce(p_name, ''));
begin
  if uid is null then raise exception 'login required'; end if;
  if nn = '' or char_length(nn) > 20 then raise exception 'bad nickname'; end if;
  insert into public.profiles (id, nickname) values (uid, nn)
  on conflict (id) do update set nickname = excluded.nickname;
  return nn;
end;
$$;
revoke all on function public.set_nickname(text) from public, anon;
grant execute on function public.set_nickname(text) to authenticated;

-- ---- 版番号(だれかが保存するたびに1つ増える。同時に変えたことに気づくため) ----
alter table public.events add column if not exists rev bigint not null default 0;

create or replace function public.events_bump()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id or new.id is distinct from old.id then
    raise exception 'cannot move event';
  end if;
  new.rev := old.rev + 1;
  return new;
end;
$$;
drop trigger if exists events_bump on public.events;
create trigger events_bump before update on public.events
  for each row execute function public.events_bump();

-- ---- 顧問・コーチは、入った練習試合を読んで書き換えられる(作る・消すのは主催だけ) ----
drop policy if exists "events coach read" on public.events;
create policy "events coach read" on public.events
  for select to authenticated
  using (exists (select 1 from public.event_coaches c
                 where c.owner = events.user_id and c.event_id = events.id and c.coach = (select auth.uid())));
drop policy if exists "events coach write" on public.events;
create policy "events coach write" on public.events
  for update to authenticated
  using (exists (select 1 from public.event_coaches c
                 where c.owner = events.user_id and c.event_id = events.id and c.coach = (select auth.uid())))
  with check (exists (select 1 from public.event_coaches c
                 where c.owner = events.user_id and c.event_id = events.id and c.coach = (select auth.uid())));

-- ---- 参加している人(主催と顧問・コーチ)。主催か、入っている人だけが見られる ----
create or replace function public.event_members(p_owner uuid, p_event text)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  if uid <> p_owner and not exists (select 1 from public.event_coaches where owner = p_owner and event_id = p_event and coach = uid) then
    raise exception 'not a member';
  end if;
  return jsonb_build_array(jsonb_build_object('id', p_owner, 'role', 'owner',
           'name', (select nickname from public.profiles where id = p_owner)))
      || coalesce((select jsonb_agg(jsonb_build_object('id', c.coach, 'role', 'coach',
           'name', (select nickname from public.profiles where id = c.coach)) order by c.joined_at)
         from public.event_coaches c where c.owner = p_owner and c.event_id = p_event), '[]'::jsonb);
end;
$$;
revoke all on function public.event_members(uuid, text) from public, anon;
grant execute on function public.event_members(uuid, text) to authenticated;

-- ---- 入っている練習試合の一覧に、主催のニックネームを足す ----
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
      'owner_name', (select nickname from public.profiles where id = r.owner),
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

-- ============ 先生どうしの連絡(その練習試合の主催と顧問・コーチだけが読める・書ける) ============
create table if not exists public.event_chat (
  id         bigserial primary key,
  owner      uuid not null references auth.users (id) on delete cascade,
  event_id   text not null,
  author     uuid not null references auth.users (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists event_chat_ev on public.event_chat (owner, event_id, id);
alter table public.event_chat enable row level security; -- 表には直接さわらせず、下の関数だけを通す

create or replace function public.chat_member(p_owner uuid, p_event text)
returns boolean
language sql stable
security definer set search_path = ''
as $$
  select auth.uid() is not null and (auth.uid() = p_owner
    or exists (select 1 from public.event_coaches where owner = p_owner and event_id = p_event and coach = auth.uid()));
$$;
revoke all on function public.chat_member(uuid, text) from public, anon, authenticated;

-- p_after より新しい書きこみ(最大200件)。名前はその時のニックネーム
create or replace function public.chat_get(p_owner uuid, p_event text, p_after bigint default 0)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.chat_member(p_owner, p_event) then raise exception 'not a member'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', c.id, 'by', c.author, 'name', p.nickname, 'body', c.body, 'at', c.created_at) x
    from public.event_chat c left join public.profiles p on p.id = c.author
    where c.owner = p_owner and c.event_id = p_event and c.id > coalesce(p_after, 0)
    order by c.id desc limit 200) t), '[]'::jsonb);
end;
$$;
revoke all on function public.chat_get(uuid, text, bigint) from public, anon;
grant execute on function public.chat_get(uuid, text, bigint) to authenticated;

create or replace function public.chat_post(p_owner uuid, p_event text, p_body text)
returns bigint
language plpgsql
security definer set search_path = ''
as $$
declare
  b text := btrim(coalesce(p_body, ''));
  n bigint;
begin
  if not public.chat_member(p_owner, p_event) then raise exception 'not a member'; end if;
  if b = '' or char_length(b) > 300 then raise exception 'bad body'; end if;
  if (select count(*) from public.event_chat where author = auth.uid() and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many';
  end if;
  insert into public.event_chat (owner, event_id, author, body) values (p_owner, p_event, auth.uid(), b) returning id into n;
  return n;
end;
$$;
revoke all on function public.chat_post(uuid, text, text) from public, anon;
grant execute on function public.chat_post(uuid, text, text) to authenticated;
