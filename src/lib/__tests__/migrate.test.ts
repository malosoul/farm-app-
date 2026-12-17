import { describe, expect, it } from "vitest";
import { convertLegacy } from "../migrate";
import { DEFAULT_CROPS, DEFAULT_LOCATIONS } from "../constants";
import type { Rec } from "../types";

const legacy = (o: Record<string, unknown>) => (k: string) => o[k];
const ofKind = <K extends Rec["kind"]>(recs: Rec[], k: K) => recs.filter((r) => r.kind === k) as Rec<K>[];

describe("convertLegacy", () => {
  const src = {
    farm_pesticides: [
      { id: "1700000000001", name: "ダコニール", fracCode: "M5", iracCode: "", maxUses: "4", preharvest: "1", applicableCrops: ["トマト", " きゅうり ", ""], pests: "うどんこ病", memo: "" },
      { id: "1700000000002", name: "アファーム", iracCode: "6", applicableCrops: "トマト, いちご" },
    ],
    farm_fertilizers: [{ id: "1700000000003", name: "化成8-8-8", type: "", bagWeight: "20", n: "8", p: "8", k: "8" }],
    farm_others: [{ id: "1", name: "マルチ", category: "被覆", unit: "本", stock: 3 }],
    farm_diary: [
      { id: 1700000000100, date: "2026-04-01", crop: "トマト", location: "ハウス1", workType: "防除", hours: 1.5, weather: "曇り", pesticide: "1700000000002", pest: "ハダニ", dilution: "2000", sprayAmount: "100", fertilizers: [] },
      { id: 1700000000101, date: "2026-04-02", crop: "トマト", workType: "施肥", pesticide: "", fertilizers: [{ id: "1700000000003", bags: "2", kg: "" }, { id: "消えた肥料", bags: "1", kg: "" }] },
      { id: 1700000000102, date: "2026-04-03", crop: "トマト", workType: "防除", pesticide: "削除済み農薬" },
    ],
    farm_shipment: [{ id: 1, date: "2026-04-05", crop: "トマト", channel: "直売", amount: "3", unit: "", price: 4500 }],
    farm_todos: [
      { id: 1, title: "苗の発注", dueDate: "2026-04-10", priority: "高", done: true },
      { id: 2, title: "片付け", priority: "?" },
    ],
    farm_crops: ["トマト", "いちご"],
    farm_locations: ["ハウス1"],
  };
  const recs = convertLegacy(legacy(src));

  it("農薬：新しい id を振り、適用作物を配列にそろえる（文字列のカンマ区切りも）", () => {
    const ps = ofKind(recs, "pesticide");
    expect(ps).toHaveLength(2);
    expect(ps[0].id).not.toBe("1700000000001");
    expect(ps[0].data).toMatchObject({ name: "ダコニール", fracCode: "M5", maxUses: "4", preharvest: "1", applicableCrops: ["トマト", "きゅうり"] });
    expect(ps[1].data.applicableCrops).toEqual(["トマト", "いちご"]);
  });

  it("日誌の pesticide（旧 id）を新しい農薬 id に付け替える。見つからなければ空", () => {
    const ps = ofKind(recs, "pesticide");
    const ds = ofKind(recs, "diary");
    expect(ds[0].data.pesticideId).toBe(ps[1].id);
    expect(ds[0].data).toMatchObject({ date: "2026-04-01", hours: "1.5", weather: "曇り", pest: "ハダニ", dilution: "2000", sprayAmount: "100" });
    expect(ds[1].data.pesticideId).toBe("");
    expect(ds[2].data.pesticideId).toBe("");
  });

  it("日誌の fertilizers {id,bags,kg} を {fertilizerId,bags,kg} にし、肥料 id を付け替える", () => {
    const fs = ofKind(recs, "fertilizer");
    expect(fs[0].data).toMatchObject({ name: "化成8-8-8", type: "化成", bagWeight: "20" });
    const ds = ofKind(recs, "diary");
    expect(ds[1].data.fertilizers).toEqual([
      { fertilizerId: fs[0].id, bags: "2", kg: "" },
      { fertilizerId: "", bags: "1", kg: "" },
    ]);
    expect(ds[1].data.weather).toBe("晴れ");
  });

  it("資材・出荷・ToDo を変換（数値は文字列に、既定値を補う）", () => {
    expect(ofKind(recs, "material")[0].data).toMatchObject({ name: "マルチ", stock: "3" });
    expect(ofKind(recs, "shipment")[0].data).toMatchObject({ price: "4500", unit: "ケース", location: "" });
    const ts = ofKind(recs, "todo");
    expect(ts[0].data).toMatchObject({ title: "苗の発注", priority: "高", done: true, dueDate: "2026-04-10" });
    expect(ts[1].data).toMatchObject({ priority: "中", done: false, dueDate: "" });
  });

  it("作物・場所は旧リストを並び順どおりに", () => {
    expect(ofKind(recs, "crop").map((r) => r.data)).toEqual([{ name: "トマト", order: 0 }, { name: "いちご", order: 1 }]);
    expect(ofKind(recs, "location").map((r) => r.data)).toEqual([{ name: "ハウス1", order: 0 }]);
  });

  it("全レコードが deleted=false・同じ updatedAt・id は重複しない", () => {
    expect(recs.every((r) => !r.deleted && r.updatedAt === recs[0].updatedAt)).toBe(true);
    expect(new Set(recs.map((r) => r.id)).size).toBe(recs.length);
  });

  it("旧データが空なら既定の作物・場所だけ", () => {
    const r = convertLegacy(() => null);
    expect(r.filter((x) => x.kind !== "crop" && x.kind !== "location")).toEqual([]);
    expect(ofKind(r, "crop").map((x) => x.data.name)).toEqual(DEFAULT_CROPS);
    expect(ofKind(r, "location").map((x) => x.data.name)).toEqual(DEFAULT_LOCATIONS);
  });

  it("作物リストが空配列なら既定リスト", () => {
    const r = convertLegacy(legacy({ farm_crops: [], farm_locations: [] }));
    expect(ofKind(r, "crop")).toHaveLength(DEFAULT_CROPS.length);
  });

  it("配列でない壊れた値は無視して落ちない", () => {
    const r = convertLegacy(legacy({ farm_diary: "壊れた", farm_pesticides: { a: 1 }, farm_shipment: 42, farm_crops: "x" }));
    expect(ofKind(r, "diary")).toEqual([]);
    expect(ofKind(r, "crop")).toHaveLength(DEFAULT_CROPS.length);
  });

  it("配列の中に null や数値が混じっていても落ちない（その要素だけ飛ばす）", () => {
    const f = legacy({ farm_diary: [null, { date: "2026-01-01", crop: "トマト" }], farm_pesticides: [null], farm_todos: [7] });
    expect(() => convertLegacy(f)).not.toThrow();
    expect(ofKind(convertLegacy(f), "diary")).toHaveLength(1);
  });

  it("日誌の fertilizers の要素が null でも落ちない", () => {
    const f = legacy({ farm_diary: [{ date: "2026-01-01", fertilizers: [null] }] });
    expect(() => convertLegacy(f)).not.toThrow();
  });
});
