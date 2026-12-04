// 「お支払い・解約の管理」: Stripe のカスタマーポータル(解約・カードの変更・領収書)の URL を返す。説明は ../_billing.md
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
    app = Deno.env.get("APP_URL");
  if (!key || !app) return json({ error: "not configured" }, 500);
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  const user = u && u.user;
  if (!user) return json({ error: "login" }, 401);
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: prof } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).maybeSingle();
  if (!prof || !prof.stripe_customer_id) return json({ error: "no customer" }, 404);
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  const s = await stripe.billingPortal.sessions.create({ customer: prof.stripe_customer_id, return_url: app, locale: "ja" });
  return json({ url: s.url });
});
