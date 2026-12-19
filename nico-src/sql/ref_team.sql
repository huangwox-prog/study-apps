-- 団体戦の審判QR: 1つの対戦の中の試合(単1・複1…)ごとに、審判が点数を入れられるようにする
-- 鍵: 個人戦と同じ鍵のうしろに "#試合の番号(0から)"。例 b:r1-3#0 / l:T_一高__T_二高#2
-- 団体戦の点数は tie[keyOf(a,b)].subs[i].g にしまい、対戦の結果(results / bracket.results)もアプリと同じ形でそろえる

create or replace function public.ref_get(p_code text, p_event text)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare r public.ref_codes; d jsonb;
begin
  r := public.ref_find(p_code);
  if r.code is null then return null; end if;
  select data into d from public.events where user_id = r.user_id and id = p_event
    and data->'taikai'->>'id' = r.taikai_id and coalesce(data->>'tkShell', 'false') <> 'true';
  if d is null then return null; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'id', p_event, 'taikai', d->'taikai'->'name', 'cat', d->'cat', 'name', d->'name',
    'mode', d->'mode', 'type', d->'type', 'games', d->'games', 'points', d->'points', 'noDeuce', d->'noDeuce', 'tThird', d->'tThird', 'tFifth', d->'tFifth',
    'teamFmt', d->'teamFmt', 'subGames', d->'subGames', 'tieCut', d->'tieCut', 'tie', d->'tie', 'teamOrd', d->'teamOrd',
    'players', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p->'id', 'name', p->'name', 'school', p->'school')))
                         from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p), '[]'::jsonb),
    'pairs', coalesce((select jsonb_agg(jsonb_build_object('id', q->'id', 'a', q->'a', 'b', q->'b'))
                       from jsonb_array_elements(coalesce(d->'pairs', '[]'::jsonb)) q), '[]'::jsonb),
    'leagues', coalesce(d->'leagues', '[]'::jsonb),
    'results', coalesce(d->'results', '{}'::jsonb),
    'bracket', case when d->'bracket' is null or d->'bracket' = 'null'::jsonb then null
                    else jsonb_build_object('slots', d->'bracket'->'slots', 'results', d->'bracket'->'results', 'seeds', d->'bracket'->'seeds') end,
    'ct', d->'ct', 'updatedAt', d->'updatedAt'));
end; $function$;

-- 団体戦の1試合の勝ち負け: [aのゲーム数, bのゲーム数](勝ちが決まっていなければ [null,null])。アプリの outcomeOf と同じ数え方
create or replace function public.tie_sub_result(s jsonb, ng int)
 returns jsonb language plpgsql immutable set search_path to ''
as $function$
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
end; $function$;
revoke all on function public.tie_sub_result(jsonb, int) from public, anon, authenticated;

create or replace function public.ref_score(p_code text, p_event text, p_key text, p_g jsonb, p_a text DEFAULT NULL::text, p_b text DEFAULT NULL::text, p_base jsonb DEFAULT NULL::jsonb)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare r public.ref_codes; d jsonb; mid text; ids jsonb; cur jsonb; a text; b text;
  bk text; si int; n int; ng int; tk text; flip boolean; subs jsonb; sub jsonb; stored jsonb; der jsonb; wa int; wb int; need int; j int;
begin
  r := public.ref_find(p_code);
  if r.code is null then return null; end if;
  select data into d from public.events where user_id = r.user_id and id = p_event
    and data->'taikai'->>'id' = r.taikai_id and coalesce(data->>'tkShell', 'false') <> 'true' for update;
  if d is null then raise exception 'event not found'; end if;

  if d->>'type' = 'team' then
    -- 団体戦: 鍵のうしろの #番号 が、対戦の中の何試合目か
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
    -- しまってある点数を、送ってきた向き(a, b)にして比べる
    stored := coalesce((select jsonb_agg(case when flip then jsonb_build_array(v->1, v->0) else v end order by o)
                        from jsonb_array_elements(case when jsonb_typeof(sub->'g') = 'array' then sub->'g' else '[]'::jsonb end) with ordinality t(v, o)), '[]'::jsonb);
    if p_base is not null and stored <> p_base then raise exception 'conflict'; end if;
    -- 対戦の勝ちがもう決まっていて、この試合がまだ始まっていなければ(打ち切り)、入れない
    need := (n + 1) / 2; wa := 0; wb := 0;
    for j in 0 .. n - 1 loop
      der := public.tie_sub_result(subs->j, ng);
      if der->0 <> 'null'::jsonb then
        if (der->>0)::int > (der->>1)::int then wa := wa + 1; else wb := wb + 1; end if;
      end if;
    end loop;
    if (wa >= need or wb >= need) and jsonb_array_length(stored) = 0 and coalesce(d->>'tieCut', 'true') <> 'false' then raise exception 'decided'; end if;
    -- しまう(keyOf の向き)
    sub := jsonb_set(sub, '{g}', coalesce((select jsonb_agg(case when flip then jsonb_build_array(v->1, v->0) else v end order by o)
                                           from jsonb_array_elements(p_g) with ordinality t(v, o)), '[]'::jsonb));
    subs := jsonb_set(subs, array[si::text], sub);
    if jsonb_typeof(d->'tie') is distinct from 'object' then d := jsonb_set(d, '{tie}', '{}'::jsonb); end if;
    d := jsonb_set(d, array['tie', tk], coalesce(d #> array['tie', tk], '{}'::jsonb) || jsonb_build_object('subs', subs));
    -- 対戦の結果をそろえる(アプリの tieSync / setBScore と同じ形)
    der := (select jsonb_agg(public.tie_sub_result(subs->j2, ng) order by j2) from generate_series(0, n - 1) j2);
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
end; $function$;
