-- ============ 課金(Stripe)の受け口に、profiles を書き換える権限を渡す ============
-- Edge Function(billing-checkout・stripe-webhook)は service_role で profiles を読み書きする。
-- schema.sql では profiles に service_role の権限を付けていなかったので、ここで付ける。
-- 画面(anon・authenticated)には付けない(会員の状態を自分で書き換えられないように)。何回流しても壊れない。
grant select, insert, update on public.profiles to service_role;
