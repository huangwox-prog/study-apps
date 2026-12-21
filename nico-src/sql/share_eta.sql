-- 2026-12-21 呼び出しの目安とコート名の自由入力(しだOK 12/21)
-- share_get: 選手の画面に、試合が終わった時刻(fin)・タイムテーブルの設定(plan・休み・会場)・練習試合の1試合の目安(matchMin)を渡す
-- share_court: 選手が入れるコート名を「英数字2文字」から「8文字まで自由」に(1コート・第2コート・メインなど)。改行などの制御文字と < > は入れない
create or replace function public.share_get(p_code text)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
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
$$;

create or replace function public.share_court(p_code text, p_round text, p_mid text, p_ct text)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  s public.shares;
  d jsonb;
  ri int;
  mi int;
begin
  s := public.share_find(p_code);
  if s.code is null then return null; end if;
  if p_ct is null or char_length(p_ct) > 8 or p_ct ~ '[[:cntrl:]<>]' then raise exception 'bad court'; end if;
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
  d := jsonb_set(d, array['practice', 'rounds', ri::text, 'matches', mi::text, 'ct'], to_jsonb(p_ct));
  d := jsonb_set(d, '{updatedAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint));
  update public.events set data = d, updated_at = now() where user_id = s.user_id and id = s.event_id;
  return public.share_get(p_code);
end;
$$;
