// Stripe からの知らせを受けて、会員の状態(profiles)を書き換える。会員の状態を書くのはここだけ。説明は ../_billing.md
// 署名(Stripe-Signature)を確かめてから受け付ける。確かめられないものは 400 で断る
import Stripe from "npm:stripe@17";
import { createClient } from "npm:@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", { httpClient: Stripe.createFetchHttpClient() });
const crypto = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const sig = req.headers.get("Stripe-Signature");
  if (!secret || !sig) return new Response("bad", { status: 400 });
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, sig, secret, undefined, crypto);
  } catch (_e) {
    return new Response("bad signature", { status: 400 });
  }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // 申し込みの状態を、Stripe から取り直して書く(知らせの順番が前後しても、いつも最新になる)
  const save = async (subId: string) => {
    const sub = await stripe.subscriptions.retrieve(subId);
    const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const on = sub.status === "active" || sub.status === "trialing";
    const end = (sub as any).current_period_end ?? (sub.items?.data?.[0] as any)?.current_period_end;
    const row = {
      is_subscribed: on,
      subscription_status: sub.status + (sub.cancel_at_period_end ? ":canceling" : ""),
      current_period_end: end ? new Date(end * 1000).toISOString() : null,
    };
    const { data, error } = await admin.from("profiles").update(row).eq("stripe_customer_id", customer).select("id");
    if (error) throw new Error("db: " + error.message); // 500 を返して、Stripe にもう一度送ってもらう
    // まだ customer が結びついていなければ、申し込みに付けた user_id で結ぶ
    if ((!data || !data.length) && sub.metadata && sub.metadata.user_id) {
      const { error: e2 } = await admin.from("profiles").update({ ...row, stripe_customer_id: customer }).eq("id", sub.metadata.user_id);
      if (e2) throw new Error("db: " + e2.message);
    }
  };
  try {
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.subscription) await save(typeof s.subscription === "string" ? s.subscription : s.subscription.id);
    } else if (event.type.startsWith("customer.subscription.")) {
      await save((event.data.object as Stripe.Subscription).id);
    }
  } catch (e) {
    // 500 を返すと、Stripe があとでもう一度送ってくれる
    return new Response("error: " + String(e), { status: 500 });
  }
  return new Response("ok");
});
