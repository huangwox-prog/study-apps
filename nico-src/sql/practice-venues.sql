-- 練習試合の会場分け(2026-12-25): 選手用コードの画面に、回転の会場(vn)と会場の名前を返す
-- 戻すときは practice-venues-rollback.sql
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
      'plan', d->'plan',
      'restMin', d->'restMin',
      'venues', coalesce((select jsonb_agg(jsonb_build_object('id', v->'id', 'name', v->'name', 'courts', v->'courts'))
                          from jsonb_array_elements(case when jsonb_typeof(d->'venues') = 'array' then d->'venues' else '[]'::jsonb end) v), '[]'::jsonb),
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
          'ct', e.data->'ct', 'lv', e.data->'lv', 'tie', e.data->'tie',
          'fin', e.data->'fin', 'restMin', e.data->'restMin', 'fromLeague', e.data->'fromLeague',
          'venue', e.data->'venue', 'lgVenue', e.data->'lgVenue'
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
    'matchMin', d->'matchMin',
    -- 同じ日を会場ごとに分けた練習試合(12/25): 会場の名前と日だけ(だれがどの会場かは送らない)
    'venues', coalesce((select jsonb_agg(jsonb_build_object('id', v->'id', 'day', v->'day', 'name', v->'name'))
                        from jsonb_array_elements(case when jsonb_typeof(d #> '{practice,venues}') = 'array' then d #> '{practice,venues}' else '[]'::jsonb end) v), '[]'::jsonb),
    'players', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p->'id', 'name', p->'name', 'school', p->'school', 'kana', p->'kana', 'grade', p->'grade')))
                         from jsonb_array_elements(coalesce(d->'players', '[]'::jsonb)) p), '[]'::jsonb),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', r->'id', 'day', r->'day', 'vn', r->'vn',
                          'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m->'id', 'ct', m->'ct', 'a', m->'a', 'b', m->'b', 'g', coalesce(m->'g', '[]'::jsonb), 'win', m->'win', 'live', m->'live') order by mo)
                                               from jsonb_array_elements(coalesce(r->'matches', '[]'::jsonb)) with ordinality t(m, mo)), '[]'::jsonb))
                          order by ro)
                        from jsonb_array_elements(coalesce(d #> '{practice,rounds}', '[]'::jsonb)) with ordinality t(r, ro)), '[]'::jsonb),
    'updatedAt', d->'updatedAt'
  );
end;
$function$
;
