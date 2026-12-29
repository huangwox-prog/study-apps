-- usage-admin.sql を元に戻す(管理画面と「使った日」の記録をやめる)。ほかの表・関数には触らない
drop function if exists public.admin_usage(text);
drop function if exists public.admin_set_password(text, text);
drop function if exists public.admin_check(text);
drop table if exists public.admin_tries;
drop table if exists public.admin_secret;
drop function if exists public.touch_active();
drop table if exists public.active_days;
