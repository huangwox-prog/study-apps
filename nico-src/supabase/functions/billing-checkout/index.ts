// 「有料会員になる」: ログイン中の人に Stripe の支払い画面(Checkout)の URL を返す。説明は ../_billing.md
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
  const key = Deno.env.get("STRIPE_SECRET_KEY"),
    price = Deno.env.get("STRIPE_PRICE"),
    app = Deno.env.get("APP_URL");
  if (!key || !price || !app) return json({ error: "not configured" }, 500);
  // だれが押したか(ログインの鍵から本人を確かめる。画面から送られた id は信用しない)
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  const user = u && u.user;
  if (!user) return json({ error: "login" }, 401);
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: prof } = await admin.from("profiles").select("stripe_customer_id,is_subscribed").eq("id", user.id).maybeSingle();
  if (prof && prof.is_subscribed) return json({ error: "already" }, 409);
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  // Stripe の「お客さま」を1人1つだけ作る
  let customer = prof && prof.stripe_customer_id;
  if (!customer) {
    const c = await stripe.customers.create({ email: user.email || undefined, preferred_locales: ["ja"], metadata: { user_id: user.id } });
    customer = c.id;
    const { error: e1 } = await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
    if (e1) return json({ error: "db: " + e1.message }, 500);
  }
  // 初期メンバー価格: EARLY_UNTIL より前に登録した人
  const early = Deno.env.get("STRIPE_PRICE_EARLY"),
    until = Deno.env.get("EARLY_UNTIL");
  const usePrice = early && until && new Date(user.created_at) < new Date(until) ? early : price;
  const s = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price: usePrice, quantity: 1 }],
    client_reference_id: user.id,
    subscription_data: { metadata: { user_id: user.id } },
    locale: "ja",
    success_url: app + "?billing=done",
    cancel_url: app + "?billing=cancel",
  });
  return json({ url: s.url });
});
