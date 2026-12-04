// 「アカウントを削除する」: ログイン中の本人のアカウントと、アカウントに保存したデータを全部消す。
// 有料会員なら、先に Stripe の定期支払いをその場で止める(このあと請求されないように)。
// データは auth.users を消すと、つながっている表(events・roster・shares・profiles など)も一緒に消える(on delete cascade)。
// 不具合・要望の報告(reports)は、だれが送ったかの印だけ消えて、中身は残る(on delete set null)。
// Secrets: STRIPE_SECRET_KEY(課金を使っていないときは無くてもよい)。Verify JWT はオンのまま。
import Stripe from "npm:stripe@17";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch (_) {}
  // 押し間違いで消えないように、画面で「削除」と入れたときだけ受け付ける
  if (body.confirm !== "削除") return json({ error: "confirm" }, 400);
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  const user = u && u.user;
  if (!user) return json({ error: "login" }, 401);
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // 有料会員なら、定期支払いを止める(止められなかったら消さない。お金だけ取られ続けるのを防ぐ)
  const { data: prof } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).maybeSingle();
  const cus = prof && prof.stripe_customer_id;
  if (cus) {
    const key = Deno.env.get("STRIPE_SECRET_KEY");
    if (!key) return json({ error: "billing not configured" }, 500);
    try {
      const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
      const subs = await stripe.subscriptions.list({ customer: cus, status: "all", limit: 20 });
      for (const s of subs.data) {
        if (["active", "trialing", "past_due", "unpaid", "incomplete"].includes(s.status)) {
          await stripe.subscriptions.cancel(s.id);
        }
      }
    } catch (e) {
      console.error("stripe cancel failed", e);
      return json({ error: "billing" }, 502);
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("delete failed", error);
    return json({ error: "delete" }, 500);
  }
  return json({ ok: true });
});
