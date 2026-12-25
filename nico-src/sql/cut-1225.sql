-- 打ち切り(12/25): 審判用紙のQR(ref_score)から点数が送られても、本部の「打ち切り」を外さない
-- ・個人戦(リーグ・トーナメント): 結果に cut(勝ちにした側)があれば、点数を受け付けない(conflict)
-- ・団体戦の中の試合: subs[i].cut が true なら受け付けない(conflict)。対戦の勝ち数を数えるときも、打ち切りの試合は勝ちにしない
-- 戻すときは backup-rollback.sql
begin;
CREATE OR REPLACE FUNCTION public.tie_sub_result(s jsonb, ng integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare need int := case when ng = 3 then 2 else 1 end; ga int := 0; gb int := 0; x jsonb;
begin
  -- 打ち切り(本部が途中で止めた試合): 勝ちはどちらにも付けない(アプリの tieOf と同じ)
  if coalesce(s->>'cut', 'false') not in ('false', '') then return jsonb_build_array(null, null); end if;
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
  -- 打ち切り(本部が途中で止めた試合): 勝ちはどちらにも付けない(アプリの tieOf と同じ)
  if coalesce(s->>'cut', 'false') not in ('false', '') then return jsonb_build_array(null, null); end if;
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
end; $function$;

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
    if cur ? 'wo' or cur ? 'win' or coalesce(cur->>'cut', '') <> '' then raise exception 'conflict'; end if;

    flip := not (a collate "C" < b collate "C");
    tk := case when flip then b || '__' || a else a || '__' || b end;
    subs := coalesce(d #> array['tie', tk, 'subs'], '[]'::jsonb);
    if jsonb_typeof(subs) <> 'array' then subs := '[]'::jsonb; end if;
    while jsonb_array_length(subs) < n loop subs := subs || '[{}]'::jsonb; end loop;
    sub := subs->si;
    if jsonb_typeof(sub) <> 'object' then sub := '{}'::jsonb; end if;
    if sub ? 'wo' or coalesce(sub->>'cut', 'false') not in ('false', '') then raise exception 'conflict'; end if;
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
    if cur ? 'wo' or cur ? 'win' or coalesce(cur->>'cut', '') <> '' then raise exception 'conflict'; end if;
    if p_base is not null and coalesce(cur->'g', '[]'::jsonb) <> p_base then raise exception 'conflict'; end if;
    if jsonb_typeof(d #> '{bracket,results}') is distinct from 'object' then d := jsonb_set(d, '{bracket,results}', '{}'::jsonb); end if;
    d := jsonb_set(d, array['bracket', 'results', mid], jsonb_build_object('a', p_a, 'b', p_b, 'g', p_g));
  elsif d->>'mode' = 'league' and p_key ~ '^l:[^_]+__[^_]+$' then
    a := split_part(substr(p_key, 3), '__', 1); b := split_part(substr(p_key, 3), '__', 2);
    if not (a < b) or not exists (select 1 from jsonb_array_elements(coalesce(d->'leagues', '[]'::jsonb)) l
                                   where l->'ids' ? a and l->'ids' ? b) then raise exception 'match not found'; end if;
    cur := d #> array['results', substr(p_key, 3)];
    if cur ? 'wo' or cur ? 'win' or coalesce(cur->>'cut', '') <> '' then raise exception 'conflict'; end if;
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
commit;
