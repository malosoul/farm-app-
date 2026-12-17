// 端末内ストア（ローカルファースト）。
// - 画面はここだけを読み書きする。保存は即座に端末内（localStorage）へ。
// - クラウド接続中は、変更を outbox に積み、sync.ts がまとめて Supabase へ送る。
// - 電波がなくても入力でき、つながったときに同期される。

import { useSyncExternalStore } from "react";
import type { DataByKind, Item, Kind, Rec } from "./types";

const SCOPE_KEY = "farm2.scope"; // "local" または 農場ID
const recKey = (scope: string) => `farm2.records.${scope}`;
const outboxKey = (scope: string) => `farm2.outbox.${scope}`;

type Listener = () => void;

export const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

function readJSON<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** 更新時刻。同じレコードの前回より必ず新しくする（同じミリ秒の連続変更を区別するため） */
function stamp(prev?: string): string {
  const now = new Date();
  if (prev && now.toISOString() <= prev) return new Date(new Date(prev).getTime() + 1).toISOString();
  return now.toISOString();
}

class Store {
  scope: string;
  records = new Map<string, Rec>();
  outbox = new Set<string>();
  private listeners = new Set<Listener>();
  /** 端末での変更（put / remove / restore / import）だけを知らせる。同期の送信きっかけに使う */
  private localListeners = new Set<Listener>();
  private version = 0;
  private cache = new Map<string, { version: number; value: unknown }>();

  constructor() {
    this.scope = readJSON<string>(SCOPE_KEY, "local");
    this.load();
  }

  private load() {
    this.records = new Map(readJSON<Rec[]>(recKey(this.scope), []).map((r) => [r.id, r]));
    this.outbox = new Set(readJSON<string[]>(outboxKey(this.scope), []));
    this.bump();
  }

  private persist() {
    try {
      localStorage.setItem(recKey(this.scope), JSON.stringify([...this.records.values()]));
      localStorage.setItem(outboxKey(this.scope), JSON.stringify([...this.outbox]));
    } catch (e) {
      console.error("端末への保存に失敗しました", e);
    }
  }

  private bump() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  getVersion = () => this.version;

  onLocalChange(l: Listener) {
    this.localListeners.add(l);
    return () => this.localListeners.delete(l);
  }

  private changedLocally() {
    this.persist();
    this.bump();
    this.localListeners.forEach((l) => l());
  }

  /** 保存先を切り替える（"local" か 農場ID）。 */
  setScope(scope: string) {
    if (scope === this.scope) return;
    this.scope = scope;
    localStorage.setItem(SCOPE_KEY, JSON.stringify(scope));
    this.load();
  }

  /** 種類ごとの一覧（削除済みを除く）。同じ version の間は同じ配列を返す。 */
  list<K extends Kind>(kind: K): Item<K>[] {
    const key = `list:${kind}`;
    const hit = this.cache.get(key);
    if (hit && hit.version === this.version) return hit.value as Item<K>[];
    const out: Item<K>[] = [];
    for (const r of this.records.values()) {
      if (r.kind === kind && !r.deleted) out.push({ ...(r.data as DataByKind[K]), id: r.id });
    }
    this.cache.set(key, { version: this.version, value: out });
    return out;
  }

  get<K extends Kind>(kind: K, id: string): Item<K> | undefined {
    const r = this.records.get(id);
    if (!r || r.kind !== kind || r.deleted) return undefined;
    return { ...(r.data as DataByKind[K]), id: r.id };
  }

  /** 追加・更新。id を省略すると新規。戻り値は id。 */
  put<K extends Kind>(kind: K, data: DataByKind[K], id?: string): string {
    const rid = id ?? newId();
    const clean = { ...(data as object) } as DataByKind[K] & { id?: string };
    delete clean.id;
    this.records.set(rid, { id: rid, kind, data: clean, updatedAt: stamp(this.records.get(rid)?.updatedAt), deleted: false });
    this.outbox.add(rid);
    this.changedLocally();
    return rid;
  }

  remove(id: string) {
    const r = this.records.get(id);
    if (!r) return;
    this.records.set(id, { ...r, deleted: true, updatedAt: stamp(r.updatedAt) });
    this.outbox.add(id);
    this.changedLocally();
  }

  /** 削除の取り消し用 */
  restore(id: string) {
    const r = this.records.get(id);
    if (!r) return;
    this.records.set(id, { ...r, deleted: false, updatedAt: stamp(r.updatedAt) });
    this.outbox.add(id);
    this.changedLocally();
  }

  // ---- 同期・移行用（画面からは使わない） ----

  /** サーバーから来たレコードを取り込む。端末側の方が新しければ端末側を残す。 */
  mergeRemote(remote: Rec[]) {
    let changed = false;
    for (const r of remote) {
      const local = this.records.get(r.id);
      if (local && local.updatedAt > r.updatedAt) continue;
      if (local && this.outbox.has(r.id) && local.updatedAt === r.updatedAt) this.outbox.delete(r.id);
      this.records.set(r.id, r);
      changed = true;
    }
    if (changed) {
      this.persist();
      this.bump();
    }
  }

  pendingRecords(): Rec[] {
    return [...this.outbox].map((id) => this.records.get(id)).filter((r): r is Rec => !!r);
  }

  /** 送信できたものを outbox から外す（送信後にまた変更されたものは残す） */
  markPushed(sent: Rec[]) {
    for (const s of sent) {
      const cur = this.records.get(s.id);
      if (cur && cur.updatedAt === s.updatedAt) this.outbox.delete(s.id);
    }
    this.persist();
    this.bump();
  }

  /** 別の保存先のレコードを、今の保存先にまとめて追加する（端末データをクラウドへ移すとき） */
  importRecords(recs: Rec[]) {
    for (const r of recs) {
      const local = this.records.get(r.id);
      if (local && local.updatedAt >= r.updatedAt) continue;
      this.records.set(r.id, r);
      this.outbox.add(r.id);
    }
    this.changedLocally();
  }

  allRecords(): Rec[] {
    return [...this.records.values()];
  }

  static readScope(scope: string): Rec[] {
    return readJSON<Rec[]>(recKey(scope), []);
  }

  static writeScope(scope: string, recs: Rec[]) {
    localStorage.setItem(recKey(scope), JSON.stringify(recs));
  }
}

export const store = new Store();

/** 画面用フック：種類ごとの一覧を購読する */
export function useItems<K extends Kind>(kind: K): Item<K>[] {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store.list(kind);
}

/** 作物・場所の名前一覧（並び順どおり） */
export function useNames(kind: "crop" | "location"): string[] {
  const items = useItems(kind);
  return [...items].sort((a, b) => a.order - b.order).map((i) => i.name);
}

export { Store };
