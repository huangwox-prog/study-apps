// 不具合・要望(reports 表)が届いたら、持ち主の Gmail に知らせる。
// reports に行が増えると、notify-mail.sql のトリガーがこの関数を呼ぶ。
// 中身は表から読む(呼ばれ方を信用しない)ので、だれかが勝手に呼んでもメールは増えない。
// Secrets(Edge Functions → Secrets)に入れるもの:
//   GMAIL_USER          送り主の Gmail(認証メールと同じ)
//   GMAIL_APP_PASSWORD  その Gmail のアプリパスワード(持ち主が自分で入れる)
//   NOTIFY_TO           知らせを受け取るアドレス
// 「Verify JWT」はオフにして置く(データベースから鍵なしで呼ぶため)。
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@10.6.10"; // 6系の既知の弱点を避けるため最新に(2026-12-22)

const KIND: Record<string, string> = { bug: "不具合", idea: "要望・アイデア", other: "その他", error: "自動のエラー" };

Deno.serve(async () => {
  const user = Deno.env.get("GMAIL_USER"),
    pass = Deno.env.get("GMAIL_APP_PASSWORD"),
    to = Deno.env.get("NOTIFY_TO");
  if (!user || !pass || !to) return new Response("not configured", { status: 500 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // まだ知らせていない報告を取り出して、知らせた印を付ける(2回送らないため)
  const { data, error } = await db.rpc("claim_reports");
  if (error) return new Response(error.message, { status: 500 });
  if (!data || !data.length) return new Response("nothing");
  // Supabase からは 587 番が使えないので、465 番(SSL)で Gmail に送る
  const mail = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  // 送った人は、番号ではなくニックネームと学校・チーム名で出す(profiles 表から読む)
  const ids = [...new Set(data.map((r: any) => r.user_id).filter(Boolean))];
  const who: Record<string, string> = {};
  if (ids.length) {
    const { data: ps } = await db.from("profiles").select("id, nickname, team").in("id", ids);
    for (const p of ps || []) {
      const nn = (p.nickname || "").trim(), tm = (p.team || "").trim();
      who[p.id] = nn && tm ? `${nn}(${tm})` : nn || (tm ? `ニックネームなし(${tm})` : "");
    }
  }
  let sent = 0;
  // 自動のエラーは1件ずつ送らず、まとめて1通にする(claim_reports が24時間に1回だけ渡す)。だれの画面かは書かない
  const errs = data.filter((r: any) => r.kind === "error");
  if (errs.length) {
    const fmt = (t: string) => new Date(t).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
    try {
      await mail.sendMail({
        from: `にこシステム <${user}>`,
        to,
        subject: `【にこシステム】画面のエラーのまとめ(${errs.length}件)`,
        text: [
          `前回のまとめから、画面で起きたエラーが ${errs.length} 件届きました。`,
          "",
          ...errs.map((r: any, i: number) =>
            [`■ ${i + 1}. ${fmt(r.created_at)}`, `画面: ${r.page || "(なし)"}`, `端末: ${r.ua || "(不明)"}`, r.body, `番号: ${r.id}`, ""].join("\n")
          ),
          "(Supabase の Table Editor → reports で見られます)",
        ].join("\n"),
      });
      sent++;
    } catch (e) {
      for (const r of errs) await db.from("reports").update({ notified_at: null }).eq("id", r.id);
      return new Response("send failed: " + String(e), { status: 500 });
    }
  }
  for (const r of data) {
    if (r.kind === "error") continue;
    const kind = KIND[r.kind] || r.kind;
    const when = new Date(r.created_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
    try {
      await mail.sendMail({
        from: `にこシステム <${user}>`,
        to,
        subject: r.kind === "error" ? `【にこシステム】画面でエラーが起きました` : `【にこシステム】${kind}の報告が届きました`,
        text: [
          `種類: ${kind}`,
          `日時: ${when}`,
          `画面: ${r.page || "(なし)"}`,
          `送った人: ${r.user_id ? who[r.user_id] || "ニックネームなしの先生" : "ログインしていない人"}`,
          `連絡先: ${r.contact || "(なし)"}`,
          "",
          "---- 内容 ----",
          r.body,
          "--------------",
          "",
          `端末: ${r.ua || "(不明)"}`,
          `番号: ${r.id}(Supabase の Table Editor → reports で見られます)`,
          ...(r.user_id ? [`アカウント番号: ${r.user_id}`] : []),
        ].join("\n"),
      });
      sent++;
    } catch (e) {
      // 送れなかったものは印を戻して、次の報告のときにもう一度送る
      await db.from("reports").update({ notified_at: null }).eq("id", r.id);
      return new Response("send failed: " + String(e), { status: 500 });
    }
  }
  return new Response("sent " + sent);
});
