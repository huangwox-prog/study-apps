-- ============ 画面のエラーを自動で知らせる ============
-- 使っている人の画面でエラーが起きたら、アプリが自動で reports(kind = 'error')に送る。
-- 届くと notify-mail.sql のしくみで、持ち主の Gmail に知らせが来る。
-- report.sql・notify-mail.sql のあとに流す。何回流しても壊れない。

-- 種類に「error」を足す
alter table public.reports drop constraint if exists reports_kind_check;
alter table public.reports add constraint reports_kind_check check (kind in ('bug', 'idea', 'other', 'error'));

-- 人が送る報告(不具合・要望・アイデア)。自動のエラーは数に入れない
create or replace function public.send_report(p_kind text, p_body text, p_page text, p_contact text, p_ua text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
begin
  if p_kind not in ('bug', 'idea', 'other') then raise exception 'bad kind'; end if;
  if char_length(b) < 1 or char_length(b) > 2000 then raise exception 'bad body'; end if;
  -- いたずらで大量に送られないように:全体で1分に30件、ログイン中の人は10分に10件まで
  if (select count(*) from public.reports where kind <> 'error' and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'busy';
  end if;
  if uid is not null and (select count(*) from public.reports where kind <> 'error' and user_id = uid and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'busy';
  end if;
  insert into public.reports (user_id, kind, body, page, contact, ua)
  values (uid, p_kind, b, left(nullif(btrim(coalesce(p_page, '')), ''), 200),
          left(nullif(btrim(coalesce(p_contact, '')), ''), 100), left(nullif(btrim(coalesce(p_ua, '')), ''), 300));
end;
$$;

-- 自動のエラー。メールが山のように来ないように:
--   同じ中身は1日に1回だけ / 全体で1時間に20件まで / 1人1時間に5件まで。あふれた分は黙って捨てる
create or replace function public.send_error(p_body text, p_page text, p_ua text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b text := left(btrim(coalesce(p_body, '')), 2000);
begin
  if char_length(b) < 1 then return; end if;
  if exists (select 1 from public.reports where kind = 'error' and body = b and created_at > now() - interval '1 day') then return; end if;
  if (select count(*) from public.reports where kind = 'error' and created_at > now() - interval '1 hour') >= 20 then return; end if;
  if uid is not null and (select count(*) from public.reports where kind = 'error' and user_id = uid and created_at > now() - interval '1 hour') >= 5 then return; end if;
  insert into public.reports (user_id, kind, body, page, ua)
  values (uid, 'error', b, left(nullif(btrim(coalesce(p_page, '')), ''), 200), left(nullif(btrim(coalesce(p_ua, '')), ''), 300));
end;
$$;
revoke all on function public.send_error(text, text, text) from public;
grant execute on function public.send_error(text, text, text) to anon, authenticated;
