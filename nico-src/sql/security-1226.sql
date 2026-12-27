-- 12/26 セキュリティ点検2回目の直し(2・3・4)。12/27 本番に適用済み(migration security_1226_seen_report_visit + count_visit_cap_300、しだOK 12/27)。戻し: /mnt/project-files/nico-security-1226/backup-rollback.sql
-- 2 選手コードで見た試合: 先生がコードを作り直したら、前のコードで見ていた人は見られなくなる(新しいコードで入り直せばまた出る)。止めたときは今までどおり見られない。30日すぎは今までどおり見られる
CREATE OR REPLACE FUNCTION public.seen_get(p_owner uuid, p_event text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then return null; end if;
  -- 覚えたコードが、今その試合で使っているコード(止めていない)と同じときだけ
  if not exists (select 1 from public.share_seen v join public.shares sh on sh.user_id = v.owner and sh.event_id = v.event_id and sh.code = v.code and sh.enabled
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
      -- 先生が選手用コードを止めた・作り直した試合は出さない(12/26 作り直しも。30日すぎは出す)
      and exists (select 1 from public.shares sh where sh.user_id = v.owner and sh.event_id = v.event_id and sh.enabled and sh.code = v.code)
  ) x
$function$;

-- 3 ログインなしの要望: 送る場所(IP)ごとに10分に5件・1日20件まで。全体で1分10件はログインなしの分だけ数える(いたずらでログイン中の先生の要望が止まらないように)
CREATE OR REPLACE FUNCTION public.send_report(p_kind text, p_body text, p_page text, p_contact text, p_ua text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
  me text := 'r:' || public.share_ip();
begin
  if p_kind not in ('bug', 'idea', 'other') then raise exception 'bad kind'; end if;
  if char_length(b) < 1 or char_length(b) > 2000 then raise exception 'bad body'; end if;
  if uid is null then
    if (select count(*) from public.reports where kind <> 'error' and user_id is null and created_at > now() - interval '1 minute') >= 10
       or (select count(*) from public.share_tries where ip = me and at > now() - interval '10 minutes') >= 5
       or (select count(*) from public.share_tries where ip = me and at > now() - interval '1 day') >= 20 then
      raise exception 'busy';
    end if;
  elsif (select count(*) from public.reports where kind <> 'error' and user_id = uid and created_at > now() - interval '10 minutes') >= 10
     or (select count(*) from public.reports where kind <> 'error' and user_id = uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'busy';
  end if;
  insert into public.reports (user_id, kind, body, page, contact, ua)
  values (uid, p_kind, b, left(nullif(btrim(coalesce(p_page, '')), ''), 200),
          left(nullif(btrim(coalesce(p_contact, '')), ''), 100), left(nullif(btrim(coalesce(p_ua, '')), ''), 300));
  if uid is null then insert into public.share_tries (ip) values (me); end if;
end;
$function$;

-- 4 訪問者数: 同じ場所(IP)から1時間に300回より多くは数えない(水増しを減らす。学校のWi-Fiは全員同じIPなので多めに)。search_path をほかの関数と同じ '' に
CREATE OR REPLACE FUNCTION public.count_visit(p_page text, p_src text, p_dev text, p_br text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d date := (now() at time zone 'Asia/Tokyo')::date;
  s text := coalesce(p_src, '');
  me text := 'v:' || public.share_ip();
begin
  if p_page is null or p_page not in ('先生', '選手', '審判', 'Web申込', '監督オーダー', '顧問・コーチ招待', '紹介ページ', '体験-開始', '体験-完了') then return; end if;
  if s not in ('', 'QR', 'LINE', '直接', 'サイト内', '検索', '前のアドレス', 'ほかのサイト') then return; end if;
  if p_dev is null or p_dev not in ('iPhone', 'iPad', 'Android', 'Windows', 'Mac', 'ほか') then return; end if;
  if p_br is null or p_br not in ('Safari', 'Chrome', 'Edge', 'LINE', 'ホーム画面', 'ほか') then return; end if;
  if (select count(*) from public.share_tries where ip = me and at > now() - interval '1 hour') >= 300 then return; end if;
  insert into public.share_tries (ip) values (me);
  insert into public.visit_daily (day, page, src, dev, br, n)
  values (d, p_page, s, p_dev, p_br, 1)
  on conflict (day, page, src, dev, br) do update set n = public.visit_daily.n + 1;
  if random() < 0.005 then
    delete from public.visit_daily where day < d - 180;
    delete from public.share_tries where at < now() - interval '1 day';
  end if;
end;
$function$;
