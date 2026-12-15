// 請求書払い(学校の経費・部費向け)と、領収書・請求書の一覧。説明は ../_billing.md
// action:
//   "start" … 請求書払いで申し込む。宛名(学校名・部名)と送付先メールを受け取り、
//             Stripe の「請求書で払う」定期申し込み(銀行振込。仮想口座あて)を作る
//   "list"  … 自分の請求書・領収書の一覧(支払い済みか、PDF、支払いページ、領収書の材料)
//   "name"  … 宛名を変える(このあと作られる請求書から反映。すでに出した請求書は変わらない)
import Stripe from "npm:stripe@17";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// 発行者の名前と、請求書のいちばん下に出す文(Secrets で変えられる)
const seller = () => Deno.env.get("SELLER_NAME") || "にこシステム運営";
const footer = () =>
  Deno.env.get("INVOICE_FOOTER") ||
  `発行者: ${seller()}\n当方は適格請求書発行事業者ではありません(登録番号はありません)。\n銀行振込のときは、この請求書に書かれた振込先(お客さま専用の口座)にお振り込みください。`;
const clean = (s: unknown, n: number) =>
  String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const okMail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 254;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const key = Deno.env.get("STRIPE_SECRET_KEY"),
    price = Deno.env.get("STRIPE_PRICE_INVOICE") || Deno.env.get("STRIPE_PRICE");
  if (!key || !price) return json({ error: "not configured" }, 500);
  // だれが押したか(ログインの鍵から本人を確かめる。画面から送られた id は信用しない)
  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await asUser.auth.getUser();
  const user = u && u.user;
  if (!user) return json({ error: "login" }, 401);
  let body: any = {};
  try {
    body = await req.json();
  } catch (_e) {}
  const action = String(body.action || "list");
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: prof } = await admin.from("profiles").select("stripe_customer_id,is_subscribed").eq("id", user.id).maybeSingle();
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  let customer = (prof && prof.stripe_customer_id) || "";

  try {
    if (action === "list") {
      if (!customer) return json({ name: "", items: [] });
      const c = (await stripe.customers.retrieve(customer)) as Stripe.Customer;
      const inv = await stripe.invoices.list({ customer, limit: 24, expand: ["data.charge"] });
      const items = inv.data
        .filter((i) => i.status !== "draft" && i.status !== "void")
        .map((i) => {
          const ch = i.charge && typeof i.charge !== "string" ? (i.charge as Stripe.Charge) : null;
          const paidAt = i.status_transitions && i.status_transitions.paid_at;
          const line = i.lines && i.lines.data && i.lines.data[0];
          return {
            id: i.id,
            number: i.number || "",
            status: i.status, // open(未払い) / paid(支払い済み) / uncollectible
            amount: i.status === "paid" ? i.amount_paid : i.amount_due,
            currency: i.currency,
            created: i.created * 1000,
            due: i.due_date ? i.due_date * 1000 : null,
            paid_at: paidAt ? paidAt * 1000 : null,
            period_start: line && line.period ? line.period.start * 1000 : null,
            period_end: line && line.period ? line.period.end * 1000 : null,
            name: i.customer_name || "",
            how: i.collection_method === "send_invoice" ? "invoice" : "card",
            pdf: i.invoice_pdf || "",
            page: i.hosted_invoice_url || "",
            receipt: (ch && ch.receipt_url) || "",
          };
        });
      return json({ name: c.deleted ? "" : c.name || "", email: c.deleted ? "" : c.email || "", seller: seller(), items });
    }

    if (action === "name") {
      const name = clean(body.name, 80);
      if (!customer) return json({ error: "no customer" }, 404);
      await stripe.customers.update(customer, { name: name || "", preferred_locales: ["ja"] });
      return json({ ok: true, name });
    }

    if (action === "start") {
      const name = clean(body.name, 80),
        email = clean(body.email, 254) || user.email || "";
      if (!name) return json({ error: "name" }, 400);
      if (!okMail(email)) return json({ error: "email" }, 400);
      if (prof && prof.is_subscribed) return json({ error: "already" }, 409);
      // Stripe の「お客さま」を1人1つだけ作る
      if (!customer) {
        const c = await stripe.customers.create({
          email,
          name,
          preferred_locales: ["ja"],
          invoice_settings: { footer: footer() },
          metadata: { user_id: user.id },
        });
        customer = c.id;
        const { error: e1 } = await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
        if (e1) return json({ error: "db: " + e1.message }, 500);
      } else {
        await stripe.customers.update(customer, { email, name, preferred_locales: ["ja"], invoice_settings: { footer: footer() } });
      }
      // もう申し込みが動いていたら、二重に作らない(画面の表示が遅れているときのため)
      const subs = await stripe.subscriptions.list({ customer, status: "all", limit: 10 });
      if (subs.data.some((s) => !["canceled", "incomplete_expired"].includes(s.status))) return json({ error: "already" }, 409);
      // 初期メンバー価格は、カード払いと同じ決まり(EARLY_UNTIL より前に登録した人)
      const early = Deno.env.get("STRIPE_PRICE_EARLY"),
        until = Deno.env.get("EARLY_UNTIL");
      const usePrice = !Deno.env.get("STRIPE_PRICE_INVOICE") && early && until && new Date(user.created_at) < new Date(until) ? early : price;
      const days = Math.min(60, Math.max(7, Number(Deno.env.get("INVOICE_DAYS")) || 30));
      const sub = await stripe.subscriptions.create(
        {
          customer,
          items: [{ price: usePrice }],
          collection_method: "send_invoice",
          days_until_due: days,
          payment_settings: {
            // 銀行振込(お客さま専用の振込先が請求書に出る)と、請求書のページからのカード払い
            payment_method_types: ["customer_balance", "card"],
            payment_method_options: { customer_balance: { funding_type: "bank_transfer", bank_transfer: { type: "jp_bank_transfer" } } },
          },
          metadata: { user_id: user.id, pay: "invoice" },
        },
      );
      // 会員の状態は stripe-webhook が書く(ここでは書かない)
      const li = sub.latest_invoice;
      let page = "",
        pdf = "";
      if (li) {
        const inv = typeof li === "string" ? await stripe.invoices.retrieve(li) : li;
        page = inv.hosted_invoice_url || "";
        pdf = inv.invoice_pdf || "";
      }
      return json({ ok: true, page, pdf, days });
    }
    return json({ error: "action" }, 400);
  } catch (e) {
    return json({ error: "stripe: " + String((e && (e as any).message) || e).slice(0, 200) }, 502);
  }
});
