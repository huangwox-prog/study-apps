-- score-time.sql を元に戻す(2026-12-29)。順番に流す
-- 0. 先に usage-admin-stats.sql をそのまま流して admin_usage を前の形にもどす(minutes の列を消す前に)
-- 1. share_score / ref_score から足した1行を消す(消したあと md5 が元と同じか確かめる)
do $do$
declare src text;
begin
  src := pg_get_functiondef('public.share_score(text,text,text,jsonb,jsonb)'::regprocedure);
  src := replace(src, chr(10) || '  perform public.score_note(s.user_id, s.event_id, ''p:'' || p_round || '':'' || p_mid, ''p'');', '');
  execute src;
  src := pg_get_functiondef('public.ref_score(text,text,text,jsonb,text,text,jsonb)'::regprocedure);
  src := replace(src, chr(10) || '    perform public.score_note(r.user_id, p_event, p_key, ''r'');', '');
  execute src;
  if md5(pg_get_functiondef('public.share_score(text,text,text,jsonb,jsonb)'::regprocedure)) <> '7e6dab451e3247ef4664e909e73f21fb'
     or md5(pg_get_functiondef('public.ref_score(text,text,text,jsonb,text,text,jsonb)'::regprocedure)) <> '6a4ea71cd007d06b9dc9694a5305d410' then
    raise exception '元の形に戻らない';
  end if;
end $do$;
-- 2. 記録の入れ物を消す
drop function if exists public.score_note(uuid, text, text, text);
drop table if exists public.score_by;
drop function if exists public.add_minutes(int);
alter table public.active_days drop column if exists minutes;
