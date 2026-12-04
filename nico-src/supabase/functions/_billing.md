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
