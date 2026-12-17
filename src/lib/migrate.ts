// 旧アプリ（1ファイル版）のデータを新しい形式に取り込む。
// 旧アプリは同じ URL（GitHub Pages）で localStorage の farm_* に保存していたので、
// 新アプリを開いた端末ではそのまま読める。取り込みは一度だけ行い、旧データは消さずに残す。

import { DEFAULT_CROPS, DEFAULT_LOCATIONS, emptyDiary, emptyFertilizer, emptyMaterial, emptyPesticide, emptyShipment, emptyTodo } from "./constants";
import { newId, Store, store } from "./store";
import type { Kind, Rec } from "./types";

const DONE_KEY = "farm2.migrated";

type Legacy = Record<string, unknown>;

function read(key: string): Legacy[] | string[] | null {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** 旧データ（localStorage の値）から新しいレコード一覧を作る。テストのため store と切り離してある */
export function convertLegacy(get: (key: string) => unknown): Rec[] {
  const now = new Date().toISOString();
  const out: Rec[] = [];
  const push = <K extends Kind>(kind: K, data: Rec<K>["data"], id = newId()) =>
    out.push({ id, kind, data, updatedAt: now, deleted: false } as Rec);

  // 旧アプリの農薬・肥料 ID（Date.now() の文字列）→ 新しい ID
  const pestIds = new Map<string, string>();
  const fertIds = new Map<string, string>();

  // 壊れた要素（null や文字列など）は飛ばす
  const isObj = (x: unknown): x is Legacy => !!x && typeof x === "object" && !Array.isArray(x);
  const arr = (k: string) => {
    const v = get(k);
    return Array.isArray(v) ? v.filter(isObj) : [];
  };

  for (const p of arr("farm_pesticides")) {
    const id = newId();
    pestIds.set(str(p.id), id);
    const crops = Array.isArray(p.applicableCrops) ? p.applicableCrops.map(str) : str(p.applicableCrops).split(",");
    push("pesticide", {
      ...emptyPesticide(),
      name: str(p.name), fracCode: str(p.fracCode), iracCode: str(p.iracCode), maxUses: str(p.maxUses),
      preharvest: str(p.preharvest), applicableCrops: crops.map((c) => c.trim()).filter(Boolean), pests: str(p.pests), memo: str(p.memo),
    }, id);
  }
  for (const f of arr("farm_fertilizers")) {
    const id = newId();
    fertIds.set(str(f.id), id);
    push("fertilizer", {
      ...emptyFertilizer(),
      name: str(f.name), type: str(f.type) || "化成", bagWeight: str(f.bagWeight), n: str(f.n), p: str(f.p), k: str(f.k),
      mg: str(f.mg), ca: str(f.ca), price: str(f.price), memo: str(f.memo),
    }, id);
  }
  for (const o of arr("farm_others")) {
    push("material", { ...emptyMaterial(), name: str(o.name), category: str(o.category), unit: str(o.unit), stock: str(o.stock), memo: str(o.memo) });
  }
  for (const d of arr("farm_diary")) {
    const ferts = Array.isArray(d.fertilizers) ? (d.fertilizers as unknown[]).filter(isObj) : [];
    push("diary", {
      ...emptyDiary(),
      date: str(d.date), crop: str(d.crop), location: str(d.location), workType: str(d.workType), hours: str(d.hours),
      weather: str(d.weather) || "晴れ", memo: str(d.memo),
      pesticideId: d.pesticide ? pestIds.get(str(d.pesticide)) ?? "" : "",
      pest: str(d.pest), dilution: str(d.dilution), sprayAmount: str(d.sprayAmount),
      fertilizers: ferts.map((u) => ({ fertilizerId: fertIds.get(str(u.id)) ?? "", bags: str(u.bags), kg: str(u.kg) })),
    });
  }
  for (const s of arr("farm_shipment")) {
    push("shipment", {
      ...emptyShipment(),
      date: str(s.date), crop: str(s.crop), location: str(s.location), channel: str(s.channel), amount: str(s.amount),
      unit: str(s.unit) || "ケース", price: str(s.price), memo: str(s.memo),
    });
  }
  for (const t of arr("farm_todos")) {
    const pr = str(t.priority);
    push("todo", {
      ...emptyTodo(),
      title: str(t.title), crop: str(t.crop), dueDate: str(t.dueDate),
      priority: pr === "高" || pr === "低" ? pr : "中", memo: str(t.memo), done: !!t.done,
    });
  }

  const names = (k: string, def: string[]) => {
    const v = get(k);
    const list = Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map(str) : [];
    return list.length ? list : def;
  };
  names("farm_crops", DEFAULT_CROPS).forEach((name, order) => push("crop", { name, order }));
  names("farm_locations", DEFAULT_LOCATIONS).forEach((name, order) => push("location", { name, order }));
  return out;
}

/**
 * 端末保存のとき、作物・場所リストが一度も作られていなければ（データを消した場合など）初期リストを入れる。
 * 利用者が自分で全部削除した場合は、削除の記録が残るので入れ直さない。
 */
export function ensureDefaultLists() {
  if (store.scope !== "local") return;
  const all = store.allRecords();
  const now = new Date().toISOString();
  const add: Rec[] = [];
  if (!all.some((r) => r.kind === "crop"))
    DEFAULT_CROPS.forEach((name, order) => add.push({ id: newId(), kind: "crop", data: { name, order }, updatedAt: now, deleted: false }));
  if (!all.some((r) => r.kind === "location"))
    DEFAULT_LOCATIONS.forEach((name, order) => add.push({ id: newId(), kind: "location", data: { name, order }, updatedAt: now, deleted: false }));
  if (add.length) store.importRecords(add);
}

/** 起動時に呼ぶ。初回だけ旧データ（なければ初期の作物・場所リスト）を入れる */
export function migrateLegacy(): number {
  if (localStorage.getItem(DONE_KEY)) {
    ensureDefaultLists();
    return 0;
  }
  // すでにこの端末に新形式の端末データがあれば何もしない
  if (Store.readScope("local").length > 0) {
    localStorage.setItem(DONE_KEY, new Date().toISOString());
    return 0;
  }
  const recs = convertLegacy((k) => read(k));
  // 端末用の保存先に入れる（農場に入っていれば、設定画面の「この端末のデータを農場に追加」で送れる）
  if (store.scope === "local") store.importRecords(recs);
  else Store.writeScope("local", recs);
  localStorage.setItem(DONE_KEY, new Date().toISOString());
  return recs.filter((r) => r.kind !== "crop" && r.kind !== "location").length;
}
