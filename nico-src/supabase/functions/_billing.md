# 課金(Stripe)の Edge Functions

- `billing-checkout` … 「有料会員になる」。Stripe の支払い画面(Checkout)の URL を返す。Verify JWT: オン(ログイン中の人だけ)
- `billing-portal` … 「お支払い・解約の管理」。Stripe のカスタマーポータル(解約・カードの変更・領収書)の URL を返す。Verify JWT: オン
- `billing-invoice` … 請求書払い(学校の経費・部費向け)と、領収書・請求書の一覧。Verify JWT: オン。`action` で動きを分ける:
  - `start` … 宛名(学校名・部名)と送付先メールで Stripe の「請求書で払う」定期申し込み(`collection_method: send_invoice`、30日以内)を作る。払い方は銀行振込(`customer_balance` → `jp_bank_transfer`。お客さまごとの仮想口座が請求書に出る)と、請求書のページからのカード。申し込んだときから `active` なので、すぐ有料会員になる(会員の状態を書くのは今までどおり `stripe-webhook`)。期限を過ぎて払われないと `past_due` などになり、会員でなくなる。
  - `list` … 請求書の一覧(金額・期間・支払い済みか・請求書PDF・支払いページ)。画面で、支払い済みのものは日本式の領収書(宛名・但し書き・発行者)を印刷できる。
  - `name` … 宛名を変える(このあと作る請求書から反映)。
- `stripe-webhook` … Stripe からの知らせを受けて `profiles.is_subscribed` などを書き換える。**ここだけが会員の状態を書く**。署名を確かめてから受け付ける。Verify JWT: オフ(Stripe は鍵を持っていないため)

Secrets(Edge Functions → Secrets)。値はすべて持ち主が自分で入れる:
- `STRIPE_SECRET_KEY` … Stripe の秘密鍵(テスト中は `sk_test_…`)
- `STRIPE_WEBHOOK_SECRET` … Webhook の署名の鍵(`whsec_…`)
- `STRIPE_PRICE` … 月500円の Price の id(`price_…`)
- `STRIPE_PRICE_EARLY` … 初期メンバー価格の Price の id(なくてもよい)
- `EARLY_UNTIL` … この日時より前に登録した人を初期メンバーにする(例 `2027-01-01T00:00:00+09:00`、なくてもよい)
- `STRIPE_PRICE_INVOICE` … 請求書払いだけ別の Price(年払いなど)にするとき(なくてもよい。ないときは `STRIPE_PRICE`)
- `INVOICE_DAYS` … 請求書のお支払い期限の日数(なくてもよい。7〜60、ふつうは30)
- `SELLER_NAME` … 請求書・領収書の発行者名(なくてもよい。ないときは「にこシステム運営」)
- `INVOICE_FOOTER` … 請求書のいちばん下の文(なくてもよい。ないときは発行者名と「適格請求書発行事業者ではありません」)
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

## 領収書・請求書(2026-12-15)
- インボイス制度の登録番号はない(適格請求書発行事業者ではない)。請求書の下の文と、画面で印刷する領収書に「登録番号はありません」と書く。消費税を分けて書かない(税込の金額だけ)。
- 請求書の PDF の発行者名・住所は、Stripe のアカウントの「公開情報」(ビジネス名・サポート用の住所など)から出る。ここはダッシュボードでしか変えられない。本番にするときに、発行者名を「にこシステム運営」にして、自宅の住所が出ないか必ず見本の請求書で確かめる。
- 銀行振込を使うには、Stripe の「決済手段」の設定で銀行振込(日本)をオンにする必要がある(テスト環境・本番それぞれ)。オンでないと `start` が Stripe のエラーになる。
- カード払いの人の Stripe からのメールの領収書は、ダッシュボードの 設定 → カスタマーへのメール → 「支払い成功」をオンにすると届く(API では変えられない)。画面の「領収書・請求書」からも印刷できる。
- テスト: Stripe のテスト環境で、請求書払いのお客さまの画面から「入金をシミュレーション」を押すと、支払い済みになる。
