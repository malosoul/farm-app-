// AI 用の Edge Function（Supabase 上で動くサーバー側の処理）。
// - Gemini の API キーはここ（Supabase の Secrets）にだけ置く。ブラウザには出さない。
// - ログイン中で、どこかの農場のメンバーである人だけが使える。
// - 1人1日50回まで（consume_ai_quota）。
// - ブラウザからは「用途」と材料だけを受け取り、指示文（プロンプト）はここで組み立てる。
//   （キーを自由な用途に使われないようにするため）
//
// 必要な Secrets：GEMINI_API_KEY（必須）、GEMINI_MODEL（任意。既定は gemini-flash-latest）
// デプロイ：supabase functions deploy ai

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const REGION = "兵庫県豊岡市（但馬地域。冬は雪が多く寒冷、日本海側気候）";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, max).trim();
const lines = (v: unknown, n: number, max: number) =>
  (Array.isArray(v) ? v : []).slice(-n).map((x) => clean(x, max)).filter(Boolean);

function buildPrompt(body: Record<string, unknown>): string | null {
  switch (body.task) {
    case "planting": {
      const crop = clean(body.crop, 40);
      if (!crop) return null;
      return `あなたは日本の農業専門家です。${REGION}の農家からの質問に答えてください。
野菜・ハーブ名：「${crop}」
次の形の JSON だけを返してください：
{"name":"作物名","difficulty":"初級|中級|上級","house":{"sowing":"播種時期","transplant":"定植時期","harvest":"収穫時期","notes":"ハウス栽培のポイント50字以内"},"field":{"sowing":"播種時期","transplant":"定植時期","harvest":"収穫時期","notes":"露地栽培のポイント50字以内"},"tip":"但馬地域ならではのアドバイス80字以内"}
定植しない作物は transplant を「直播」にしてください。時期は「3月中旬〜4月上旬」のように書いてください。`;
    }
    case "pesticide": {
      const name = clean(body.name, 60);
      if (!name) return null;
      return `あなたは日本の農薬の専門家です。次の農薬について、分かる範囲で JSON だけを返してください。分からない項目は空文字にしてください（推測で埋めないこと）。
農薬名：「${name}」
{"fracCode":"FRACコード（殺菌剤のとき）","iracCode":"IRACコード（殺虫剤のとき）","maxUses":"年間（本剤の）使用回数の上限。数字のみ","preharvest":"収穫前日数。数字のみ","applicableCrops":["適用作物"],"pests":"主な対象病害虫（読点区切り）","memo":"特記事項50字以内"}`;
    }
    case "advice": {
      const diary = lines(body.diary, 80, 160);
      const shipment = lines(body.shipment, 60, 120);
      if (diary.length === 0 && shipment.length === 0) return null;
      const today = clean(body.today, 10);
      return `あなたは${REGION}の小規模農家を支える、経験豊富な営農指導員です。今日は${today}です。
以下はこの農家の最近60日の作業日誌と出荷記録です。内容をふまえ、これから2週間に役立つ具体的な助言をしてください。
農薬の使用は、登録内容（使用回数・収穫前日数）を守るよう注意を促してください。記録にないことを断定しないでください。
次の形の JSON だけを返してください：
{"summary":"最近の状況のまとめ（100字以内）","advice":["助言（各60字以内、3〜5個）"]}

[作業日誌]
${diary.join("\n") || "（なし）"}

[出荷記録]
${shipment.join("\n") || "（なし）"}`;
    }
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST だけ受け付けます" }, 405);

  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "サーバーに AI のキーが設定されていません（管理者に連絡してください）" }, 500);

  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData } = await sb.auth.getUser();
  if (!userData?.user) return json({ error: "ログインが必要です" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "リクエストの形式が正しくありません" }, 400);
  }
  const prompt = buildPrompt(body);
  if (!prompt) return json({ error: "内容が空か、対応していない用途です" }, 400);

  const { data: ok, error: qErr } = await sb.rpc("consume_ai_quota");
  if (qErr) return json({ error: "利用回数を確認できませんでした" }, 500);
  if (!ok) return json({ error: "今日の AI の利用回数（50回）を超えました。明日また使えます" }, 429);

  const model = Deno.env.get("GEMINI_MODEL") || "gemini-flash-latest";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    console.error("gemini error", res.status, JSON.stringify(data)?.slice(0, 500));
    return json({ error: "AI が応答しませんでした。少し待ってからもう一度お試しください" }, 502);
  }
  const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  try {
    const result = JSON.parse(text.replace(/```json|```/g, "").trim());
    return json({ result });
  } catch {
    return json({ error: "AI の返事を読み取れませんでした。もう一度お試しください" }, 502);
  }
});
