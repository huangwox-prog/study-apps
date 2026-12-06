-- ============ 自動で動く仕組み(トリガー)を、外から直接呼べないようにする ============
-- Supabase の点検(Security Advisor)で出た注意への対応。2026-12-07 に本番へ流し済み。
-- トリガーとして動くのには影響しない(呼ぶ権限は、トリガーが動くときには見られない)。
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.notices_on_chat() from public, anon, authenticated;
revoke execute on function public.notices_on_coach() from public, anon, authenticated;
revoke execute on function public.reports_ping() from public, anon, authenticated;
