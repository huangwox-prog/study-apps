-- ============ アカウントの設定: チーム・学校名 ============
-- cohost.sql のあとに流す。何回流しても壊れない。

alter table public.profiles add column if not exists team text;

-- ニックネームとチーム・学校名をまとめて変える(profiles は本人が直接書き換えられないので、この関数だけを通る)
create or replace function public.set_profile(p_nick text, p_team text)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nn text := btrim(coalesce(p_nick, ''));
  tm text := btrim(coalesce(p_team, ''));
begin
  if uid is null then raise exception 'login required'; end if;
  if nn = '' or char_length(nn) > 20 then raise exception 'bad nickname'; end if;
  if char_length(tm) > 30 then raise exception 'bad team'; end if;
  insert into public.profiles (id, nickname, team) values (uid, nn, nullif(tm, ''))
  on conflict (id) do update set nickname = excluded.nickname, team = excluded.team;
  return jsonb_build_object('nickname', nn, 'team', nullif(tm, ''));
end;
$$;
revoke all on function public.set_profile(text, text) from public, anon;
grant execute on function public.set_profile(text, text) to authenticated;

-- 参加している先生に、チーム・学校名も出す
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
  return jsonb_build_array((select jsonb_build_object('id', p_owner, 'role', 'owner', 'name', p.nickname, 'team', p.team)
                            from (select 1) x left join public.profiles p on p.id = p_owner))
      || coalesce((select jsonb_agg(jsonb_build_object('id', c.coach, 'role', 'coach', 'name', p.nickname, 'team', p.team) order by c.joined_at)
         from public.event_coaches c left join public.profiles p on p.id = c.coach
         where c.owner = p_owner and c.event_id = p_event), '[]'::jsonb);
end;
$$;
revoke all on function public.event_members(uuid, text) from public, anon;
grant execute on function public.event_members(uuid, text) to authenticated;

-- 先生どうしの連絡にも、チーム・学校名を出す
create or replace function public.chat_get(p_owner uuid, p_event text, p_after bigint default 0)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.chat_member(p_owner, p_event) then raise exception 'not a member'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'id')::bigint) from (
    select jsonb_build_object('id', c.id, 'by', c.author, 'name', p.nickname, 'team', p.team, 'body', c.body, 'at', c.created_at) x
    from public.event_chat c left join public.profiles p on p.id = c.author
    where c.owner = p_owner and c.event_id = p_event and c.id > coalesce(p_after, 0)
    order by c.id desc limit 200) t), '[]'::jsonb);
end;
$$;
revoke all on function public.chat_get(uuid, text, bigint) from public, anon;
grant execute on function public.chat_get(uuid, text, bigint) to authenticated;
