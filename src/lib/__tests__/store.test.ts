import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Store } from "../store";
import type { Diary, Rec } from "../types";
import { emptyDiary } from "../constants";

const diary = (patch: Partial<Diary> = {}): Diary => ({ ...emptyDiary(), date: "2026-05-01", crop: "トマト", ...patch });
const T0 = new Date("2026-05-01T00:00:00.000Z");
const at = (ms: number) => vi.setSystemTime(new Date(T0.getTime() + ms));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  at(0);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Store: put / get / remove / restore", () => {
  it("put は id を返し、list と get で読める（id はデータに含めない）", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    expect(typeof id).toBe("string");
    expect(s.get("diary", id)).toMatchObject({ id, crop: "トマト" });
    expect(s.list("diary")).toHaveLength(1);
    expect((s.records.get(id)!.data as unknown as { id?: string }).id).toBeUndefined();
  });

  it("put に id を渡すと更新になり、data に紛れた id は保存しない", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    s.put("diary", { ...diary({ crop: "きゅうり" }), id: "別のID" } as Diary, id);
    expect(s.list("diary")).toHaveLength(1);
    expect(s.get("diary", id)?.crop).toBe("きゅうり");
    expect(s.get("diary", id)?.id).toBe(id);
  });

  it("get は種類が違うと undefined", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    expect(s.get("shipment", id)).toBeUndefined();
  });

  it("remove で一覧から消え、restore で戻る。どちらも outbox に入り updatedAt が進む", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    s.markPushed(s.pendingRecords());
    expect(s.outbox.size).toBe(0);
    at(1000);
    s.remove(id);
    expect(s.list("diary")).toHaveLength(0);
    expect(s.get("diary", id)).toBeUndefined();
    expect(s.records.get(id)!.deleted).toBe(true);
    expect(s.outbox.has(id)).toBe(true);
    const delAt = s.records.get(id)!.updatedAt;
    s.markPushed(s.pendingRecords());
    at(2000);
    s.restore(id);
    expect(s.get("diary", id)?.crop).toBe("トマト");
    expect(s.outbox.has(id)).toBe(true);
    expect(s.records.get(id)!.updatedAt > delAt).toBe(true);
  });

  it("存在しない id の remove / restore は何もしない", () => {
    const s = new Store();
    const v = s.getVersion();
    s.remove("nope");
    s.restore("nope");
    expect(s.getVersion()).toBe(v);
    expect(s.records.size).toBe(0);
  });
});

describe("Store: list のキャッシュと購読", () => {
  it("同じ version では同じ配列を返し、変更後は新しい配列", () => {
    const s = new Store();
    s.put("diary", diary());
    const a = s.list("diary");
    expect(s.list("diary")).toBe(a);
    s.put("diary", diary());
    const b = s.list("diary");
    expect(b).not.toBe(a);
    expect(b).toHaveLength(2);
    expect(a).toHaveLength(1);
  });

  it("種類ごとに別のキャッシュ", () => {
    const s = new Store();
    s.put("diary", diary());
    s.put("crop", { name: "トマト", order: 0 });
    expect(s.list("diary")).toHaveLength(1);
    expect(s.list("crop")).toEqual([{ id: expect.any(String), name: "トマト", order: 0 }]);
  });

  it("subscribe したリスナーは変更で呼ばれ、解除後は呼ばれない", () => {
    const s = new Store();
    const l = vi.fn();
    const off = s.subscribe(l);
    s.put("diary", diary());
    expect(l).toHaveBeenCalledTimes(1);
    off();
    s.put("diary", diary());
    expect(l).toHaveBeenCalledTimes(1);
  });
});

describe("Store: outbox / markPushed", () => {
  it("pendingRecords は outbox のレコードを返す", () => {
    const s = new Store();
    const a = s.put("diary", diary());
    const b = s.put("diary", diary());
    expect(s.pendingRecords().map((r) => r.id).sort()).toEqual([a, b].sort());
  });

  it("送信後に変更されていなければ outbox から外れる", () => {
    const s = new Store();
    s.put("diary", diary());
    s.markPushed(s.pendingRecords());
    expect(s.outbox.size).toBe(0);
    expect(s.pendingRecords()).toEqual([]);
  });

  it("送信中にもう一度変更されたら outbox に残る", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    const sent = s.pendingRecords();
    at(500);
    s.put("diary", diary({ memo: "追記" }), id);
    s.markPushed(sent);
    expect(s.outbox.has(id)).toBe(true);
    expect(s.pendingRecords()[0].data).toMatchObject({ memo: "追記" });
  });

  it("送信中の変更が同じミリ秒でも outbox に残る（時刻の同一性だけで判定しない）", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    const sent = s.pendingRecords();
    // 時刻を進めずにもう一度変更（素早い連続操作・端末時計の分解能が粗い場合）
    s.put("diary", diary({ memo: "追記" }), id);
    s.markPushed(sent);
    expect(s.outbox.has(id)).toBe(true);
  });
});

describe("Store: mergeRemote（新しい方が勝つ）", () => {
  const remote = (id: string, updatedAt: string, crop: string, deleted = false): Rec =>
    ({ id, kind: "diary", data: diary({ crop }), updatedAt, deleted }) as Rec;

  it("端末にないレコードは追加され、outbox には入らない", () => {
    const s = new Store();
    s.mergeRemote([remote("r1", "2026-05-01T00:00:00.000Z", "なす")]);
    expect(s.get("diary", "r1")?.crop).toBe("なす");
    expect(s.outbox.size).toBe(0);
  });

  it("サーバーの方が新しければ上書き", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    s.markPushed(s.pendingRecords());
    s.mergeRemote([remote(id, "2026-05-02T00:00:00.000Z", "きゅうり")]);
    expect(s.get("diary", id)?.crop).toBe("きゅうり");
  });

  it("端末の方が新しければ端末を残し、outbox にも残る", () => {
    const s = new Store();
    at(10_000);
    const id = s.put("diary", diary({ crop: "端末" }));
    s.mergeRemote([remote(id, "2026-05-01T00:00:01.000Z", "古いサーバー")]);
    expect(s.get("diary", id)?.crop).toBe("端末");
    expect(s.outbox.has(id)).toBe(true);
  });

  it("同じ時刻のものが返ってきたら outbox から外す（自分の送信の反映）", () => {
    const s = new Store();
    const id = s.put("diary", diary());
    const mine = s.records.get(id)!;
    s.mergeRemote([{ ...mine }]);
    expect(s.outbox.has(id)).toBe(false);
  });

  it("サーバー側の削除も取り込む", () => {
    const s = new Store();
    s.mergeRemote([remote("r1", "2026-05-01T00:00:00.000Z", "なす")]);
    s.mergeRemote([remote("r1", "2026-05-03T00:00:00.000Z", "なす", true)]);
    expect(s.list("diary")).toHaveLength(0);
  });

  it("空配列なら version を変えない", () => {
    const s = new Store();
    const v = s.getVersion();
    s.mergeRemote([]);
    expect(s.getVersion()).toBe(v);
  });
});

describe("Store: importRecords", () => {
  it("新しいものだけ取り込んで outbox に積む", () => {
    const s = new Store();
    const id = s.put("diary", diary({ crop: "今" }));
    s.markPushed(s.pendingRecords());
    s.importRecords([
      { id, kind: "diary", data: diary({ crop: "古い" }), updatedAt: "2000-01-01T00:00:00.000Z", deleted: false },
      { id: "n1", kind: "diary", data: diary({ crop: "新規" }), updatedAt: "2000-01-01T00:00:00.000Z", deleted: false },
    ]);
    expect(s.get("diary", id)?.crop).toBe("今");
    expect(s.get("diary", "n1")?.crop).toBe("新規");
    expect([...s.outbox]).toEqual(["n1"]);
  });
});

describe("Store: 永続化と setScope", () => {
  it("localStorage に保存され、新しい Store で読み戻せる", () => {
    const s = new Store();
    const id = s.put("diary", diary({ memo: "保存" }));
    expect(localStorage.getItem("farm2.records.local")).toContain("保存");
    expect(JSON.parse(localStorage.getItem("farm2.outbox.local")!)).toEqual([id]);
    const s2 = new Store();
    expect(s2.get("diary", id)?.memo).toBe("保存");
    expect(s2.outbox.has(id)).toBe(true);
  });

  it("setScope で保存先が切り替わり、データも切り替わる。戻せば元のデータ", () => {
    const s = new Store();
    s.put("diary", diary({ memo: "端末" }));
    const before = s.list("diary");
    s.setScope("farm-1");
    expect(s.scope).toBe("farm-1");
    expect(s.list("diary")).toEqual([]);
    expect(s.list("diary")).not.toBe(before);
    expect(s.outbox.size).toBe(0);
    s.put("diary", diary({ memo: "農場" }));
    expect(localStorage.getItem("farm2.records.farm-1")).toContain("農場");
    s.setScope("local");
    expect(s.list("diary").map((d) => d.memo)).toEqual(["端末"]);
  });

  it("選んだ scope は保存され、次回起動時もその scope で開く", () => {
    const s = new Store();
    s.setScope("farm-1");
    s.put("diary", diary({ memo: "農場" }));
    const s2 = new Store();
    expect(s2.scope).toBe("farm-1");
    expect(s2.list("diary").map((d) => d.memo)).toEqual(["農場"]);
    expect(Store.readScope("farm-1")).toHaveLength(1);
    expect(Store.readScope("local")).toHaveLength(0);
  });

  it("同じ scope への setScope は何もしない", () => {
    const s = new Store();
    const v = s.getVersion();
    s.setScope("local");
    expect(s.getVersion()).toBe(v);
  });

  it("localStorage が壊れていても空で起動する", () => {
    localStorage.setItem("farm2.records.local", "{壊れた");
    localStorage.setItem("farm2.outbox.local", "x");
    const s = new Store();
    expect(s.records.size).toBe(0);
    expect(s.outbox.size).toBe(0);
  });
});
