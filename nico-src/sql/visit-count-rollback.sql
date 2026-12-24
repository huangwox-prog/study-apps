-- visit-count.sql を元に戻す(数えた件数も消える)
drop function if exists public.count_visit(text, text, text, text);
drop table if exists public.visit_daily;
