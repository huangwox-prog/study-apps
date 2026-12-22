-- 2026-12-22 コードの期限(セキュリティ点検・低リスク、しだOK 12/22)
-- 選手用コードと同じく、試合・大会の日から30日たったコードは使えなくする。日付を今日にすると、また使える。日付がなければ今までどおり。
--  顧問・コーチ用コード(coach_join)、審判用コード(ref_find)、団体戦のオーダー用コード(order_get / order_submit)
-- 申込用コード(entry_forms)は締め切りがあるので変えない。
-- 元に戻す: /mnt/project-files/nico-security/L3-code-expiry/backup-rollback.sql
create or replace function public.taikai_alive(p_user uuid, p_tid text)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select coalesce((
    select case when e.data->>'date' ~ '^\d{4}-\d{2}-\d{2}$'
                then (e.data->>'date')::date >= (now() at time zone 'Asia/Tokyo')::date - 30
                else true end
    from public.events e
    where e.user_id = p_user and e.data->>'tkShell' = 'true' and e.data->'taikai'->>'id' = p_tid
    limit 1), true)
$$;
revoke all on function public.taikai_alive(uuid, text) from public, anon, authenticated;

-- 大会の種目なら大会の日、そうでなければその試合の日で決める
create or replace function public.code_alive(p_user uuid, p_event text)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select case when t.tid is not null and t.tid <> '' then public.taikai_alive(p_user, t.tid) else public.share_alive(p_user, p_event) end
  from (select (select e.data->'taikai'->>'id' from public.events e where e.user_id = p_user and e.id = p_event) as tid) t
$$;
revoke all on function public.code_alive(uuid, text) from public, anon, authenticated;

do $$
declare
  f text; d text; o text; n text;
  pairs text[][] := array[
    array['public.coach_join(text)',
          'select * into k from public.coach_codes where code = p_code;',
          'select * into k from public.coach_codes where code = p_code and public.code_alive(user_id, event_id);'],
    array['public.ref_find(text)',
          'select * into r from public.ref_codes where code = p_code and enabled;',
          'select * into r from public.ref_codes where code = p_code and enabled and public.taikai_alive(user_id, taikai_id);'],
    array['public.order_get(text)',
          'select * into o from public.order_codes where code = p_code and enabled;',
          'select * into o from public.order_codes where code = p_code and enabled and public.code_alive(user_id, event_id);'],
    array['public.order_submit(text,text,jsonb)',
          'select * into o from public.order_codes where code = p_code and enabled;',
          'select * into o from public.order_codes where code = p_code and enabled and public.code_alive(user_id, event_id);']];
  i int;
begin
  for i in 1 .. array_length(pairs, 1) loop
    f := pairs[i][1]; o := pairs[i][2]; n := pairs[i][3];
    d := pg_get_functiondef(f::regprocedure);
    if position(n in d) > 0 then continue; end if;
    if position(o in d) = 0 then raise exception 'pattern not found in %', f; end if;
    execute replace(d, o, n);
  end loop;
end $$;
