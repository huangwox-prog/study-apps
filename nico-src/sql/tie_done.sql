-- 団体戦の中の試合の勝ち負け(審判QR・ref_score)も、終わったゲームだけで数える(core.js の outcomeOf / gameDone と同じ)
-- 前の tie_sub_result(s, ng) は点数が入っていれば x>y で数えていたので、打ちかけ(12-8)や 15-14 でも試合の勝ちになっていた。
-- 2026-12-21 しだOK。新しい tie_sub_result(s, ng, pts, nd) を作り、ref_score の2か所の呼び出しだけを置きかえる(ほかは今のまま)
create or replace function public.tie_sub_result(s jsonb, ng int, pts int, nd boolean default false)
 returns jsonb language plpgsql immutable set search_path to ''
as $function$
declare need int := case when ng = 3 then 2 else 1 end; ga int := 0; gb int := 0; x jsonb;
  a int; b int; hi int; lo int;
  cap int := case when nd then pts when pts = 21 then 30 when pts = 15 then 21 else 15 end;
begin
  if s->>'wo' = 'a' then return jsonb_build_array(0, need); end if;
  if s->>'wo' = 'b' then return jsonb_build_array(need, 0); end if;
  for x in select v from jsonb_array_elements(case when jsonb_typeof(s->'g') = 'array' then s->'g' else '[]'::jsonb end) with ordinality t(v, n) where n <= ng order by n loop
    -- 空いたゲーム・打ちかけ・終わり方がおかしいゲームで止める(その後ろのゲームも数えない)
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
revoke all on function public.tie_sub_result(jsonb, int, int, boolean) from public, anon, authenticated;

-- ref_score(本番の今の定義)の、tie_sub_result の2か所の呼び出しだけを置きかえる
do $do$
declare src text;
begin
  src := pg_get_functiondef('public.ref_score(text,text,text,jsonb,text,text,jsonb)'::regprocedure);
  if position('tie_sub_result(subs->j, ng)' in src) = 0 or position('tie_sub_result(subs->j2, ng)' in src) = 0 then
    raise exception 'ref_score: 置きかえる所が見つからない';
  end if;
  src := replace(src, 'tie_sub_result(subs->j, ng)', 'tie_sub_result(subs->j, ng, coalesce((d->>''points'')::int, 21), coalesce(d->>''noDeuce'', '''') = ''true'')');
  src := replace(src, 'tie_sub_result(subs->j2, ng)', 'tie_sub_result(subs->j2, ng, coalesce((d->>''points'')::int, 21), coalesce(d->>''noDeuce'', '''') = ''true'')');
  execute src;
end $do$;
-- 2026-12-21 本番に入れた(apply_migration: tie_sub_result_done_games, ref_score_use_done_games)。
-- もどすとき: ref_score の上の2か所を「tie_sub_result(subs->j, ng)」「tie_sub_result(subs->j2, ng)」に置きかえ直す(前の2引数の関数は残してある)
