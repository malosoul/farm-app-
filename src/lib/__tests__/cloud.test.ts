import { describe, expect, it } from "vitest";
import { mergeLocalInto, supabase } from "../cloud";
import { emptyDiary, emptyPesticide, emptyFertilizer, emptyMaterial } from "../constants";
import type { Rec } from "../types";

const OLD = "2026-01-01T00:00:00.000Z";
const rec = (id: string, kind: Rec["kind"], data: unknown, deleted = false, updatedAt = OLD): Rec => ({ id, kind, data, updatedAt, deleted }) as Rec;
const crop = (id: string, name: string, order: number, deleted = false) => rec(id, "crop", { name, order }, deleted);
const pest = (id: string, name: string) => rec(id, "pesticide", { ...emptyPesticide(), name });
const fert = (id: string, name: string) => rec(id, "fertilizer", { ...emptyFertilizer(), name });
const diary = (id: string, patch: object) => rec(id, "diary", { ...emptyDiary(), date: "2026-04-01", ...patch });

describe("cloud.ts（環境変数なし）", () => {
  it("supabase は null で import できる", () => {
    expect(supabase).toBeNull();
  });
});

describe("mergeLocalInto", () => {
  it("同じ名前の作物・場所・農薬・肥料・資材は追加しない", () => {
    const existing = [crop("c1", "トマト", 0), rec("l1", "location", { name: "ハウス1", order: 0 }), pest("p1", "ダコニール"), fert("f1", "化成"), rec("m1", "material", { ...emptyMaterial(), name: "マルチ" })];
    const local = [crop("lc", "トマト", 0), rec("ll", "location", { name: "ハウス1", order: 0 }), pest("lp", "ダコニール"), fert("lf", "化成"), rec("lm", "material", { ...emptyMaterial(), name: "マルチ" })];
    expect(mergeLocalInto(local, existing)).toEqual([]);
  });

  it("日誌の農薬・肥料の参照を既存の id に付け替える", () => {
    const existing = [pest("p1", "ダコニール"), fert("f1", "化成")];
    const local = [
      pest("lp", "ダコニール"), fert("lf", "化成"), pest("lp2", "新しい農薬"),
      diary("d1", { pesticideId: "lp", fertilizers: [{ fertilizerId: "lf", bags: "1", kg: "" }, { fertilizerId: "lf2", bags: "", kg: "5" }] }),
      diary("d2", { pesticideId: "lp2" }),
    ];
    const out = mergeLocalInto(local, existing);
    expect(out.map((r) => r.id)).toEqual(["lp2", "d1", "d2"]);
    const d1 = out.find((r) => r.id === "d1")!.data as Rec<"diary">["data"];
    expect(d1.pesticideId).toBe("p1");
    expect(d1.fertilizers.map((f) => f.fertilizerId)).toEqual(["f1", "lf2"]);
    expect((out.find((r) => r.id === "d2")!.data as Rec<"diary">["data"]).pesticideId).toBe("lp2");
  });

  it("新しい作物・場所は既存の並びの後ろに付け、updatedAt を今にする", () => {
    const existing = [crop("c1", "トマト", 0), crop("c2", "いちご", 5)];
    const out = mergeLocalInto([crop("a", "なす", 0), crop("b", "ピーマン", 1)], existing);
    expect(out.map((r) => r.data)).toEqual([{ name: "なす", order: 6 }, { name: "ピーマン", order: 7 }]);
    expect(out.every((r) => r.updatedAt > OLD)).toBe(true);
  });

  it("既存に作物がなければ order は 0 から", () => {
    const out = mergeLocalInto([crop("a", "なす", 3)], []);
    expect(out[0].data).toEqual({ name: "なす", order: 0 });
  });

  it("端末側の削除済みは送らない。既存側の削除済みとは名前が同じでも重複扱いしない", () => {
    const out = mergeLocalInto([crop("a", "なす", 0, true), crop("b", "トマト", 0)], [crop("c1", "トマト", 0, true)]);
    expect(out.map((r) => r.id)).toEqual(["b"]);
  });

  it("すでに農場にある同じ id のレコード（前回アップロード済み）は送り直さない", () => {
    // 1回目のアップロード後、農場で日誌が編集・削除されている。もう一度「端末のデータを追加」しても上書き・復活させない
    const existing = [diary("d1", { memo: "農場で編集", }), rec("d2", "diary", { ...emptyDiary() }, true, "2026-06-01T00:00:00.000Z")];
    const local = [diary("d1", { memo: "端末の古い内容" }), diary("d2", {})];
    expect(mergeLocalInto(local, existing)).toEqual([]);
  });
});
