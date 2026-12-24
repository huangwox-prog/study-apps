-- 2026-12-24 顧問・コーチ招待の直し(しださん「全部なおして」12/24)
-- 1) coach_events: 大会(入れ物 tkShell)も返す。招待された先生の画面に主催の名前を出すため(大会の閲覧用コードは勝手に作らない)
-- 2) coach_join: まちがいの回数を、会場のWi-Fi(IP)の選手用・審判用コードと分ける。
--    1人(アカウント)ごとに10分10回、同じIPの顧問・コーチ用コードだけで10分50回。選手のまちがいでは止まらない
-- 元に戻す: /mnt/project-files/nico-coach-fix/backup-rollback.sql
do $$
declare
  f text; d text; o text; n text;
  pairs text[][] := array[
    array['public.coach_events()',
          $a$if d is null or d->>'mode' is distinct from 'practice' then continue; end if;$a$,
          $a$if d is null or (d->>'mode' is distinct from 'practice' and coalesce(d->>'tkShell', 'false') <> 'true') then continue; end if;$a$],
    array['public.coach_events()',
          $a$'share', public.coach_share_code(r.owner, r.event_id),$a$,
          $a$'share', case when d->>'mode' = 'practice' then public.coach_share_code(r.owner, r.event_id) end,$a$],
    array['public.coach_join(text)',
          $a$if (select count(*) from public.share_tries where ip = me and at > now() - interval '10 minutes') >= 10 then$a$,
          $a$if (select count(*) from public.share_tries where ip = 'u:' || uid::text and at > now() - interval '10 minutes') >= 10
     or (select count(*) from public.share_tries where ip = 'c:' || me and at > now() - interval '10 minutes') >= 50 then$a$],
    array['public.coach_join(text)',
          $a$insert into public.share_tries (ip) values (me);$a$,
          $a$insert into public.share_tries (ip) values ('u:' || uid::text), ('c:' || me);$a$]];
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
