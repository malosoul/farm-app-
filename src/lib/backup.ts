// データの持ち出し（バックアップ JSON と CSV）

import { store } from "./store";
import { today } from "./constants";
import type { Rec } from "./types";

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function backupJSON(): string {
  return JSON.stringify({ app: "farm-app", version: 2, exportedAt: new Date().toISOString(), records: store.allRecords() }, null, 2);
}

export function exportBackup() {
  download(`農場データ_${today()}.json`, backupJSON(), "application/json");
}

const KINDS = new Set(["diary", "shipment", "todo", "pesticide", "fertilizer", "material", "crop", "location"]);

export function parseBackup(text: string): Rec[] {
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error("ファイルを読み込めませんでした（JSON 形式ではありません）");
  }
  const recs = obj && typeof obj === "object" ? (obj as { records?: unknown }).records : undefined;
  if (!Array.isArray(recs)) throw new Error("このアプリのバックアップファイルではありません");
  return recs.filter(
    (r): r is Rec =>
      !!r && typeof r.id === "string" && KINDS.has(r.kind) && !!r.data && typeof r.data === "object" && !Array.isArray(r.data) && typeof r.updatedAt === "string",
  ).map((r) => ({ ...r, deleted: !!r.deleted }));
}

export async function importBackup(file: File): Promise<number> {
  const recs = parseBackup(await file.text());
  store.importRecords(recs);
  return recs.filter((r) => !r.deleted).length;
}

const cell = (v: unknown) => {
  let s = v === undefined || v === null ? "" : String(v);
  // Excel で数式として実行されないように（数値はそのまま）
  if (/^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCSV = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(",")).join("\r\n");

export function diaryCSV(): string {
  const pest = new Map(store.list("pesticide").map((p) => [p.id, p]));
  const fert = new Map(store.list("fertilizer").map((f) => [f.id, f]));
  const rows: unknown[][] = [[
    "日付", "天気", "作物", "場所", "作業", "作業時間(h)",
    "農薬名", "FRAC", "IRAC", "対象病害虫", "希釈倍数", "散布量(L)", "収穫前日数",
    "肥料", "メモ",
  ]];
  const list = [...store.list("diary")].sort((a, b) => a.date.localeCompare(b.date));
  for (const d of list) {
    const p = d.pesticideId ? pest.get(d.pesticideId) : undefined;
    const ferts = (d.fertilizers || [])
      .map((u) => {
        const f = fert.get(u.fertilizerId);
        if (!f) return "";
        return `${f.name} ${u.kg ? `${u.kg}kg` : u.bags ? `${u.bags}袋` : ""}`.trim();
      })
      .filter(Boolean)
      .join(" / ");
    rows.push([
      d.date, d.weather, d.crop, d.location, d.workType, d.hours,
      p?.name ?? "", p?.fracCode ?? "", p?.iracCode ?? "", d.pest, d.dilution, d.sprayAmount, p?.preharvest ?? "",
      ferts, d.memo,
    ]);
  }
  return toCSV(rows);
}

export function shipmentCSV(): string {
  const rows: unknown[][] = [["日付", "作物", "場所", "出荷先", "数量", "単位", "金額(円)", "メモ"]];
  const list = [...store.list("shipment")].sort((a, b) => a.date.localeCompare(b.date));
  for (const s of list) rows.push([s.date, s.crop, s.location, s.channel, s.amount, s.unit, s.price, s.memo]);
  return toCSV(rows);
}

export function exportCSV(kind: "diary" | "shipment") {
  const csv = kind === "diary" ? diaryCSV() : shipmentCSV();
  // 先頭に BOM を付けると Excel でも文字化けしない
  download(`${kind === "diary" ? "作業日誌" : "出荷記録"}_${today()}.csv`, "\uFEFF" + csv, "text/csv;charset=utf-8");
}
