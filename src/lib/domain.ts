// 農業まわりの計算（農薬の回数・収穫前日数・施肥成分・集計など）。
// 画面に依存しない純粋関数だけを置く（テストしやすくするため）。

import { addDays, fmtDate, num, parseDate, today } from "./constants";
import type { FertilizerUse, Item } from "./types";

type D = Item<"diary">;
type S = Item<"shipment">;
type T = Item<"todo">;
type P = Item<"pesticide">;
type F = Item<"fertilizer">;

export type Route =
  | "home" | "diary" | "shipment" | "todo" | "menu"
  | "calendar" | "materials" | "analytics" | "ai" | "settings";

export interface Alert {
  level: "danger" | "warn" | "info";
  title: string;
  detail: string;
  to?: Route;
}

const yearOf = (date: string) => parseDate(date).getFullYear();
const thisYear = () => new Date().getFullYear();

/** 農薬の年間使用回数 */
export function pesticideUsage(diaries: D[], pesticideId: string, year = thisYear(), maxUses?: string) {
  const used = diaries.filter((d) => d.pesticideId === pesticideId && yearOf(d.date) === year).length;
  const max = maxUses !== undefined && num(maxUses) > 0 ? num(maxUses) : null;
  return { used, max, remaining: max === null ? null : max - used };
}

/** 画面向け：農薬一覧から上限を引いて回数を出す */
export function pesticideUsageOf(diaries: D[], pesticides: P[], pesticideId: string, year = thisYear()) {
  const p = pesticides.find((x) => x.id === pesticideId);
  return pesticideUsage(diaries, pesticideId, year, p?.maxUses);
}

/** その作物に適用があるか。適用作物が登録されていなければ null（判断できない） */
export function isApplicable(pesticide: P | undefined, crop: string): boolean | null {
  if (!pesticide || !crop) return null;
  // 登録外使用を見逃さないよう、作物名は完全一致で判定する（全角・半角や空白の違いだけは同一とみなす）
  const norm = (x: string) => x.normalize("NFKC").replace(/\s/g, "");
  const list = (pesticide.applicableCrops || []).map(norm).filter(Boolean);
  if (list.length === 0) return null;
  return list.includes(norm(crop));
}

export interface RotationContext {
  /** 編集中の日誌の id（比較対象から外す） */
  excludeId?: string;
  /** この日付「以前」の防除と比べる（省略時は今日） */
  date?: string;
  /** 指定すると、同じ作物の防除とだけ比べる */
  crop?: string;
  /** 指定すると、同じ場所（場所未入力の記録も含む）の防除とだけ比べる */
  location?: string;
}

/**
 * 直前の防除と同じ系統（FRAC/IRAC）か（同じ農薬の連用も含む）。耐性がつきやすいので注意を出す。
 * 4つ目の引数に文字列を渡した場合は excludeId として扱う（互換のため）。
 */
export function rotationWarning(diaries: D[], pesticides: P[], pesticideId: string, ctx: RotationContext | string = {}): boolean {
  const c: RotationContext = typeof ctx === "string" ? { excludeId: ctx } : ctx;
  const target = pesticides.find((p) => p.id === pesticideId);
  if (!target || (!target.fracCode && !target.iracCode)) return false;
  const until = c.date || today();
  const prev = diaries
    .filter((d) =>
      d.pesticideId &&
      d.id !== c.excludeId &&
      d.date <= until &&
      (!c.crop || d.crop === c.crop) &&
      (!c.location || !d.location || d.location === c.location))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!prev) return false;
  const pp = pesticides.find((p) => p.id === prev.pesticideId);
  if (!pp) return false;
  return (!!target.fracCode && target.fracCode === pp.fracCode) || (!!target.iracCode && target.iracCode === pp.iracCode);
}

/** 施肥成分の合計（kg）。重量の入力がなければ 袋数×1袋の重さ で計算 */
export function npkTotal(uses: FertilizerUse[], fertilizers: F[]) {
  let N = 0, P = 0, K = 0;
  for (const u of uses) {
    const f = fertilizers.find((x) => x.id === u.fertilizerId);
    if (!f) continue;
    const kg = num(u.kg) || num(u.bags) * num(f.bagWeight);
    N += (kg * num(f.n)) / 100;
    P += (kg * num(f.p)) / 100;
    K += (kg * num(f.k)) / 100;
  }
  const r = (v: number) => Math.round(v * 100) / 100;
  return { N: r(N), P: r(P), K: r(K) };
}

/**
 * 収穫前日数を満たしていない防除の一覧。
 * 同じ作物（場所が指定されていれば同じ場所）で、date の時点でまだ収穫できない散布を返す。
 */
export function preharvestBlocks(diaries: D[], pesticides: P[], crop: string, location: string, date: string) {
  if (!crop || !date) return [];
  const out: { pesticideName: string; sprayDate: string; okDate: string }[] = [];
  for (const d of diaries) {
    if (!d.pesticideId || d.crop !== crop) continue;
    if (location && d.location && d.location !== location) continue;
    if (d.date > date) continue;
    const p = pesticides.find((x) => x.id === d.pesticideId);
    const days = p ? num(p.preharvest) : 0;
    if (!p || days <= 0) continue;
    const okDate = addDays(d.date, days);
    if (date < okDate) out.push({ pesticideName: p.name, sprayDate: d.date, okDate });
  }
  return out.sort((a, b) => b.okDate.localeCompare(a.okDate));
}

/** ホーム画面用の注意一覧（危険なものから順に） */
export function alerts(state: { diaries: D[]; shipments: S[]; todos: T[]; pesticides: P[] }): Alert[] {
  const out: Alert[] = [];
  const t = today();

  // 収穫前日数：今まさに待ち期間中の作物
  const seen = new Set<string>();
  for (const d of state.diaries) {
    if (!d.pesticideId) continue;
    const key = `${d.crop}|${d.location}`;
    if (seen.has(key)) continue;
    const blocks = preharvestBlocks(state.diaries, state.pesticides, d.crop, d.location, t);
    if (blocks.length) {
      seen.add(key);
      const b = blocks[0];
      out.push({
        level: "danger",
        title: `${d.crop}${d.location ? `（${d.location}）` : ""}はまだ収穫できません`,
        detail: `${b.pesticideName}の収穫前日数：${fmtDate(b.okDate)}から収穫できます`,
        to: "diary",
      });
    }
  }

  // 農薬の使用回数
  for (const p of state.pesticides) {
    const u = pesticideUsage(state.diaries, p.id, thisYear(), p.maxUses);
    if (u.remaining === null) continue;
    if (u.remaining <= 0) out.push({ level: "danger", title: `${p.name}は今年の使用上限に達しています`, detail: `${u.used}/${u.max}回使用済み`, to: "materials" });
    else if (u.remaining === 1 && u.used > 0) out.push({ level: "warn", title: `${p.name}は今年あと1回まで`, detail: `${u.used}/${u.max}回使用済み`, to: "materials" });
  }

  // ToDo
  const open = state.todos.filter((x) => !x.done && x.dueDate);
  const overdue = open.filter((x) => x.dueDate < t);
  const dueToday = open.filter((x) => x.dueDate === t);
  if (overdue.length) out.push({ level: "warn", title: `期限切れのToDoが${overdue.length}件あります`, detail: overdue.slice(0, 3).map((x) => x.title).join("、"), to: "todo" });
  if (dueToday.length) out.push({ level: "info", title: `今日が期限のToDoが${dueToday.length}件あります`, detail: dueToday.slice(0, 3).map((x) => x.title).join("、"), to: "todo" });

  const rank = { danger: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** 直近の日誌（「前回と同じ」用） */
export function lastDiary(diaries: D[]): D | undefined {
  return [...diaries].sort((a, b) => b.date.localeCompare(a.date))[0];
}

// ---- 集計 ----

export function salesByMonth(shipments: S[], year: number) {
  const m = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: 0 }));
  for (const s of shipments) if (yearOf(s.date) === year) m[parseDate(s.date).getMonth()].total += num(s.price);
  return m;
}

function groupSum<T>(items: T[], key: (x: T) => string, val: (x: T) => number) {
  const map = new Map<string, number>();
  for (const it of items) map.set(key(it) || "未設定", (map.get(key(it) || "未設定") || 0) + val(it));
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

export function salesByCrop(shipments: S[], year: number) {
  return groupSum(shipments.filter((s) => yearOf(s.date) === year), (s) => s.crop, (s) => num(s.price)).map(([crop, total]) => ({ crop, total }));
}

export function salesByChannel(shipments: S[], year: number) {
  return groupSum(shipments.filter((s) => yearOf(s.date) === year), (s) => s.channel, (s) => num(s.price)).map(([channel, total]) => ({ channel, total }));
}

export function hoursByWorkType(diaries: D[], year: number) {
  return groupSum(diaries.filter((d) => yearOf(d.date) === year), (d) => d.workType, (d) => num(d.hours))
    .filter(([, h]) => h > 0)
    .map(([workType, hours]) => ({ workType, hours }));
}

export function hoursByMonth(diaries: D[], year: number) {
  const m = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, hours: 0 }));
  for (const d of diaries) if (yearOf(d.date) === year) m[parseDate(d.date).getMonth()].hours += num(d.hours);
  return m;
}

export function years(diaries: D[], shipments: S[]): number[] {
  const set = new Set<number>([thisYear()]);
  for (const x of [...diaries, ...shipments]) if (x.date) set.add(yearOf(x.date));
  return [...set].sort((a, b) => b - a);
}
