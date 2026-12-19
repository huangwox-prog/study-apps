-- Web申込 と 団体戦のオーダー(封筒方式)
-- どちらもログインなし(コードを持っている人)で使う。中身はサーバーの関数だけを通る

/* ---------- 共通: コード(12文字)とコードの間違いの回数制限 ---------- */
create or replace function public.code12()
returns text language sql volatile set search_path to '' as $$
  select substr(translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', 'xyz'), 1, 12);
$$;
revoke all on function public.code12() from public, anon, authenticated;

create or replace function public.code_try_check(p_ok boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare me text := public.share_ip();
begin
  delete from public.share_tries where at < now() - interval '1 day';
  if (select count(*) from public.share_tries where ip = me and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too many tries';
  end if;
  if not p_ok then insert into public.share_tries (ip) values (me); end if;
end; $$;
revoke all on function public.code_try_check(boolean) from public, anon, authenticated;

/* ================= Web申込 ================= */
create table if not exists public.entry_forms (
  code text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  taikai_id text not null,
  enabled boolean not null default true,
  deadline timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, taikai_id)
);
alter table public.entry_forms enable row level security;
revoke all on public.entry_forms from anon, authenticated;
grant select on public.entry_forms to authenticated;
create policy entry_forms_own on public.entry_forms for select to authenticated using (user_id = auth.uid());

create table if not exists public.entry_subs (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  taikai_id text not null,
  school text not null,
  person text not null,
  email text not null,
  note text not null default '',
  body jsonb not null,
  done boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists entry_subs_owner on public.entry_subs (user_id, taikai_id, at desc);
alter table public.entry_subs enable row level security;
revoke all on public.entry_subs from anon, authenticated;
grant select on public.entry_subs to authenticated;
create policy entry_subs_own on public.entry_subs for select to authenticated using (user_id = auth.uid());

create table if not exists public.entry_tries (ip text not null, at timestamptz not null default now());
alter table public.entry_tries enable row level security;
revoke all on public.entry_tries from anon, authenticated;

-- 主催者: 申込のURLを作る(あればそれを返す。p_new で作り直し)。締め切りも入れ直せる
create or replace function public.entry_create(p_shell text, p_deadline timestamptz default null, p_new boolean default false)
returns text language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); tid text; c text;
begin
  if uid is null then raise exception 'login required'; end if;
  select data->'taikai'->>'id' into tid from public.events where user_id = uid and id = p_shell and data->>'tkShell' = 'true';
  if tid is null then raise exception 'event not found'; end if;
  if not p_new then
    update public.entry_forms set deadline = p_deadline, enabled = true where user_id = uid and taikai_id = tid returning code into c;
    if c is not null then return c; end if;
  end if;
  perform public.code_make_check(uid);
  delete from public.entry_forms where user_id = uid and taikai_id = tid;
  loop
    c := public.code12();
    exit when not exists (select 1 from public.entry_forms where code = c);
  end loop;
  insert into public.entry_forms (code, user_id, taikai_id, deadline) values (c, uid, tid, p_deadline);
  return c;
end; $$;

-- 主催者: 受け付けを止める・また始める
create or replace function public.entry_enable(p_shell text, p_on boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); tid text;
begin
  if uid is null then raise exception 'login required'; end if;
  select data->'taikai'->>'id' into tid from public.events where user_id = uid and id = p_shell and data->>'tkShell' = 'true';
  if tid is null then raise exception 'event not found'; end if;
  update public.entry_forms set enabled = p_on where user_id = uid and taikai_id = tid;
end; $$;

-- 主催者: 「名簿に入れた」の印
create or replace function public.entry_mark(p_id bigint, p_done boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  update public.entry_subs set done = p_done where id = p_id and user_id = auth.uid();
end; $$;

-- 申し込む先生: 大会の名前と種目
create or replace function public.entry_get(p_code text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare f public.entry_forms; sh jsonb;
begin
  if p_code ~ '^[A-Za-z0-9]{12}$' then select * into f from public.entry_forms where code = p_code; end if;
  perform public.code_try_check(f.code is not null);
  if f.code is null then return null; end if;
  select data into sh from public.events where user_id = f.user_id and data->>'tkShell' = 'true' and data->'taikai'->>'id' = f.taikai_id limit 1;
  if sh is null then return null; end if;
  return jsonb_build_object(
    'name', sh->'taikai'->'name', 'venue', sh->'taikai'->'venue', 'date', sh->'date',
    'deadline', f.deadline, 'open', f.enabled and (f.deadline is null or f.deadline > now()),
    'kids', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', e.id, 'cat', e.data->'cat', 'type', e.data->'type', 'teamFmt', e.data->'teamFmt'))
                              order by coalesce((e.data->>'catOrder')::numeric, 0))
                      from public.events e
                      where e.user_id = f.user_id and e.data->'taikai'->>'id' = f.taikai_id and coalesce(e.data->>'tkShell', 'false') <> 'true'
                        and e.data->>'stage' is null and e.data->>'fromLeague' is null), '[]'::jsonb));
end; $$;

-- 申し込む先生: 送る。p_body = [{ "kid": 種目のid, "rows": [["名前"] | ["名前","ペアの名前"] ...] }]
create or replace function public.entry_submit(p_code text, p_school text, p_person text, p_email text, p_note text, p_body jsonb)
returns bigint language plpgsql security definer set search_path to '' as $$
declare f public.entry_forms; me text := public.share_ip(); x jsonb; r jsonb; n int := 0; nid bigint; s text;
begin
  if p_code ~ '^[A-Za-z0-9]{12}$' then select * into f from public.entry_forms where code = p_code; end if;
  perform public.code_try_check(f.code is not null);
  if f.code is null then raise exception 'not found'; end if;
  if not f.enabled or (f.deadline is not null and f.deadline <= now()) then raise exception 'closed'; end if;
  delete from public.entry_tries where at < now() - interval '1 day';
  if (select count(*) from public.entry_tries where ip = me and at > now() - interval '10 minutes') >= 10
     or (select count(*) from public.entry_tries where ip = me) >= 60 then
    raise exception 'too many';
  end if;
  if (select count(*) from public.entry_subs where user_id = f.user_id and taikai_id = f.taikai_id) >= 500 then raise exception 'too many'; end if;
  p_school := btrim(coalesce(p_school, '')); p_person := btrim(coalesce(p_person, '')); p_email := btrim(coalesce(p_email, '')); p_note := btrim(coalesce(p_note, ''));
  if p_school = '' or length(p_school) > 40 or p_person = '' or length(p_person) > 30
     or length(p_email) > 100 or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_note) > 500 then
    raise exception 'bad input';
  end if;
  if jsonb_typeof(p_body) <> 'array' or jsonb_array_length(p_body) < 1 or jsonb_array_length(p_body) > 20 then raise exception 'bad input'; end if;
  for x in select * from jsonb_array_elements(p_body) loop
    if jsonb_typeof(x->'rows') <> 'array' or jsonb_array_length(x->'rows') > 60
       or not exists (select 1 from public.events e where e.user_id = f.user_id and e.id = x->>'kid' and e.data->'taikai'->>'id' = f.taikai_id) then
      raise exception 'bad input';
    end if;
    for r in select * from jsonb_array_elements(x->'rows') loop
      if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) < 1 or jsonb_array_length(r) > 2 then raise exception 'bad input'; end if;
      for s in select jsonb_array_elements_text(r) loop
        if btrim(s) = '' or length(s) > 30 then raise exception 'bad input'; end if;
        n := n + 1;
      end loop;
    end loop;
  end loop;
  if n < 1 or n > 400 then raise exception 'bad input'; end if;
  insert into public.entry_tries (ip) values (me);
  insert into public.entry_subs (user_id, taikai_id, school, person, email, note, body)
    values (f.user_id, f.taikai_id, p_school, p_person, p_email, p_note, p_body) returning id into nid;
  return nid;
end; $$;

/* ================= 団体戦のオーダー(封筒方式) ================= */
create table if not exists public.order_codes (
  code text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null,
  team_id text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, event_id, team_id)
);
alter table public.order_codes enable row level security;
revoke all on public.order_codes from anon, authenticated;
grant select on public.order_codes to authenticated;
create policy order_codes_own on public.order_codes for select to authenticated using (user_id = auth.uid());

create table if not exists public.order_subs (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null,
  tie_key text not null,
  team_id text not null,
  lineup jsonb not null,
  at timestamptz not null default now(),
  primary key (user_id, event_id, tie_key, team_id)
);
alter table public.order_subs enable row level security;
revoke all on public.order_subs from anon, authenticated;
grant select on public.order_subs to authenticated;
create policy order_subs_own on public.order_subs for select to authenticated using (user_id = auth.uid());

-- 団体戦の形 → 試合の種類(D=ダブルス S=シングルス)。core.js の TEAM_FMT と同じ順
create or replace function public.team_kinds(p_fmt text)
returns text language sql immutable set search_path to '' as $$
  select case p_fmt when '2d3s' then 'DDSSS' when '2d1s' then 'DSD' when '1d2sb' then 'SDS' when '3s2d' then 'SDSDS' when '5mix' then 'DDSSD' else 'DSS' end;
$$;

-- 主催者: チームごとの監督用コード(なければ作る。p_new で全部作り直し)。返すのは { チームid: コード }
create or replace function public.order_create(p_event text, p_teams text[], p_new boolean default false)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); t text; c text; out jsonb := '{}'::jsonb; made boolean := false;
begin
  if uid is null then raise exception 'login required'; end if;
  if not exists (select 1 from public.events where user_id = uid and id = p_event and data->>'type' = 'team' and data->'taikai' is not null) then
    raise exception 'event not found';
  end if;
  if p_teams is null or array_length(p_teams, 1) is null or array_length(p_teams, 1) > 64 then raise exception 'bad input'; end if;
  if p_new then delete from public.order_codes where user_id = uid and event_id = p_event; end if;
  foreach t in array p_teams loop
    if t !~ '^T_.{1,40}$' then raise exception 'bad input'; end if;
    select code into c from public.order_codes where user_id = uid and event_id = p_event and team_id = t;
    if c is null then
      if not made then perform public.code_make_check(uid); made := true; end if;
      loop
        c := public.code12();
        exit when not exists (select 1 from public.order_codes where code = c);
      end loop;
      insert into public.order_codes (code, user_id, event_id, team_id) values (c, uid, p_event, t);
    end if;
    out := out || jsonb_build_object(t, c);
  end loop;
  return out;
end; $$;

-- 監督: 自分のチームの対戦と、出したオーダー。相手のオーダーは、両方そろった対戦だけ返す
create or replace function public.order_get(p_code text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare o public.order_codes; d jsonb; sc text;
begin
  if p_code ~ '^[A-Za-z0-9]{12}$' then select * into o from public.order_codes where code = p_code and enabled; end if;
  perform public.code_try_check(o.code is not null);
  if o.code is null then return null; end if;
  select data into d from public.events where user_id = o.user_id and id = o.event_id;
  if d is null then return null; end if;
  sc := substr(o.team_id, 3);
  return jsonb_strip_nulls(jsonb_build_object(
    'id', o.event_id, 'team', o.team_id, 'taikai', d->'taikai'->'name', 'cat', d->'cat', 'name', d->'name',
    'mode', d->'mode', 'type', d->'type', 'teamFmt', d->'teamFmt', 'teamOrd', d->'teamOrd', 'subGames', d->'subGames', 'points', d->'points', 'games', d->'games', 'noDeuce', d->'noDeuce',
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p->'id', 'name', p->'name', 'school', p->'school'))
                         from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p), '[]'::jsonb),
    'leagues', coalesce(d->'leagues', '[]'::jsonb),
    'results', coalesce(d->'results', '{}'::jsonb),
    'bracket', case when d->'bracket' is null or d->'bracket' = 'null'::jsonb then null
                    else jsonb_build_object('slots', d->'bracket'->'slots', 'results', d->'bracket'->'results', 'seeds', d->'bracket'->'seeds') end,
    'mine', coalesce((select jsonb_object_agg(s.tie_key, s.lineup) from public.order_subs s
                      where s.user_id = o.user_id and s.event_id = o.event_id and s.team_id = o.team_id), '{}'::jsonb),
    'theirs', coalesce((select jsonb_object_agg(s.tie_key, s.lineup) from public.order_subs s
                        where s.user_id = o.user_id and s.event_id = o.event_id and s.team_id <> o.team_id
                          and exists (select 1 from public.order_subs m where m.user_id = o.user_id and m.event_id = o.event_id and m.tie_key = s.tie_key and m.team_id = o.team_id)
                          and (split_part(s.tie_key, '__', 1) = o.team_id or split_part(s.tie_key, '__', 2) = o.team_id)), '{}'::jsonb),
    'started', coalesce((select jsonb_agg(k) from jsonb_object_keys(coalesce(d->'tie', '{}'::jsonb)) k
                         where (split_part(k, '__', 1) = o.team_id or split_part(k, '__', 2) = o.team_id)
                           and exists (select 1 from jsonb_array_elements(coalesce(d->'tie'->k->'subs', '[]'::jsonb)) x
                                       where jsonb_array_length(coalesce(x->'g', '[]'::jsonb)) > 0 or x ? 'wo')), '[]'::jsonb),
    'updatedAt', d->'updatedAt'));
end; $$;

-- 監督: オーダーを出す(相手が出すまでは出し直せる)。両方そろったら、試合のオーダー(tie の pa/pb)に入れる
create or replace function public.order_submit(p_code text, p_key text, p_lineup jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare o public.order_codes; d jsonb; a text; b text; opp text; kinds text; i int; x jsonb; s text; sc text;
        members text[]; other jsonb; la jsonb; lb jsonb; subs jsonb;
begin
  if p_code ~ '^[A-Za-z0-9]{12}$' then select * into o from public.order_codes where code = p_code and enabled; end if;
  perform public.code_try_check(o.code is not null);
  if o.code is null then raise exception 'not found'; end if;
  select data into d from public.events where user_id = o.user_id and id = o.event_id for update;
  if d is null or d->>'type' <> 'team' then raise exception 'not found'; end if;
  a := split_part(p_key, '__', 1); b := split_part(p_key, '__', 2);
  if p_key !~ '^T_.+__T_.+$' or not (a < b) or (a <> o.team_id and b <> o.team_id) then raise exception 'match not found'; end if;
  opp := case when a = o.team_id then b else a end;
  -- 同じリーグにいる / トーナメントの表にいる
  if not (exists (select 1 from jsonb_array_elements(coalesce(d->'leagues', '[]'::jsonb)) l where l->'ids' ? a and l->'ids' ? b)
          or (coalesce(d->'bracket'->'slots', '[]'::jsonb) ? a and coalesce(d->'bracket'->'slots', '[]'::jsonb) ? b)) then
    raise exception 'match not found';
  end if;
  -- もう両方そろっている・試合が始まっている対戦は変えられない
  if (select count(*) from public.order_subs where user_id = o.user_id and event_id = o.event_id and tie_key = p_key) >= 2 then raise exception 'locked'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(d->'tie'->p_key->'subs', '[]'::jsonb)) x
             where jsonb_array_length(coalesce(x->'g', '[]'::jsonb)) > 0 or x ? 'wo') then raise exception 'locked'; end if;
  -- オーダーの形: 試合の数と人数、メンバーかどうか
  kinds := public.team_kinds(coalesce(d->>'teamFmt', '1d2s'));
  sc := substr(o.team_id, 3);
  select array_agg(btrim(p->>'name')) into members from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p where btrim(coalesce(p->>'school', '')) = sc;
  if jsonb_typeof(p_lineup) <> 'array' or jsonb_array_length(p_lineup) <> length(kinds) then raise exception 'bad lineup'; end if;
  for i in 0..length(kinds) - 1 loop
    x := p_lineup->i;
    if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) <> (case substr(kinds, i + 1, 1) when 'D' then 2 else 1 end) then raise exception 'bad lineup'; end if;
    for s in select jsonb_array_elements_text(x) loop
      if not (btrim(s) = any (members)) then raise exception 'bad lineup'; end if;
    end loop;
  end loop;
  insert into public.order_subs (user_id, event_id, tie_key, team_id, lineup) values (o.user_id, o.event_id, p_key, o.team_id, p_lineup)
    on conflict (user_id, event_id, tie_key, team_id) do update set lineup = excluded.lineup, at = now();
  -- 両方そろったら公開: tie の pa(=a のチーム) / pb(=b のチーム) に入れる(点数はそのまま)
  select lineup into other from public.order_subs where user_id = o.user_id and event_id = o.event_id and tie_key = p_key and team_id = opp;
  if other is not null then
    la := case when a = o.team_id then p_lineup else other end;
    lb := case when a = o.team_id then other else p_lineup end;
    if jsonb_typeof(d->'tie') is distinct from 'object' then d := jsonb_set(d, '{tie}', '{}'::jsonb); end if;
    if jsonb_typeof(d->'tie'->p_key) is distinct from 'object' then d := jsonb_set(d, array['tie', p_key], '{"subs": []}'::jsonb); end if;
    subs := coalesce(d->'tie'->p_key->'subs', '[]'::jsonb);
    for i in 0..length(kinds) - 1 loop
      x := coalesce(subs->i, '{}'::jsonb) || jsonb_build_object('pa', la->i, 'pb', lb->i);
      if i < jsonb_array_length(subs) then subs := jsonb_set(subs, array[i::text], x); else subs := subs || jsonb_build_array(x); end if;
    end loop;
    d := jsonb_set(d, array['tie', p_key, 'subs'], subs);
    d := jsonb_set(d, '{updatedAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint));
    update public.events set data = d, updated_at = now() where user_id = o.user_id and id = o.event_id;
  end if;
  return public.order_get(p_code);
end; $$;

revoke all on function public.entry_create(text, timestamptz, boolean) from public, anon;
grant execute on function public.entry_create(text, timestamptz, boolean) to authenticated;
revoke all on function public.entry_enable(text, boolean) from public, anon;
grant execute on function public.entry_enable(text, boolean) to authenticated;
revoke all on function public.entry_mark(bigint, boolean) from public, anon;
grant execute on function public.entry_mark(bigint, boolean) to authenticated;
revoke all on function public.entry_get(text) from public;
grant execute on function public.entry_get(text) to anon, authenticated;
revoke all on function public.entry_submit(text, text, text, text, text, jsonb) from public;
grant execute on function public.entry_submit(text, text, text, text, text, jsonb) to anon, authenticated;
revoke all on function public.order_create(text, text[], boolean) from public, anon;
grant execute on function public.order_create(text, text[], boolean) to authenticated;
revoke all on function public.order_get(text) from public;
grant execute on function public.order_get(text) to anon, authenticated;
revoke all on function public.order_submit(text, text, jsonb) from public;
grant execute on function public.order_submit(text, text, jsonb) to anon, authenticated;
revoke all on function public.team_kinds(text) from public, anon, authenticated;

-- 主催者: 申込のURLと届いた申込の一覧
create or replace function public.entry_list(p_shell text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); tid text; f public.entry_forms;
begin
  if uid is null then raise exception 'login required'; end if;
  select data->'taikai'->>'id' into tid from public.events where user_id = uid and id = p_shell and data->>'tkShell' = 'true';
  if tid is null then raise exception 'event not found'; end if;
  select * into f from public.entry_forms where user_id = uid and taikai_id = tid;
  return jsonb_build_object(
    'code', f.code, 'deadline', f.deadline, 'enabled', f.enabled,
    'subs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'school', s.school, 'person', s.person, 'email', s.email, 'note', s.note, 'body', s.body, 'done', s.done, 'at', s.at) order by s.at desc)
                      from public.entry_subs s where s.user_id = uid and s.taikai_id = tid), '[]'::jsonb));
end; $$;
revoke all on function public.entry_list(text) from public, anon;
grant execute on function public.entry_list(text) to authenticated;

-- 主催者: 団体戦の監督用コードと、オーダーを出したチーム(中身は返さない)
create or replace function public.order_status(p_event text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login required'; end if;
  return jsonb_build_object(
    'codes', coalesce((select jsonb_object_agg(team_id, code) from public.order_codes where user_id = uid and event_id = p_event and enabled), '{}'::jsonb),
    'subs', coalesce((select jsonb_object_agg(tie_key, teams) from (select tie_key, jsonb_agg(team_id) teams from public.order_subs where user_id = uid and event_id = p_event group by tie_key) t), '{}'::jsonb));
end; $$;
revoke all on function public.order_status(text) from public, anon;
grant execute on function public.order_status(text) to authenticated;
