-- 2026-12-22 データの大きさの上限(セキュリティ点検3番、しだOK 12/22)
-- 悪意のある登録者が、無料プランの容量(500MB)を埋めてアプリを止めるのを防ぐ。
-- いまの一番大きい試合は約66KB、1人の合計は約0.8MB なので、ふつうの使い方では引っかからない。
-- 1) events・roster・backups の1件(data)は 2MB まで
-- 2) 1人の events の合計は 50MB まで
-- 3) roster は1人20件、backups は1人30件まで(新しく作るときだけ数える)
-- 4) データベース全体が 400MB をこえたら、新しく作るのを止める(直すのは続けられる)
-- 元に戻す: /mnt/project-files/nico-security/3-size-limit/backup-rollback.sql
create or replace function public.data_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  sz bigint := octet_length(new.data::text);
  tot bigint;
begin
  if sz > 2000000 then raise exception 'data too large'; end if;
  if tg_op = 'INSERT' and pg_database_size(current_database()) > 400 * 1024 * 1024 then
    raise exception 'storage full';
  end if;
  if tg_table_name = 'events' then
    select coalesce(sum(octet_length(e.data::text)), 0) into tot
      from public.events e where e.user_id = new.user_id and e.id is distinct from new.id;
    if tot + sz > 50000000 then raise exception 'too much data'; end if;
  elsif tg_op = 'INSERT' and tg_table_name = 'roster' then
    if (select count(*) from public.roster r where r.user_id = new.user_id) >= 20 then raise exception 'too many rosters'; end if;
  elsif tg_op = 'INSERT' and tg_table_name = 'backups' then
    if (select count(*) from public.backups b where b.user_id = new.user_id) >= 30 then raise exception 'too many backups'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.data_limits() from public, anon, authenticated;

drop trigger if exists data_limits on public.events;
create trigger data_limits before insert or update of data on public.events for each row execute function public.data_limits();
drop trigger if exists data_limits on public.roster;
create trigger data_limits before insert or update of data on public.roster for each row execute function public.data_limits();
drop trigger if exists data_limits on public.backups;
create trigger data_limits before insert or update of data on public.backups for each row execute function public.data_limits();
