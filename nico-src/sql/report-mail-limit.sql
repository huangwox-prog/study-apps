-- 2026-12-22 報告メールの送りすぎ対策(セキュリティ点検2番、しだOK 12/22)
-- 1) 自動のエラーは1件ずつメールしない。24時間に1回、まだ知らせていない分をまとめて1通(report-notify がまとめる)
-- 2) 不具合・要望のメールは、全体で24時間に50通まで。超えた分は表には残り、次の日の知らせで送る
-- 3) ログイン中の人の不具合・要望は、1日30件まで(前からの 10分10件・全体1分30件 はそのまま)
-- 元に戻す: /mnt/project-files/nico-security/2-report-mail/backup-rollback.sql
create or replace function public.claim_reports()
returns setof public.reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  left_n int := greatest(0, 50 - (select count(*) from public.reports where kind <> 'error' and notified_at > now() - interval '1 day'))::int;
  err_ok boolean := not exists (select 1 from public.reports where kind = 'error' and notified_at > now() - interval '1 day');
begin
  return query
  with a as (
    select id from public.reports where notified_at is null and kind <> 'error'
    order by id limit least(20, left_n) for update skip locked
  ), b as (
    select id from public.reports where notified_at is null and kind = 'error' and err_ok
    order by id limit 100 for update skip locked
  )
  update public.reports r set notified_at = now()
  where r.id in (select id from a union all select id from b)
  returning r.*;
end;
$$;
revoke all on function public.claim_reports() from public, anon, authenticated;
grant execute on function public.claim_reports() to service_role;

create or replace function public.send_report(p_kind text, p_body text, p_page text, p_contact text, p_ua text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
begin
  if p_kind not in ('bug', 'idea', 'other') then raise exception 'bad kind'; end if;
  if char_length(b) < 1 or char_length(b) > 2000 then raise exception 'bad body'; end if;
  -- いたずらで大量に送られないように:全体で1分に30件、ログイン中の人は10分に10件・1日30件まで
  if (select count(*) from public.reports where kind <> 'error' and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'busy';
  end if;
  if uid is not null and (
       (select count(*) from public.reports where kind <> 'error' and user_id = uid and created_at > now() - interval '10 minutes') >= 10
    or (select count(*) from public.reports where kind <> 'error' and user_id = uid and created_at > now() - interval '1 day') >= 30) then
    raise exception 'busy';
  end if;
  insert into public.reports (user_id, kind, body, page, contact, ua)
  values (uid, p_kind, b, left(nullif(btrim(coalesce(p_page, '')), ''), 200),
          left(nullif(btrim(coalesce(p_contact, '')), ''), 100), left(nullif(btrim(coalesce(p_ua, '')), ''), 300));
end;
$$;
revoke all on function public.send_report(text, text, text, text, text) from public, anon;
grant execute on function public.send_report(text, text, text, text, text) to authenticated;
