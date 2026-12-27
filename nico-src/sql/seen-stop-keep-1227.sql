-- 12/27 本番に適用済み(migration seen_stop_keep_1227、しだOK「全部出していいよ」)。しだ「先生がコードを止めたとき、一覧からも消える。これちょっと良くない」
-- 止めても、前にログインしてそのコードで入った人の「選手コードで見た試合」に残し、見るだけで開ける(30日すぎと同じ)。
-- 作り直したら今までどおり見られない(security-1226)。戻しは backup-rollback.sql
begin;
set local lock_timeout = '3s';
CREATE OR REPLACE FUNCTION public.seen_get(p_owner uuid, p_event text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then return null; end if;
  -- 覚えたコードが、今その試合のコードと同じときだけ(止めていても見るだけで見られる。作り直したら見られない)
  if not exists (select 1 from public.share_seen v join public.shares sh on sh.user_id = v.owner and sh.event_id = v.event_id and sh.code = v.code
                 where v.user_id = auth.uid() and v.owner = p_owner and v.event_id = p_event) then
    return null;
  end if;
  return public.share_json(p_owner, p_event);
end;
$function$;

CREATE OR REPLACE FUNCTION public.seen_list()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) from (
    select v.last_at as at, jsonb_strip_nulls(jsonb_build_object(
      'owner', v.owner, 'event', v.event_id,
      'kind', case when e.data->>'tkShell' = 'true' then 'taikai' else 'practice' end,
      'name', case when e.data->>'tkShell' = 'true' then e.data->'taikai'->'name' else e.data->'name' end,
      'date', e.data->'date',
      'players', case when e.data->>'tkShell' = 'true' then null
                      when jsonb_typeof(e.data->'players') = 'array' then to_jsonb(jsonb_array_length(e.data->'players')) end,
      'cats', case when e.data->>'tkShell' = 'true' then to_jsonb((select count(*) from public.events k
                      where k.user_id = v.owner and k.data->'taikai'->>'id' = e.data->'taikai'->>'id' and coalesce(k.data->>'tkShell', 'false') <> 'true')) end,
      'seenCode', v.code,
      'code', (select sh.code from public.shares sh where sh.code = v.code and sh.user_id = v.owner and sh.event_id = v.event_id
                 and sh.enabled and public.share_alive(sh.user_id, sh.event_id))
    )) as j
    from public.share_seen v
    join public.events e on e.user_id = v.owner and e.id = v.event_id
    where v.user_id = auth.uid()
      and (e.data->>'tkShell' = 'true' or e.data->>'mode' = 'practice')
      -- 主催・共同コーチの試合は「続きから」にあるので出さない
      and v.owner <> auth.uid()
      and not exists (select 1 from public.event_coaches c where c.owner = v.owner and c.event_id = v.event_id and c.coach = auth.uid())
      -- 先生が選手用コードを作り直した試合は出さない(止めた・30日すぎは出す。止めたときは code なし=見るだけ。12/27)
      and exists (select 1 from public.shares sh where sh.user_id = v.owner and sh.event_id = v.event_id and sh.code = v.code)
  ) x
$function$;

commit;
