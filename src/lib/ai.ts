// AI 機能。Gemini の API キーは Supabase の Edge Function（サーバー側）だけが持つ。
// ブラウザからは「何をしたいか」と最小限の材料だけを送る。

import { getCloud, supabase } from "./cloud";
import { store } from "./store";
import type { Pesticide } from "./types";

export interface Stage { sowing: string; transplant: string; harvest: string; notes: string }
export interface PlantingAdvice { name: string; difficulty: "初級" | "中級" | "上級"; house: Stage; field: Stage; tip: string }

export function aiAvailable(): boolean {
  const c = getCloud();
  return !!supabase && !!c.user && !!c.farm;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase || !aiAvailable()) throw new Error("AI はクラウドにログインして農場を選ぶと使えます");
  if (navigator.onLine === false) throw new Error("インターネットにつながっていません");
  const { data, error } = await supabase.functions.invoke("ai", { body });
  if (error) {
    // Edge Function が返した日本語メッセージを取り出す
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const j = await ctx.json();
        if (j?.error) throw new Error(j.error);
      } catch (e) {
        if (e instanceof Error && e.message) throw e;
      }
    }
    throw new Error("AI からの返事を受け取れませんでした。少し待ってからもう一度お試しください");
  }
  if (data?.error) throw new Error(data.error);
  return data.result as T;
}

export const askPlanting = (crop: string) => call<PlantingAdvice>({ task: "planting", crop: crop.trim().slice(0, 40) });

export const askPesticideInfo = (name: string) => call<Partial<Pesticide>>({ task: "pesticide", name: name.trim().slice(0, 60) });

/** 直近60日の日誌・出荷の要約を送ってアドバイスをもらう */
export function askDiaryAdvice() {
  const since = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
  const pest = new Map(store.list("pesticide").map((p) => [p.id, p.name]));
  const diary = store
    .list("diary")
    .filter((d) => d.date >= since)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-80)
    .map((d) => [d.date, d.crop, d.location, d.workType, d.hours && `${d.hours}h`, d.pesticideId && pest.get(d.pesticideId), d.pest, d.memo?.slice(0, 60)].filter(Boolean).join(" "));
  const shipment = store
    .list("shipment")
    .filter((s) => s.date >= since)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-60)
    .map((s) => [s.date, s.crop, s.channel, `${s.amount}${s.unit}`, s.price && `${s.price}円`].filter(Boolean).join(" "));
  if (diary.length === 0 && shipment.length === 0) return Promise.reject(new Error("最近60日の記録がありません。日誌をつけるとアドバイスできます"));
  return call<{ summary: string; advice: string[] }>({ task: "advice", diary, shipment, today: new Date().toISOString().slice(0, 10) });
}
