-- ============ 自動で動く仕組み(トリガー)を、外から直接呼べないようにする ============
-- Supabase の点検(Security Advisor)で出た注意への対応。2026-12-07 に本番へ流し済み。
-- トリガーとして動くのには影響しない(呼ぶ権限は、トリガーが動くときには見られない)。
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.notices_on_chat() from public, anon, authenticated;
revoke execute on function public.notices_on_coach() from public, anon, authenticated;
revoke execute on function public.reports_ping() from public, anon, authenticated;

-- ============ 要望・不具合の報告は、ログインしている人だけ(2026-12-07 に本番へ流し済み) ============
-- アプリの画面でも、ログインしていない人には「ログインしてください」と出している。
revoke execute on function public.send_report(text, text, text, text, text) from public, anon;
grant execute on function public.send_report(text, text, text, text, text) to authenticated;
