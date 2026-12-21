-- 本番(Supabase wcpksigsukcpljazeomp)の関数のうち、supabase/*.sql・sql/*.sql と中身が違っていたもの(17個)を、
-- 2026-12-21 に本番から写した(pg_get_functiondef そのまま)。この17個は、ここがいちばん新しい。
-- ほかの41個は supabase/*.sql・sql/*.sql のどれかと同じ。関数を変えたら、このファイルも同じに直す。
-- 確かめ方は check.mjs(このフォルダ)

CREATE OR REPLACE FUNCTION public.coach_create(p_event text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    c := lpad(floor(random() * 100000000)::int::text, 8, '0');
    exit when not exists (select 1 from public.coach_codes where code = c)
          and not exists (select 1 from public.shares where code = c);
  end loop;
  insert into public.coach_codes (code, user_id, event_id) values (c, uid, p_event);
  return c;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.coach_decide(p_event text, p_coach uuid, p_ok boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  ev text;
begin
  if uid is null then raise exception 'login required'; end if;
  delete from public.coach_requests where owner = uid and event_id = p_event and coach = p_coach;
  if not found then return false; end if;
  ev := public.notice_event(uid, p_event);
  if p_ok then
    insert into public.event_coaches (owner, event_id, coach) values (uid, p_event, p_coach) on conflict do nothing;
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (p_coach, 'approved', '「' || ev || '」の主催の ' || public.notice_who(uid) || ' が、参加を許可しました', uid, p_event);
  else
    insert into public.notices (user_id, kind, body, owner, event_id)
    values (p_coach, 'rejected', '「' || ev || '」への参加は、主催の ' || public.notice_who(uid) || ' に断られました', uid, p_event);
  end if;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.coach_join(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.code_make_check(p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.code_makes where at < now() - interval '1 day';
  if (select count(*) from public.code_makes where uid = p_uid and at > now() - interval '10 minutes') >= 20
     or (select count(*) from public.code_makes where uid = p_uid) >= 100 then
    raise exception 'too many codes';
  end if;
  insert into public.code_makes (uid) values (p_uid);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.events_cap()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select count(*) from public.events where user_id = new.user_id) >= 2000 then
    raise exception 'too many events';
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.ref_create(p_shell text, p_new boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); tid text; c text;
begin
  if uid is null then raise exception 'login required'; end if;
  select data->'taikai'->>'id' into tid from public.events where user_id = uid and id = p_shell and data->>'tkShell' = 'true';
  if tid is null then raise exception 'event not found'; end if;
  if not p_new then
    select code into c from public.ref_codes where user_id = uid and taikai_id = tid and enabled;
    if c is not null then return c; end if;
  end if;
  perform public.code_make_check(uid);
  delete from public.ref_codes where user_id = uid and taikai_id = tid;
  loop
    c := substr(translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', 'xyz'), 1, 12);
    exit when not exists (select 1 from public.ref_codes where code = c);
  end loop;
  insert into public.ref_codes (code, user_id, taikai_id) values (c, uid, tid);
  return c;
end; $function$
;

CREATE OR REPLACE FUNCTION public.ref_find(p_code text)
 RETURNS ref_codes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.ref_codes; me text := public.share_ip();
begin
  delete from public.share_tries where at < now() - interval '1 day';
  if (select count(*) from public.share_tries where ip = me and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too many tries';
  end if;
  if p_code ~ '^[A-Za-z0-9]{12}$' then
    select * into r from public.ref_codes where code = p_code and enabled;
  end if;
  if r.code is null then insert into public.share_tries (ip) values (me); end if;
  return r;
end; $function$
;

CREATE OR REPLACE FUNCTION public.score_check(p_g jsonb, pts integer, ng integer)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare x jsonb; cap int; need int; a int; b int; hi int; lo int; i int; wa int := 0; wb int := 0; gap boolean := false;
begin
  cap := case pts when 21 then 30 when 15 then 21 else 15 end;
  need := case ng when 3 then 2 else 1 end;
  if jsonb_typeof(p_g) <> 'array' or jsonb_array_length(p_g) < 1 or jsonb_array_length(p_g) > ng then raise exception 'bad score'; end if;
  for x in select * from jsonb_array_elements(p_g) loop
    if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) <> 2 then raise exception 'bad score'; end if;
    if jsonb_typeof(x->0) = 'null' and jsonb_typeof(x->1) = 'null' then gap := true; continue; end if;
    if gap or wa >= need or wb >= need then raise exception 'bad score'; end if;
    for i in 0..1 loop
      if jsonb_typeof(x->i) = 'null' then continue; end if;
      if jsonb_typeof(x->i) <> 'number' or (x->>i)::numeric <> floor((x->>i)::numeric)
         or (x->>i)::numeric < 0 or (x->>i)::numeric > cap then raise exception 'bad score'; end if;
    end loop;
    if jsonb_typeof(x->0) = 'number' and jsonb_typeof(x->1) = 'number' then
      a := (x->>0)::int; b := (x->>1)::int; hi := greatest(a, b); lo := least(a, b);
      if (hi = lo and hi >= cap) or (hi > pts and hi - lo > 2) then raise exception 'bad score'; end if;
      if hi <> lo and (hi >= cap or (hi >= pts and hi - lo >= 2)) then
        if a > b then wa := wa + 1; else wb := wb + 1; end if;
      end if;
    end if;
  end loop;
end; $function$
;

CREATE OR REPLACE FUNCTION public.share_create(p_event text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    c := lpad(floor(random() * 100000000)::int::text, 8, '0');
    exit when not exists (select 1 from public.shares where code = c)
          and not exists (select 1 from public.coach_codes where code = c);
  end loop;
  insert into public.shares (code, user_id, event_id) values (c, uid, p_event);
  return c;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.share_ip()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip', ''),
                  split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1), '')
$function$
;

CREATE OR REPLACE FUNCTION public.taikai_coach_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  tid text;
begin
  if tg_op = 'INSERT' then r := new; else r := old; end if;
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
$function$
;

CREATE OR REPLACE FUNCTION public.tie_sub_result(s jsonb, ng integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare need int := case when ng = 3 then 2 else 1 end; ga int := 0; gb int := 0; x jsonb;
begin
  if s->>'wo' = 'a' then return jsonb_build_array(0, need); end if;
  if s->>'wo' = 'b' then return jsonb_build_array(need, 0); end if;
  for x in select v from jsonb_array_elements(case when jsonb_typeof(s->'g') = 'array' then s->'g' else '[]'::jsonb end) with ordinality t(v, n) where n <= ng loop
    if jsonb_typeof(x->0) = 'number' and jsonb_typeof(x->1) = 'number' then
      if (x->>0)::int > (x->>1)::int then ga := ga + 1; elsif (x->>1)::int > (x->>0)::int then gb := gb + 1; end if;
    end if;
  end loop;
  if ga >= need or gb >= need then return jsonb_build_array(ga, gb); end if;
  return jsonb_build_array(null, null);
end; $function$
;

CREATE OR REPLACE FUNCTION public.tie_sub_result(s jsonb, ng integer, pts integer, nd boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare need int := case when ng = 3 then 2 else 1 end; ga int := 0; gb int := 0; x jsonb;
  a int; b int; hi int; lo int;
  cap int := case when nd then pts when pts = 21 then 30 when pts = 15 then 21 else 15 end;
begin
  if s->>'wo' = 'a' then return jsonb_build_array(0, need); end if;
  if s->>'wo' = 'b' then return jsonb_build_array(need, 0); end if;
  for x in select v from jsonb_array_elements(case when jsonb_typeof(s->'g') = 'array' then s->'g' else '[]'::jsonb end) with ordinality t(v, n) where n <= ng order by n loop
    if jsonb_typeof(x->0) <> 'number' or jsonb_typeof(x->1) <> 'number' then exit; end if;
    a := (x->>0)::int; b := (x->>1)::int; hi := greatest(a, b); lo := least(a, b);
    if not (hi <> lo and (
         (nd and hi = pts)
      or (not nd and ((hi = pts and lo <= pts - 2) or (hi > pts and hi < cap and hi - lo = 2) or (hi = cap and lo >= cap - 2)))
    )) then exit; end if;
    if a > b then ga := ga + 1; else gb := gb + 1; end if;
    if ga >= need or gb >= need then exit; end if;
  end loop;
  if ga >= need or gb >= need then return jsonb_build_array(ga, gb); end if;
  return jsonb_build_array(null, null);
end; $function$
;
CREATE OR REPLACE FUNCTION public.order_get(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.order_codes; d jsonb;
begin
  if p_code ~ '^[A-Za-z0-9]{12}$' then select * into o from public.order_codes where code = p_code and enabled; end if;
  perform public.code_try_check(o.code is not null);
  if o.code is null then return null; end if;
  select data into d from public.events where user_id = o.user_id and id = o.event_id;
  if d is null then return null; end if;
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
end; $function$
;

CREATE OR REPLACE FUNCTION public.order_submit(p_code text, p_key text, p_lineup jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if not (exists (select 1 from jsonb_array_elements(coalesce(d->'leagues', '[]'::jsonb)) l where l->'ids' ? a and l->'ids' ? b)
          or (coalesce(d->'bracket'->'slots', '[]'::jsonb) ? a and coalesce(d->'bracket'->'slots', '[]'::jsonb) ? b)) then
    raise exception 'match not found';
  end if;
  if (select count(*) from public.order_subs where user_id = o.user_id and event_id = o.event_id and tie_key = p_key) >= 2 then raise exception 'locked'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(d->'tie'->p_key->'subs', '[]'::jsonb)) sx
             where jsonb_array_length(coalesce(sx->'g', '[]'::jsonb)) > 0 or sx ? 'wo') then raise exception 'locked'; end if;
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
end; $function$
;

CREATE OR REPLACE FUNCTION public.share_get(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.shares;
  d jsonb;
  tid text;
begin
  s := public.share_find(p_code);
  if s.code is null then return null; end if;
  select data into d from public.events where user_id = s.user_id and id = s.event_id;
  if d is null then return null; end if;
  if d->>'tkShell' = 'true' then
    tid := d->'taikai'->>'id';
    return jsonb_build_object(
      'kind', 'taikai',
      'name', d->'taikai'->'name',
      'venue', d->'taikai'->'venue',
      'date', d->'date',
      'kids', coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id', e.id,
          'cat', e.data->'cat', 'catOrder', e.data->'catOrder', 'name', e.data->'name',
          'mode', e.data->'mode', 'type', e.data->'type', 'games', e.data->'games', 'points', e.data->'points', 'noDeuce', e.data->'noDeuce',
          'teamFmt', e.data->'teamFmt', 'subGames', e.data->'subGames', 'tThird', e.data->'tThird', 'tFifth', e.data->'tFifth',
          'woRule', e.data->'woRule',
          'players', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p->'id', 'name', p->'name', 'school', p->'school', 'kana', p->'kana')))
                               from jsonb_array_elements(coalesce(e.data->'players', '[]'::jsonb)) p), '[]'::jsonb),
          'pairs', coalesce((select jsonb_agg(jsonb_build_object('id', q->'id', 'a', q->'a', 'b', q->'b'))
                             from jsonb_array_elements(coalesce(e.data->'pairs', '[]'::jsonb)) q), '[]'::jsonb),
          'leagues', coalesce(e.data->'leagues', '[]'::jsonb),
          'results', coalesce(e.data->'results', '{}'::jsonb),
          'bracket', case when e.data->'bracket' is null or e.data->'bracket' = 'null'::jsonb then null
                          else jsonb_build_object('slots', e.data->'bracket'->'slots', 'results', e.data->'bracket'->'results', 'seeds', e.data->'bracket'->'seeds') end,
          'ct', e.data->'ct', 'lv', e.data->'lv', 'tie', e.data->'tie'
        )) order by coalesce((e.data->>'catOrder')::numeric, 0))
        from public.events e
        where e.user_id = s.user_id and e.data->'taikai'->>'id' = tid and coalesce(e.data->>'tkShell', 'false') <> 'true'
      ), '[]'::jsonb),
      'updatedAt', d->'updatedAt'
    );
  end if;
  if d->>'mode' is distinct from 'practice' then return null; end if;
  return jsonb_build_object(
    'name', d->'name',
    'date', d->'date',
    'games', d->'games',
    'points', d->'points',
    'noDeuce', d->'noDeuce',
    'players', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p->'id', 'name', p->'name', 'school', p->'school', 'kana', p->'kana', 'grade', p->'grade')))
                         from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p), '[]'::jsonb),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', r->'id', 'day', r->'day',
                          'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m->'id', 'ct', m->'ct', 'a', m->'a', 'b', m->'b', 'g', coalesce(m->'g', '[]'::jsonb), 'win', m->'win', 'live', m->'live') order by mo)
                                               from jsonb_array_elements(coalesce(r->'matches', '[]'::jsonb)) with ordinality t(m, mo)), '[]'::jsonb))
                          order by ro)
                        from jsonb_array_elements(coalesce(d #> '{practice,rounds}', '[]'::jsonb)) with ordinality t(r, ro)), '[]'::jsonb),
    'updatedAt', d->'updatedAt'
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.share_score(p_code text, p_round text, p_mid text, p_g jsonb, p_base jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.shares;
  d jsonb;
  ri int;
  mi int;
  x jsonb;
  pts int; ng int; cap int; a int; b int; hi int; lo int; i int;
  need int; wa int := 0; wb int := 0; gap boolean := false;
begin
  s := public.share_find(p_code);
  if s.code is null then return null; end if;
  select data into d from public.events where user_id = s.user_id and id = s.event_id for update;
  if d is null then raise exception 'event not found'; end if;
  select (t.ord - 1)::int into ri
    from jsonb_array_elements(coalesce(d #> '{practice,rounds}', '[]'::jsonb)) with ordinality t(r, ord)
    where t.r->>'id' = p_round;
  if ri is null then raise exception 'round not found'; end if;
  select (t.ord - 1)::int into mi
    from jsonb_array_elements(coalesce(d #> array['practice', 'rounds', ri::text, 'matches'], '[]'::jsonb)) with ordinality t(m, ord)
    where t.m->>'id' = p_mid;
  if mi is null then raise exception 'match not found'; end if;
  pts := coalesce((d->>'points')::int, 21);
  ng := case when d->>'games' = '3' then 3 else 1 end;
  cap := case pts when 21 then 30 when 15 then 21 else 15 end;
  need := case ng when 3 then 2 else 1 end;
  if p_base is not null and coalesce(d #> array['practice', 'rounds', ri::text, 'matches', mi::text, 'g'], '[]'::jsonb) <> p_base then
    raise exception 'conflict';
  end if;
  if jsonb_typeof(p_g) <> 'array' or jsonb_array_length(p_g) < 1 or jsonb_array_length(p_g) > ng then raise exception 'bad score'; end if;
  for x in select * from jsonb_array_elements(p_g) loop
    if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) <> 2 then raise exception 'bad score'; end if;
    if jsonb_typeof(x->0) = 'null' and jsonb_typeof(x->1) = 'null' then gap := true; continue; end if;
    if gap or wa >= need or wb >= need then raise exception 'bad score'; end if;
    for i in 0..1 loop
      if jsonb_typeof(x->i) = 'null' then continue; end if;
      if jsonb_typeof(x->i) <> 'number' or (x->>i)::numeric <> floor((x->>i)::numeric)
         or (x->>i)::numeric < 0 or (x->>i)::numeric > cap then raise exception 'bad score'; end if;
    end loop;
    if jsonb_typeof(x->0) = 'number' and jsonb_typeof(x->1) = 'number' then
      a := (x->>0)::int; b := (x->>1)::int;
      hi := greatest(a, b); lo := least(a, b);
      if (hi = lo and hi >= cap) or (hi > pts and hi - lo > 2) then raise exception 'bad score'; end if;
      if hi <> lo and (hi >= cap or (hi >= pts and hi - lo >= 2)) then
        if a > b then wa := wa + 1; else wb := wb + 1; end if;
      end if;
    end if;
  end loop;
  d := jsonb_set(d, array['practice', 'rounds', ri::text, 'matches', mi::text, 'g'], p_g);
  d := jsonb_set(d, array['practice', 'rounds', ri::text, 'matches', mi::text, 'win'], 'null'::jsonb);
  d := jsonb_set(d, '{updatedAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint));
  update public.events set data = d, updated_at = now() where user_id = s.user_id and id = s.event_id;
  return public.share_get(p_code);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.ref_score(p_code text, p_event text, p_key text, p_g jsonb, p_a text DEFAULT NULL::text, p_b text DEFAULT NULL::text, p_base jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.ref_codes; d jsonb; mid text; ids jsonb; cur jsonb; a text; b text;
  bk text; si int; n int; ng int; tk text; flip boolean; subs jsonb; sub jsonb; stored jsonb; der jsonb; wa int; wb int; need int; j int;
begin
  r := public.ref_find(p_code);
  if r.code is null then return null; end if;
  select data into d from public.events where user_id = r.user_id and id = p_event
    and data->'taikai'->>'id' = r.taikai_id and coalesce(data->>'tkShell', 'false') <> 'true' for update;
  if d is null then raise exception 'event not found'; end if;

  if d->>'type' = 'team' then
    if p_key !~ '#[0-9]$' or coalesce(d->>'teamOrd', '') <> '2' then raise exception 'match not found'; end if;
    si := right(p_key, 1)::int;
    bk := left(p_key, length(p_key) - 2);
    n := case d->>'teamFmt' when '2d3s' then 5 when '3s2d' then 5 when '5mix' then 5 else 3 end;
    ng := case when d->>'subGames' = '1' then 1 else 3 end;
    if si >= n then raise exception 'match not found'; end if;
    perform public.score_check(p_g, coalesce((d->>'points')::int, 21), ng);
    ids := coalesce((select jsonb_agg(distinct 'T_' || btrim(p->>'school')) from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p
                     where btrim(coalesce(p->>'school', '')) <> ''), '[]'::jsonb);
    if d->>'mode' = 'tournament' and bk ~ '^b:(r[0-9]{1,2}-[0-9]{1,3}|third|p58a|p58b|p5|p7)$' then
      mid := substr(bk, 3);
      if d->'bracket' is null or jsonb_typeof(d->'bracket') <> 'object' then raise exception 'match not found'; end if;
      if p_a is null or p_b is null or p_a = p_b or not ids ? p_a or not ids ? p_b then raise exception 'match not found'; end if;
      a := p_a; b := p_b;
      cur := d #> array['bracket', 'results', mid];
      if cur is not null and (cur->>'a' is distinct from a or cur->>'b' is distinct from b) then cur := null; end if;
    elsif d->>'mode' = 'league' and bk ~ '^l:.+__.+$' then
      a := split_part(substr(bk, 3), '__', 1); b := split_part(substr(bk, 3), '__', 2);
      if not (a collate "C" < b collate "C") or not exists (select 1 from jsonb_array_elements(coalesce(d->'leagues', '[]'::jsonb)) l
                                   where l->'ids' ? a and l->'ids' ? b) then raise exception 'match not found'; end if;
      cur := d #> array['results', substr(bk, 3)];
    else
      raise exception 'match not found';
    end if;
    if cur ? 'wo' or cur ? 'win' then raise exception 'conflict'; end if;

    flip := not (a collate "C" < b collate "C");
    tk := case when flip then b || '__' || a else a || '__' || b end;
    subs := coalesce(d #> array['tie', tk, 'subs'], '[]'::jsonb);
    if jsonb_typeof(subs) <> 'array' then subs := '[]'::jsonb; end if;
    while jsonb_array_length(subs) < n loop subs := subs || '[{}]'::jsonb; end loop;
    sub := subs->si;
    if jsonb_typeof(sub) <> 'object' then sub := '{}'::jsonb; end if;
    if sub ? 'wo' then raise exception 'conflict'; end if;
    stored := coalesce((select jsonb_agg(case when flip then jsonb_build_array(v->1, v->0) else v end order by o)
                        from jsonb_array_elements(case when jsonb_typeof(sub->'g') = 'array' then sub->'g' else '[]'::jsonb end) with ordinality t(v, o)), '[]'::jsonb);
    if p_base is not null and stored <> p_base then raise exception 'conflict'; end if;
    need := (n + 1) / 2; wa := 0; wb := 0;
    for j in 0 .. n - 1 loop
      der := public.tie_sub_result(subs->j, ng, coalesce((d->>'points')::int, 21), coalesce(d->>'noDeuce', '') = 'true');
      if der->0 <> 'null'::jsonb then
        if (der->>0)::int > (der->>1)::int then wa := wa + 1; else wb := wb + 1; end if;
      end if;
    end loop;
    if (wa >= need or wb >= need) and jsonb_array_length(stored) = 0 and coalesce(d->>'tieCut', 'true') <> 'false' then raise exception 'decided'; end if;
    sub := jsonb_set(sub, '{g}', coalesce((select jsonb_agg(case when flip then jsonb_build_array(v->1, v->0) else v end order by o)
                                           from jsonb_array_elements(p_g) with ordinality t(v, o)), '[]'::jsonb));
    subs := jsonb_set(subs, array[si::text], sub);
    if jsonb_typeof(d->'tie') is distinct from 'object' then d := jsonb_set(d, '{tie}', '{}'::jsonb); end if;
    d := jsonb_set(d, array['tie', tk], coalesce(d #> array['tie', tk], '{}'::jsonb) || jsonb_build_object('subs', subs));
    der := (select jsonb_agg(public.tie_sub_result(subs->j2, ng, coalesce((d->>'points')::int, 21), coalesce(d->>'noDeuce', '') = 'true') order by j2) from generate_series(0, n - 1) j2);
    if mid is not null then
      if flip then der := (select jsonb_agg(jsonb_build_array(v->1, v->0) order by o) from jsonb_array_elements(der) with ordinality t(v, o)); end if;
      if jsonb_typeof(d #> '{bracket,results}') is distinct from 'object' then d := jsonb_set(d, '{bracket,results}', '{}'::jsonb); end if;
      d := jsonb_set(d, array['bracket', 'results', mid], jsonb_build_object('a', a, 'b', b, 'g', der));
    else
      if jsonb_typeof(d->'results') is distinct from 'object' then d := jsonb_set(d, '{results}', '{}'::jsonb); end if;
      d := jsonb_set(d, array['results', tk], coalesce(d #> array['results', tk], '{}'::jsonb) || jsonb_build_object('g', der));
    end if;
    d := jsonb_set(d, '{updatedAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint));
    update public.events set data = d, updated_at = now() where user_id = r.user_id and id = p_event;
    return public.ref_get(p_code, p_event);
  end if;

  perform public.score_check(p_g, coalesce((d->>'points')::int, 21), case when d->>'games' = '3' then 3 else 1 end);
  ids := coalesce((select jsonb_agg(p->'id') from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p), '[]'::jsonb)
      || coalesce((select jsonb_agg(q->'id') from jsonb_array_elements(coalesce(d->'pairs', '[]'::jsonb)) q), '[]'::jsonb);
  if d->>'mode' = 'tournament' and p_key ~ '^b:(r[0-9]{1,2}-[0-9]{1,3}|third|p58a|p58b|p5|p7)$' then
    mid := substr(p_key, 3);
    if d->'bracket' is null or jsonb_typeof(d->'bracket') <> 'object' then raise exception 'match not found'; end if;
    if p_a is null or p_b is null or p_a = p_b or not ids ? p_a or not ids ? p_b then raise exception 'match not found'; end if;
    cur := d #> array['bracket', 'results', mid];
    if cur is not null and (cur->>'a' is distinct from p_a or cur->>'b' is distinct from p_b) then cur := null; end if;
    if cur ? 'wo' or cur ? 'win' then raise exception 'conflict'; end if;
    if p_base is not null and coalesce(cur->'g', '[]'::jsonb) <> p_base then raise exception 'conflict'; end if;
    if jsonb_typeof(d #> '{bracket,results}') is distinct from 'object' then d := jsonb_set(d, '{bracket,results}', '{}'::jsonb); end if;
    d := jsonb_set(d, array['bracket', 'results', mid], jsonb_build_object('a', p_a, 'b', p_b, 'g', p_g));
  elsif d->>'mode' = 'league' and p_key ~ '^l:[^_]+__[^_]+$' then
    a := split_part(substr(p_key, 3), '__', 1); b := split_part(substr(p_key, 3), '__', 2);
    if not (a < b) or not exists (select 1 from jsonb_array_elements(coalesce(d->'leagues', '[]'::jsonb)) l
                                   where l->'ids' ? a and l->'ids' ? b) then raise exception 'match not found'; end if;
    cur := d #> array['results', substr(p_key, 3)];
    if cur ? 'wo' or cur ? 'win' then raise exception 'conflict'; end if;
    if p_base is not null and coalesce(cur->'g', '[]'::jsonb) <> p_base then raise exception 'conflict'; end if;
    if jsonb_typeof(d->'results') is distinct from 'object' then d := jsonb_set(d, '{results}', '{}'::jsonb); end if;
    d := jsonb_set(d, array['results', substr(p_key, 3)], jsonb_build_object('g', p_g));
  else
    raise exception 'match not found';
  end if;
  d := jsonb_set(d, '{updatedAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint));
  update public.events set data = d, updated_at = now() where user_id = r.user_id and id = p_event;
  return public.ref_get(p_code, p_event);
end; $function$
;
