import { describe, expect, it } from "vitest";
import { emptyDiary, emptyPesticide } from "../constants";
import { rotationWarning } from "../domain";
import type { Item } from "../types";

const P = (id: string, frac: string): Item<"pesticide"> => ({ ...emptyPesticide(), id, name: id, fracCode: frac });
const D = (id: string, date: string, pesticideId: string, crop = "トマト", location = "ハウス1"): Item<"diary"> =>
  ({ ...emptyDiary(), id, date, pesticideId, crop, location, workType: "防除" });

const pests = [P("A", "3"), P("B", "7"), P("C", "3")];

describe("rotationWarning（日付・作物・場所の文脈）", () => {
  it("過去の日付で編集するときは、その日以前の防除とだけ比べる", () => {
    const diaries = [D("d1", "2026-11-01", "B"), D("d2", "2026-11-02", "A"), D("d3", "2026-12-17", "C")];
    // d2（11/2, A）を編集中：その前は B（別系統）なので警告なし。12/17 の C（同系統）とは比べない
    expect(rotationWarning(diaries, pests, "A", { excludeId: "d2", date: "2026-11-02", crop: "トマト", location: "ハウス1" })).toBe(false);
  });
  it("前の防除がなければ警告しない", () => {
    const diaries = [D("d3", "2026-12-17", "C")];
    expect(rotationWarning(diaries, pests, "A", { date: "2025-05-01" })).toBe(false);
  });
  it("別の作物の防除とは比べない", () => {
    const diaries = [D("d1", "2026-12-01", "C", "きゅうり")];
    expect(rotationWarning(diaries, pests, "A", { date: "2026-12-10", crop: "トマト" })).toBe(false);
    expect(rotationWarning(diaries, pests, "A", { date: "2026-12-10", crop: "きゅうり" })).toBe(true);
  });
  it("別の場所の防除とは比べない（場所未入力の記録は対象）", () => {
    expect(rotationWarning([D("d1", "2026-12-01", "C", "トマト", "ハウス2")], pests, "A", { date: "2026-12-10", crop: "トマト", location: "ハウス1" })).toBe(false);
    expect(rotationWarning([D("d1", "2026-12-01", "C", "トマト", "")], pests, "A", { date: "2026-12-10", crop: "トマト", location: "ハウス1" })).toBe(true);
  });
  it("文字列を渡すと excludeId として扱う（互換）", () => {
    const diaries = [D("d1", "2026-12-01", "C"), D("d2", "2026-12-02", "B")];
    expect(rotationWarning(diaries, pests, "A", "d2")).toBe(true);
  });
});
