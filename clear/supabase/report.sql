-- ============ 不具合・要望の報告 ============
-- アプリの「不具合・要望を送る」から届いたものをためる。
-- 読むのは持ち主だけ(Supabase の Table Editor → reports)。アプリからは送るだけで、読めない。
-- schema.sql のあとに流す。何回流しても壊れない。

create table if not exists public.reports (
  id         bigserial primary key,
  user_id    uuid references auth.users (id) on delete set null, -- ログインしていない人は空
  kind       text not null check (kind in ('bug', 'idea', 'other')), -- 不具合 / 要望 / その他
  body       text not null check (char_length(body) between 1 and 2000),
  page       text check (char_length(page) <= 200),    -- どの画面から送ったか(アプリが自動で入れる)
  contact    text check (char_length(contact) <= 100), -- 返事がほしい人の連絡先(なくてもよい)
  ua         text check (char_length(ua) <= 300),      -- 端末とブラウザ
  done       boolean not null default false,           -- 持ち主が「対応した」の印に使う
  created_at timestamptz not null default now()
);
create index if not exists reports_new on public.reports (created_at desc);
alter table public.reports enable row level security; -- 表には直接さわらせず、下の関数だけを通す

create or replace function public.send_report(p_kind text, p_body text, p_page text, p_contact text, p_ua text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b text := btrim(coalesce(p_body, ''));
begin
  if p_kind not in ('bug', 'idea', 'other') then raise exception 'bad kind'; end if;
  if char_length(b) < 1 or char_length(b) > 2000 then raise exception 'bad body'; end if;
  -- いたずらで大量に送られないように:全体で1分に30件、ログイン中の人は10分に10件まで
  if (select count(*) from public.reports where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'busy';
  end if;
  if uid is not null and (select count(*) from public.reports where user_id = uid and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'busy';
  end if;
  insert into public.reports (user_id, kind, body, page, contact, ua)
  values (uid, p_kind, b, left(nullif(btrim(coalesce(p_page, '')), ''), 200),
          left(nullif(btrim(coalesce(p_contact, '')), ''), 100), left(nullif(btrim(coalesce(p_ua, '')), ''), 300));
end;
$$;
revoke all on function public.send_report(text, text, text, text, text) from public;
grant execute on function public.send_report(text, text, text, text, text) to anon, authenticated;
