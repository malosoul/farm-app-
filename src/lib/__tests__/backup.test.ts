import { describe, expect, it } from "vitest";
import { parseBackup, toCSV } from "../backup";

const good = { id: "a", kind: "diary", data: { date: "2026-01-01" }, updatedAt: "2026-01-01T00:00:00.000Z", deleted: false };

describe("parseBackup", () => {
  it("正しいバックアップを読み、deleted を真偽値にそろえる", () => {
    const text = JSON.stringify({ app: "farm-app", version: 2, records: [good, { ...good, id: "b", deleted: 1 }, { ...good, id: "c", deleted: undefined }] });
    const r = parseBackup(text);
    expect(r.map((x) => [x.id, x.deleted])).toEqual([["a", false], ["b", true], ["c", false]]);
  });
  it("JSON でなければ日本語のエラー", () => {
    expect(() => parseBackup("{壊れた")).toThrow("JSON 形式ではありません");
    expect(() => parseBackup("")).toThrow("JSON 形式ではありません");
  });
  it("records がない他のファイルははじく", () => {
    expect(() => parseBackup(JSON.stringify({ foo: 1 }))).toThrow("バックアップファイルではありません");
    expect(() => parseBackup(JSON.stringify([good]))).toThrow("バックアップファイルではありません");
    expect(() => parseBackup(JSON.stringify({ records: "x" }))).toThrow("バックアップファイルではありません");
    expect(() => parseBackup("123")).toThrow("バックアップファイルではありません");
  });
  it("JSON が null でも日本語のエラー（TypeError にしない）", () => {
    expect(() => parseBackup("null")).toThrow("バックアップファイルではありません");
  });
  it("形の合わないレコードは捨てる", () => {
    const bad = [
      null, 1, "x",
      { ...good, id: 1 },
      { ...good, kind: "unknown" },
      { ...good, data: "x" },
      { ...good, updatedAt: 0 },
    ];
    expect(parseBackup(JSON.stringify({ records: [...bad, good] })).map((r) => r.id)).toEqual(["a"]);
  });
  it("data が null や配列のレコードも捨てる（画面で読むと落ちる）", () => {
    const r = parseBackup(JSON.stringify({ records: [{ ...good, id: "n", data: null }, { ...good, id: "arr", data: [] }, good] }));
    expect(r.map((x) => x.id)).toEqual(["a"]);
  });
});

describe("toCSV", () => {
  it("カンマ・改行・ダブルクォートを含むセルはクォートし、\"\" に二重化する", () => {
    expect(toCSV([["a,b", 'say "hi"', "1行目\n2行目", "cr\rx", "普通"]])).toBe('"a,b","say ""hi""","1行目\n2行目","cr\rx",普通');
  });
  it("行は CRLF で区切り、null/undefined は空、数値はそのまま", () => {
    expect(toCSV([["日付", "金額"], ["2026-01-01", 1200], [null, undefined]])).toBe("日付,金額\r\n2026-01-01,1200\r\n,");
  });
  it("空の行・空の表", () => {
    expect(toCSV([])).toBe("");
    expect(toCSV([[]])).toBe("");
  });
});
