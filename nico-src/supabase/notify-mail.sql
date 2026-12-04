-- ============ 不具合・要望を Gmail に知らせる ============
-- report.sql のあとに流す。先に Edge Function「report-notify」を置いておく(functions/report-notify/index.ts)。
-- 何回流しても壊れない。

-- 知らせたかどうかの印
alter table public.reports add column if not exists notified_at timestamptz;

-- まだ知らせていない報告を取り出して、印を付ける(同時に呼ばれても2回送らない)。Edge Function だけが使える
create or replace function public.claim_reports()
returns setof public.reports language sql security definer set search_path = '' as $$
  update public.reports set notified_at = now()
  where id in (select id from public.reports where notified_at is null order by id limit 20 for update skip locked)
  returning *;
$$;
revoke all on function public.claim_reports() from public, anon, authenticated;
grant execute on function public.claim_reports() to service_role;

-- 報告が増えたら Edge Function を呼ぶ(pg_net で裏で送るので、送る人を待たせない)
create extension if not exists pg_net with schema extensions;
create or replace function public.reports_ping()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://wcpksigsukcpljazeomp.supabase.co/functions/v1/report-notify',
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return null;
end;
$$;
drop trigger if exists reports_ping on public.reports;
create trigger reports_ping after insert on public.reports for each statement execute function public.reports_ping();
