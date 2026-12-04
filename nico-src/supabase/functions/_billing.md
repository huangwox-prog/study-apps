# 課金(Stripe)の Edge Functions

- `billing-checkout` … 「有料会員になる」。Stripe の支払い画面(Checkout)の URL を返す。Verify JWT: オン(ログイン中の人だけ)
- `billing-portal` … 「お支払い・解約の管理」。Stripe のカスタマーポータル(解約・カードの変更・領収書)の URL を返す。Verify JWT: オン
- `stripe-webhook` … Stripe からの知らせを受けて `profiles.is_subscribed` などを書き換える。**ここだけが会員の状態を書く**。署名を確かめてから受け付ける。Verify JWT: オフ(Stripe は鍵を持っていないため)

Secrets(Edge Functions → Secrets)。値はすべて持ち主が自分で入れる:
- `STRIPE_SECRET_KEY` … Stripe の秘密鍵(テスト中は `sk_test_…`)
- `STRIPE_WEBHOOK_SECRET` … Webhook の署名の鍵(`whsec_…`)
- `STRIPE_PRICE` … 月500円の Price の id(`price_…`)
- `STRIPE_PRICE_EARLY` … 初期メンバー価格の Price の id(なくてもよい)
- `EARLY_UNTIL` … この日時より前に登録した人を初期メンバーにする(例 `2027-01-01T00:00:00+09:00`、なくてもよい)
- `APP_URL` … 支払いのあとに戻る先(`https://huangwox-prog.github.io/study-apps/nico/`)

Stripe の Webhook の送り先: `https://wcpksigsukcpljazeomp.supabase.co/functions/v1/stripe-webhook`
送るイベント: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`

## いまの設定(2026-12-04、テストモード=サンドボックス)
- Stripe のサンドボックス(`acct_1UiRnNFS5ogG7RKW`)に商品「にこシステム 有料会員」月500円(`price_1UiukOFS5ogG7RKWDKWG169y`)。
- Webhook の送り先「elegant-breeze」(`we_1UiulzFS5ogG7RKWEIRZ2a1H`)。4つのイベント。
- Supabase の Secrets: `STRIPE_SECRET_KEY`(sk_test)・`STRIPE_WEBHOOK_SECRET`・`STRIPE_PRICE`・`APP_URL` は入れた。初期メンバー価格はまだ。
- `supabase/billing.sql`(profiles を service_role が書き換える権限)を流してある。これがないと Webhook は 200 を返しても会員にならない(12/4 に見つけて直した)。
- 12/4 にテストカードで申し込み → 有料会員になる → 「お支払い・解約の管理」で Stripe のポータルが開くところまで確認した。
- カスタマーポータルの設定は、Stripe の画面で作らなくても、`billing-portal` が最初に呼ばれたときに作る。
- 本番(お金を本当にもらう)にするとき: Stripe の本人確認と口座 → 本番の商品・Webhook を作り直す → Secrets を本番の鍵に入れ替える → `BILLING_ON = true`。
