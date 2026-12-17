import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  alerts, hoursByMonth, hoursByWorkType, isApplicable, lastDiary, npkTotal, pesticideUsage, pesticideUsageOf,
  preharvestBlocks, rotationWarning, salesByChannel, salesByCrop, salesByMonth, years,
} from "../domain";
import { addDays, emptyDiary, emptyFertilizer, emptyPesticide, emptyShipment, emptyTodo, today } from "../constants";
import type { Item } from "../types";

type D = Item<"diary">;
type P = Item<"pesticide">;
let seq = 0;
const d = (p: Partial<D> = {}): D => ({ ...emptyDiary(), id: `d${++seq}`, date: "2026-05-01", crop: "トマト", location: "ハウス1", ...p });
const pest = (p: Partial<P> = {}): P => ({ ...emptyPesticide(), id: `p${++seq}`, name: "農薬", ...p });
const fert = (p: Partial<Item<"fertilizer">> = {}): Item<"fertilizer"> => ({ ...emptyFertilizer(), id: `f${++seq}`, name: "肥料", ...p });
const ship = (p: Partial<Item<"shipment">> = {}): Item<"shipment"> => ({ ...emptyShipment(), id: `s${++seq}`, ...p });
const todo = (p: Partial<Item<"todo">> = {}): Item<"todo"> => ({ ...emptyTodo(), id: `t${++seq}`, title: "仕事", ...p });

declare const process: { env: Record<string, string | undefined> };
const ORIG_TZ = process.env.TZ;
beforeEach(() => {
  vi.useFakeTimers();
  // ローカル時刻 2026-05-10 09:00
  vi.setSystemTime(new Date(2026, 4, 10, 9, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
  process.env.TZ = ORIG_TZ;
});

describe("pesticideUsage / pesticideUsageOf", () => {
  it("その年の使用回数を数え、上限から残りを出す", () => {
    const diaries = [
      d({ pesticideId: "A", date: "2026-01-01" }),
      d({ pesticideId: "A", date: "2026-12-31" }),
      d({ pesticideId: "A", date: "2025-12-31" }),
      d({ pesticideId: "B", date: "2026-03-01" }),
    ];
    expect(pesticideUsage(diaries, "A", 2026, "3")).toEqual({ used: 2, max: 3, remaining: 1 });
    expect(pesticideUsage(diaries, "A", 2025, "3")).toEqual({ used: 1, max: 3, remaining: 2 });
  });
  it("年の省略時は今年", () => {
    const diaries = [d({ pesticideId: "A", date: "2026-02-01" }), d({ pesticideId: "A", date: "2025-02-01" })];
    expect(pesticideUsage(diaries, "A").used).toBe(1);
  });
  it("上限が未設定・0・文字なら max/remaining は null", () => {
    const diaries = [d({ pesticideId: "A" })];
    expect(pesticideUsage(diaries, "A", 2026)).toEqual({ used: 1, max: null, remaining: null });
    expect(pesticideUsage(diaries, "A", 2026, "")).toEqual({ used: 1, max: null, remaining: null });
    expect(pesticideUsage(diaries, "A", 2026, "0")).toEqual({ used: 1, max: null, remaining: null });
    expect(pesticideUsage(diaries, "A", 2026, "不明")).toEqual({ used: 1, max: null, remaining: null });
  });
  it("上限を超えたら remaining はマイナス", () => {
    const diaries = [d({ pesticideId: "A" }), d({ pesticideId: "A" }), d({ pesticideId: "A" })];
    expect(pesticideUsage(diaries, "A", 2026, "2").remaining).toBe(-1);
  });
  it("pesticideUsageOf は農薬一覧から上限を引く", () => {
    const A = pest({ maxUses: "2" });
    const diaries = [d({ pesticideId: A.id })];
    expect(pesticideUsageOf(diaries, [A], A.id, 2026)).toEqual({ used: 1, max: 2, remaining: 1 });
    expect(pesticideUsageOf(diaries, [], "unknown", 2026)).toEqual({ used: 0, max: null, remaining: null });
  });
});

describe("isApplicable", () => {
  it("適用作物が未登録・農薬なし・作物なしなら null", () => {
    expect(isApplicable(undefined, "トマト")).toBeNull();
    expect(isApplicable(pest(), "トマト")).toBeNull();
    expect(isApplicable(pest({ applicableCrops: ["", " "] }), "トマト")).toBeNull();
    expect(isApplicable(pest({ applicableCrops: ["トマト"] }), "")).toBeNull();
  });
  it("一致すれば true、なければ false（前後の空白は無視）", () => {
    const p = pest({ applicableCrops: [" トマト ", "きゅうり"] });
    expect(isApplicable(p, "トマト")).toBe(true);
    expect(isApplicable(p, "きゅうり")).toBe(true);
    expect(isApplicable(p, "いちご")).toBe(false);
  });
  it("より狭い作物だけの登録（ミニトマト）で広い作物（トマト）を「適用あり」にしない", () => {
    // 部分一致 c.includes(crop) だと、ミニトマトにしか登録のない農薬がトマトに使えることになってしまう
    expect(isApplicable(pest({ applicableCrops: ["ミニトマト"] }), "トマト")).toBe(false);
    expect(isApplicable(pest({ applicableCrops: ["韓国唐辛子"] }), "唐辛子")).toBe(false);
  });
});

describe("rotationWarning", () => {
  const A = pest({ name: "A", fracCode: "3" });
  const B = pest({ name: "B", fracCode: "3" });
  const C = pest({ name: "C", fracCode: "11", iracCode: "" });
  const I1 = pest({ name: "I1", iracCode: "4A" });
  const I2 = pest({ name: "I2", iracCode: "4A" });
  const N = pest({ name: "N" });
  const all = [A, B, C, I1, I2, N];

  it("直前の防除と FRAC が同じなら true", () => {
    expect(rotationWarning([d({ pesticideId: A.id, date: "2026-05-01" })], all, B.id)).toBe(true);
  });
  it("直前の防除と IRAC が同じなら true", () => {
    expect(rotationWarning([d({ pesticideId: I1.id })], all, I2.id)).toBe(true);
  });
  it("直前が別系統なら false（それより前に同系統があっても）", () => {
    const diaries = [d({ pesticideId: A.id, date: "2026-04-01" }), d({ pesticideId: C.id, date: "2026-05-01" })];
    expect(rotationWarning(diaries, all, B.id)).toBe(false);
  });
  it("コード未登録の農薬・防除履歴なし・空コード同士は false", () => {
    expect(rotationWarning([d({ pesticideId: A.id })], all, N.id)).toBe(false);
    expect(rotationWarning([], all, A.id)).toBe(false);
    expect(rotationWarning([d({ pesticideId: N.id })], all, I1.id)).toBe(false);
    expect(rotationWarning([d({ pesticideId: "消えた農薬" })], all, A.id)).toBe(false);
  });
  it("直前の防除が同じ農薬（当然同じ FRAC）なら true", () => {
    const diaries = [d({ pesticideId: C.id, date: "2026-04-01" }), d({ pesticideId: A.id, date: "2026-05-01" })];
    // 直前（5/1）は A。もう一度 A を使うのは同一系統の連用
    expect(rotationWarning(diaries, all, A.id)).toBe(true);
  });
});

describe("npkTotal", () => {
  const F = fert({ bagWeight: "20", n: "8", p: "8", k: "8" });
  const G = fert({ bagWeight: "15", n: "10", p: "0", k: "5" });
  it("kg が入っていれば kg を優先", () => {
    expect(npkTotal([{ fertilizerId: F.id, bags: "3", kg: "10" }], [F])).toEqual({ N: 0.8, P: 0.8, K: 0.8 });
  });
  it("kg がなければ 袋数×1袋の重さ", () => {
    expect(npkTotal([{ fertilizerId: F.id, bags: "2", kg: "" }], [F])).toEqual({ N: 3.2, P: 3.2, K: 3.2 });
  });
  it("複数の肥料を合算し、小数第2位で丸める", () => {
    const r = npkTotal([{ fertilizerId: F.id, bags: "1", kg: "" }, { fertilizerId: G.id, bags: "", kg: "3.33" }], [F, G]);
    expect(r).toEqual({ N: 1.93, P: 1.6, K: 1.77 });
  });
  it("不明な肥料・空の入力は 0", () => {
    expect(npkTotal([{ fertilizerId: "x", bags: "1", kg: "1" }, { fertilizerId: F.id, bags: "", kg: "" }], [F])).toEqual({ N: 0, P: 0, K: 0 });
    expect(npkTotal([], [F])).toEqual({ N: 0, P: 0, K: 0 });
  });
});

describe("preharvestBlocks（収穫前日数）", () => {
  const P7 = pest({ name: "七日剤", preharvest: "7" });
  const P1 = pest({ name: "前日剤", preharvest: "1" });
  const P0 = pest({ name: "未設定", preharvest: "" });
  const ps = [P7, P1, P0];
  const spray = d({ pesticideId: P7.id, date: "2026-05-01", crop: "トマト", location: "ハウス1" });

  it("散布日 + 日数 の前日まではブロック、当日からは収穫可", () => {
    expect(preharvestBlocks([spray], ps, "トマト", "ハウス1", "2026-05-07")).toEqual([
      { pesticideName: "七日剤", sprayDate: "2026-05-01", okDate: "2026-05-08" },
    ]);
    expect(preharvestBlocks([spray], ps, "トマト", "ハウス1", "2026-05-08")).toEqual([]);
    expect(preharvestBlocks([spray], ps, "トマト", "ハウス1", "2026-05-01")).toHaveLength(1);
  });
  it("収穫前日数 1日（前日まで）：散布当日はブロック、翌日は可", () => {
    const s = d({ pesticideId: P1.id, date: "2026-05-01" });
    expect(preharvestBlocks([s], ps, "トマト", "ハウス1", "2026-05-01")).toHaveLength(1);
    expect(preharvestBlocks([s], ps, "トマト", "ハウス1", "2026-05-02")).toHaveLength(0);
  });
  it("月末・年末をまたぐ", () => {
    const s = d({ pesticideId: P7.id, date: "2026-12-28" });
    expect(preharvestBlocks([s], ps, "トマト", "ハウス1", "2027-01-03")[0].okDate).toBe("2027-01-04");
    expect(preharvestBlocks([s], ps, "トマト", "ハウス1", "2027-01-04")).toEqual([]);
  });
  it("別の場所の散布は対象外。場所の指定がなければ全場所が対象", () => {
    expect(preharvestBlocks([spray], ps, "トマト", "ハウス2", "2026-05-03")).toEqual([]);
    expect(preharvestBlocks([spray], ps, "トマト", "", "2026-05-03")).toHaveLength(1);
  });
  it("場所が未記入の散布は、どの場所の収穫にも効く（安全側）", () => {
    const s = d({ pesticideId: P7.id, location: "" });
    expect(preharvestBlocks([s], ps, "トマト", "ハウス2", "2026-05-03")).toHaveLength(1);
  });
  it("別の作物は対象外", () => {
    expect(preharvestBlocks([spray], ps, "きゅうり", "ハウス1", "2026-05-03")).toEqual([]);
  });
  it("収穫日より後（未来）の散布は対象外", () => {
    const later = d({ pesticideId: P7.id, date: "2026-05-05" });
    expect(preharvestBlocks([later], ps, "トマト", "ハウス1", "2026-05-03")).toEqual([]);
  });
  it("収穫前日数が未設定・農薬が見つからない・農薬なしの日誌は対象外", () => {
    const diaries = [d({ pesticideId: P0.id }), d({ pesticideId: "消えた" }), d({ pesticideId: "" })];
    expect(preharvestBlocks(diaries, ps, "トマト", "ハウス1", "2026-05-02")).toEqual([]);
  });
  it("作物や日付が空なら空", () => {
    expect(preharvestBlocks([spray], ps, "", "ハウス1", "2026-05-02")).toEqual([]);
    expect(preharvestBlocks([spray], ps, "トマト", "ハウス1", "")).toEqual([]);
  });
  it("複数あれば収穫可能日の遅い順", () => {
    const s2 = d({ pesticideId: P1.id, date: "2026-05-04" });
    const r = preharvestBlocks([s2, spray], ps, "トマト", "ハウス1", "2026-05-04");
    expect(r.map((x) => x.okDate)).toEqual(["2026-05-08", "2026-05-05"]);
  });
});

describe("alerts", () => {
  const P7 = pest({ name: "七日剤", preharvest: "7", maxUses: "3" });
  const base = { diaries: [] as D[], shipments: [], todos: [] as Item<"todo">[], pesticides: [] as P[] };

  it("収穫前日数の待ち期間中なら danger（作物・場所ごとに1件）", () => {
    const diaries = [
      d({ pesticideId: P7.id, date: "2026-05-08" }),
      d({ pesticideId: P7.id, date: "2026-05-09" }),
    ];
    const a = alerts({ ...base, diaries, pesticides: [P7] }).filter((x) => x.title.includes("収穫"));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ level: "danger", to: "diary" });
    expect(a[0].title).toContain("トマト（ハウス1）");
    expect(a[0].detail).toContain("5月16日");
  });
  it("待ち期間が終わっていれば出ない", () => {
    const diaries = [d({ pesticideId: P7.id, date: "2026-05-03" })]; // 5/10 から可
    expect(alerts({ ...base, diaries, pesticides: [P7] }).filter((x) => x.title.includes("収穫"))).toEqual([]);
  });
  it("農薬の使用回数：上限到達は danger、あと1回は warn", () => {
    const Q = pest({ name: "Q", maxUses: "2" });
    const R = pest({ name: "R", maxUses: "2" });
    const diaries = [
      d({ pesticideId: Q.id, date: "2026-01-01", crop: "" }),
      d({ pesticideId: Q.id, date: "2026-02-01", crop: "" }),
      d({ pesticideId: R.id, date: "2026-02-01", crop: "" }),
      d({ pesticideId: R.id, date: "2025-02-01", crop: "" }),
    ];
    const a = alerts({ ...base, diaries, pesticides: [Q, R] });
    expect(a.find((x) => x.title.startsWith("Q"))).toMatchObject({ level: "danger", detail: "2/2回使用済み" });
    expect(a.find((x) => x.title.startsWith("R"))).toMatchObject({ level: "warn", detail: "1/2回使用済み" });
  });
  it("ToDo：期限切れは warn、今日が期限は info、完了済み・期限なしは出ない", () => {
    const todos = [
      todo({ title: "昨日", dueDate: "2026-05-09" }),
      todo({ title: "今日", dueDate: "2026-05-10" }),
      todo({ title: "明日", dueDate: "2026-05-11" }),
      todo({ title: "済", dueDate: "2026-05-01", done: true }),
      todo({ title: "期限なし" }),
    ];
    const a = alerts({ ...base, todos });
    expect(a).toEqual([
      { level: "warn", title: "期限切れのToDoが1件あります", detail: "昨日", to: "todo" },
      { level: "info", title: "今日が期限のToDoが1件あります", detail: "今日", to: "todo" },
    ]);
  });
  it("危険なものから順に並ぶ", () => {
    const Q = pest({ name: "Q", maxUses: "1" });
    const a = alerts({
      ...base,
      diaries: [d({ pesticideId: Q.id, crop: "" })],
      pesticides: [Q],
      todos: [todo({ dueDate: "2026-05-10" }), todo({ dueDate: "2026-05-01" })],
    });
    expect(a.map((x) => x.level)).toEqual(["danger", "warn", "info"]);
  });
  it("今日はローカル日付で判定する（日本時間の 0:30 は UTC ではまだ前日）", () => {
    process.env.TZ = "Asia/Tokyo";
    vi.setSystemTime(new Date("2026-05-09T15:30:00Z")); // JST 5/10 0:30
    expect(today()).toBe("2026-05-10");
    const a = alerts({ ...base, todos: [todo({ title: "x", dueDate: "2026-05-10" })] });
    expect(a[0].level).toBe("info");
  });
});

describe("lastDiary / addDays", () => {
  it("日付が一番新しい日誌", () => {
    const a = d({ date: "2026-01-01" }), b = d({ date: "2026-03-01" }), c = d({ date: "2025-12-31" });
    expect(lastDiary([a, b, c])).toBe(b);
    expect(lastDiary([])).toBeUndefined();
  });
  it("addDays はローカル日付で計算（夏時間のある TZ でもずれない）", () => {
    process.env.TZ = "America/New_York";
    expect(addDays("2026-03-07", 7)).toBe("2026-03-14");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
  });
});

describe("集計", () => {
  const shipments = [
    ship({ date: "2025-12-31", crop: "トマト", channel: "直売", price: "1000" }),
    ship({ date: "2026-01-01", crop: "トマト", channel: "直売", price: "2000" }),
    ship({ date: "2026-01-15", crop: "いちご", channel: "中央青果（市場）", price: "5000" }),
    ship({ date: "2026-12-31", crop: "いちご", channel: "", price: "300" }),
    ship({ date: "2026-06-01", crop: "", channel: "直売", price: "" }),
    ship({ date: "2026-06-02", crop: "なす", channel: "直売", price: "未定" }),
  ];

  it("salesByMonth：年の境目を正しく分け、空・文字の金額は 0", () => {
    const m = salesByMonth(shipments, 2026);
    expect(m).toHaveLength(12);
    expect(m[0]).toEqual({ month: 1, total: 7000 });
    expect(m[5]).toEqual({ month: 6, total: 0 });
    expect(m[11]).toEqual({ month: 12, total: 300 });
    expect(salesByMonth(shipments, 2025)[11].total).toBe(1000);
  });
  it("salesByCrop：多い順、作物なしは「未設定」", () => {
    expect(salesByCrop(shipments, 2026)).toEqual([
      { crop: "いちご", total: 5300 },
      { crop: "トマト", total: 2000 },
      { crop: "未設定", total: 0 },
      { crop: "なす", total: 0 },
    ]);
  });
  it("salesByChannel", () => {
    expect(salesByChannel(shipments, 2026)).toEqual([
      { channel: "中央青果（市場）", total: 5000 },
      { channel: "直売", total: 2000 },
      { channel: "未設定", total: 300 },
    ]);
  });
  it("金額にカンマ区切り（1,200）が入っていても 1200 として数える", () => {
    expect(salesByMonth([ship({ date: "2026-02-01", price: "1,200" })], 2026)[1].total).toBe(1200);
  });
  it("hoursByWorkType / hoursByMonth", () => {
    const diaries = [
      d({ date: "2026-01-31", workType: "収穫", hours: "2.5" }),
      d({ date: "2026-02-01", workType: "収穫", hours: "1" }),
      d({ date: "2026-02-01", workType: "防除", hours: "" }),
      d({ date: "2026-02-03", workType: "", hours: "1" }),
      d({ date: "2025-12-31", workType: "防除", hours: "9" }),
    ];
    expect(hoursByWorkType(diaries, 2026)).toEqual([
      { workType: "収穫", hours: 3.5 },
      { workType: "未設定", hours: 1 },
    ]);
    const m = hoursByMonth(diaries, 2026);
    expect(m[0].hours).toBe(2.5);
    expect(m[1].hours).toBe(2);
    expect(m[11].hours).toBe(0);
  });
  it("years：新しい順で今年を必ず含み、日付なしは無視", () => {
    expect(years([d({ date: "2024-03-01" }), d({ date: "" })], shipments)).toEqual([2026, 2025, 2024]);
    expect(years([], [])).toEqual([2026]);
  });
});
