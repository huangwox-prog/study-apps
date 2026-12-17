-- ============ 大会運営の共同開催 ============
-- 大会(tkShell の付いた入れ物の event)の顧問・コーチは、その大会の実施種目(同じ持ち主で data.taikai.id が同じ event)を全部使える。
-- - 大会に顧問・コーチが入ったら(許可されたら)、実施種目にも同じ人を入れる
-- - 大会に実施種目を追加したら、大会に入っている顧問・コーチをその種目にも入れる
-- - 大会から抜けた・外されたら、実施種目からも外す
-- - お知らせ(参加しました等)は大会の分だけ出す(種目ごとには出さない)
-- coach.sql・cohost.sql・approve.sql・notify.sql のあとに流す。何回流しても壊れない。

-- 実施種目(大会の入れ物ではない種目)か
create or replace function public.taikai_kid(p_owner uuid, p_event text)
returns boolean
language sql stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.user_id = p_owner and e.id = p_event
      and coalesce(e.data -> 'taikai' ->> 'id', '') <> ''
      and coalesce(e.data ->> 'tkShell', 'false') <> 'true'
  );
$$;
revoke all on function public.taikai_kid(uuid, text) from public, anon, authenticated;

-- 大会(入れ物)に入った・抜けたとき、実施種目にも同じように
create or replace function public.taikai_coach_sync()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  r record;
  tid text;
begin
  r := coalesce(new, old);
  select e.data -> 'taikai' ->> 'id' into tid
  from public.events e
  where e.user_id = r.owner and e.id = r.event_id and coalesce(e.data ->> 'tkShell', 'false') = 'true';
  if tid is null or tid = '' then
    return r;
  end if;
  if tg_op = 'INSERT' then
    insert into public.event_coaches (owner, event_id, coach)
    select r.owner, e.id, r.coach
    from public.events e
    where e.user_id = r.owner and e.data -> 'taikai' ->> 'id' = tid and e.id <> r.event_id
    on conflict do nothing;
  else
    delete from public.event_coaches c
    using public.events e
    where c.owner = r.owner and c.coach = r.coach and c.event_id = e.id
      and e.user_id = r.owner and e.data -> 'taikai' ->> 'id' = tid and e.id <> r.event_id;
  end if;
  return r;
end;
$$;
drop trigger if exists taikai_coach_sync on public.event_coaches;
create trigger taikai_coach_sync after insert or delete on public.event_coaches
for each row execute function public.taikai_coach_sync();

-- 実施種目を追加したら、大会の顧問・コーチをその種目にも
create or replace function public.taikai_event_added()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  tid text := new.data -> 'taikai' ->> 'id';
begin
  if tid is null or tid = '' or coalesce(new.data ->> 'tkShell', 'false') = 'true' then
    return new;
  end if;
  insert into public.event_coaches (owner, event_id, coach)
  select new.user_id, new.id, c.coach
  from public.event_coaches c
  join public.events s on s.user_id = c.owner and s.id = c.event_id
  where c.owner = new.user_id and coalesce(s.data ->> 'tkShell', 'false') = 'true' and s.data -> 'taikai' ->> 'id' = tid
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists taikai_event_added on public.events;
create trigger taikai_event_added after insert on public.events
for each row execute function public.taikai_event_added();

-- お知らせは大会の分だけ(実施種目ごとには出さない)
create or replace function public.notices_on_coach()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  ev text;
begin
  if tg_op = 'INSERT' then
    if public.taikai_kid(new.owner, new.event_id) then return new; end if;
    ev := public.notice_event(new.owner, new.event_id);
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (new.owner, 'join', public.notice_who(new.coach) || ' が「' || ev || '」に顧問・コーチとして参加しました', new.owner, new.event_id);
    return new;
  end if;
  if public.taikai_kid(old.owner, old.event_id) then return old; end if;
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
$function$;
