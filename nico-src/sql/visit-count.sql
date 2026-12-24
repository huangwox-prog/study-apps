-- 訪問者数を日ごとに数える(2026-12-24)。画面の src/count.js が count_visit() を呼ぶ
-- 残すのは「日・画面の種類・入口・端末・ブラウザ」ごとの件数だけ。人・端末・IPアドレス・URLのコードは残さない
-- 決めた言葉以外が来たら何もしない(いたずらで行が増えないように)。180日より前の行は、ときどき消す
-- 元に戻すときは visit-count-rollback.sql

create table if not exists public.visit_daily (
  day  date    not null,
  page text    not null,
  src  text    not null default '',
  dev  text    not null,
  br   text    not null,
  n    integer not null default 0,
  primary key (day, page, src, dev, br)
);
alter table public.visit_daily enable row level security;
-- ポリシーは作らない = 画面(ログインしていない人・ログイン中の先生)からは読めない・書けない。書くのは下の関数だけ
revoke all on table public.visit_daily from anon, authenticated;

create or replace function public.count_visit(p_page text, p_src text, p_dev text, p_br text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d date := (now() at time zone 'Asia/Tokyo')::date;
  s text := coalesce(p_src, '');
begin
  if p_page is null or p_page not in ('先生', '選手', '審判', 'Web申込', '監督オーダー', '顧問・コーチ招待', '紹介ページ', '体験-開始', '体験-完了') then return; end if;
  if s not in ('', 'QR', 'LINE', '直接', 'サイト内', '検索', '前のアドレス', 'ほかのサイト') then return; end if;
  if p_dev is null or p_dev not in ('iPhone', 'iPad', 'Android', 'Windows', 'Mac', 'ほか') then return; end if;
  if p_br is null or p_br not in ('Safari', 'Chrome', 'Edge', 'LINE', 'ホーム画面', 'ほか') then return; end if;
  insert into public.visit_daily (day, page, src, dev, br, n)
  values (d, p_page, s, p_dev, p_br, 1)
  on conflict (day, page, src, dev, br) do update set n = public.visit_daily.n + 1;
  if random() < 0.005 then
    delete from public.visit_daily where day < d - 180;
  end if;
end;
$$;
revoke all on function public.count_visit(text, text, text, text) from public;
grant execute on function public.count_visit(text, text, text, text) to anon, authenticated;
