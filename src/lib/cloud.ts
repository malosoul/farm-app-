// Supabase（クラウド）との接続と同期。
// URL と公開キー（anon / publishable key）はビルド時の環境変数で入れる：
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
// 公開キーはブラウザに出ても問題ない設計（データは RLS で農場メンバーにしか見えない）。

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { DEFAULT_CROPS, DEFAULT_LOCATIONS } from "./constants";
import { newId, Store, store } from "./store";
import type { Kind, Rec } from "./types";

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = URL_ && KEY ? createClient(URL_, KEY) : null;

export interface CloudState {
  configured: boolean;
  user: { id: string; email: string } | null;
  farm: { id: string; name: string; inviteCode: string; role: "owner" | "member" } | null;
  farms: { id: string; name: string }[];
  status: "local" | "offline" | "syncing" | "synced" | "error";
  pending: number;
  lastSyncedAt: string | null;
  error: string | null;
}

type FarmRow = { id: string; name: string; invite_code: string; role: "owner" | "member" };

let state: CloudState = {
  configured: !!supabase,
  user: null,
  farm: null,
  farms: [],
  status: "local",
  pending: store.outbox.size,
  lastSyncedAt: null,
  error: null,
};
let farmRows: FarmRow[] = [];
const listeners = new Set<() => void>();

function set(patch: Partial<CloudState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useCloud(): CloudState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const getCloud = () => state;

// ---- エラーメッセージを日本語に ----
function ja(e: unknown): Error {
  const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  const table: [RegExp, string][] = [
    [/Invalid login credentials/i, "メールアドレスかパスワードが違います"],
    [/Email not confirmed/i, "メールアドレスの確認がまだです。届いたメールのリンクを開いてください"],
    [/User already registered/i, "このメールアドレスはすでに登録されています"],
    [/Password should be at least/i, "パスワードは6文字以上にしてください"],
    [/rate limit/i, "短い時間に操作が多すぎます。少し待ってからもう一度お試しください"],
    [/Failed to fetch|NetworkError|network/i, "インターネットにつながっていません"],
    [/invalid.*email|Unable to validate email/i, "メールアドレスの形式が正しくありません"],
  ];
  for (const [re, ja] of table) if (re.test(msg)) return new Error(ja);
  return new Error(msg || "エラーが発生しました");
}

const need = () => {
  if (!supabase) throw new Error("クラウドが設定されていません");
  return supabase;
};

// ---- 変換 ----
const iso = (s: string) => new Date(s).toISOString();
const toRec = (r: { id: string; kind: Kind; data: unknown; updated_at: string; deleted: boolean }): Rec =>
  ({ id: r.id, kind: r.kind, data: r.data, updatedAt: iso(r.updated_at), deleted: r.deleted }) as Rec;

// ---- 認証 ----
export async function signIn(email: string, password: string) {
  const { error } = await need().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw ja(error);
}

/** 新規登録。メール確認が必要な設定のときは true を返す */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await need().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw ja(error);
  return !data.session;
}

export async function sendPasswordReset(email: string) {
  const { error } = await need().auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
  if (error) throw ja(error);
}

export async function signOut() {
  await need().auth.signOut();
}

// ---- 農場 ----
async function loadFarms() {
  const sb = need();
  const uid = state.user?.id;
  if (!uid) return;
  const { data, error } = await sb.from("farm_members").select("role, farms(id, name, invite_code)").eq("user_id", uid);
  if (error) throw ja(error);
  type Row = { role: "owner" | "member"; farms: { id: string; name: string; invite_code: string } | { id: string; name: string; invite_code: string }[] | null };
  farmRows = ((data ?? []) as Row[])
    .map((r) => ({ f: Array.isArray(r.farms) ? r.farms[0] : r.farms, role: r.role }))
    .filter((x): x is { f: { id: string; name: string; invite_code: string }; role: "owner" | "member" } => !!x.f)
    .map(({ f, role }) => ({ id: f.id, name: f.name, invite_code: f.invite_code, role }));
  set({ farms: farmRows.map((f) => ({ id: f.id, name: f.name })) });
}

function applyFarm(farmId: string | null) {
  const f = farmId ? farmRows.find((x) => x.id === farmId) : undefined;
  if (f) {
    store.setScope(f.id);
    set({ farm: { id: f.id, name: f.name, inviteCode: f.invite_code, role: f.role }, pending: store.outbox.size });
    subscribeRealtime(f.id);
    void syncNow();
  } else {
    store.setScope("local");
    unsubscribeRealtime();
    set({ farm: null, status: "local", pending: store.outbox.size, lastSyncedAt: null });
  }
}

export async function createFarm(name: string) {
  const { data, error } = await need().rpc("create_farm", { p_name: name.trim() || "わが家の農場" });
  if (error) throw ja(error);
  await loadFarms();
  applyFarm((data as { id: string }).id);
  // 最初の農場には、この端末のデータ（作物・場所リストを含む）を入れておく
  await uploadLocalData();
}

export async function joinFarm(code: string) {
  const { data, error } = await need().rpc("join_farm", { p_code: code });
  if (error) throw ja(error);
  await loadFarms();
  applyFarm((data as { id: string }).id);
}

export async function regenerateInviteCode() {
  const f = state.farm;
  if (!f) return;
  const { data, error } = await need().rpc("regenerate_invite_code", { p_farm: f.id });
  if (error) throw ja(error);
  await loadFarms();
  applyFarm(f.id);
  return data as string;
}

export async function switchFarm(farmId: string) {
  applyFarm(farmId === "local" ? null : farmId);
}

/** この端末だけにあるデータ（作物・場所リストを除く）の件数 */
export function localDataCount(): number {
  const inFarm = store.scope !== "local" ? new Set(store.allRecords().map((r) => r.id)) : new Set<string>();
  return Store.readScope("local").filter((r) => !r.deleted && r.kind !== "crop" && r.kind !== "location" && !inFarm.has(r.id)).length;
}

/**
 * この端末だけにあるデータを、今の農場に追加する。
 * 作物・場所・農薬・肥料・資材は「同じ名前」がすでにあれば追加せず、日誌の参照先をそちらに付け替える。
 */
export function mergeLocalInto(local: Rec[], existing: Rec[]): Rec[] {
  const now = new Date().toISOString();
  const named: Kind[] = ["crop", "location", "pesticide", "fertilizer", "material"];
  const byName = new Map<string, string>(); // kind|name → 既存 id
  let maxOrder: Record<string, number> = { crop: -1, location: -1 };
  for (const r of existing) {
    if (r.deleted || !named.includes(r.kind)) continue;
    const d = r.data as { name: string; order?: number };
    byName.set(`${r.kind}|${d.name}`, r.id);
    if (r.kind === "crop" || r.kind === "location") maxOrder[r.kind] = Math.max(maxOrder[r.kind], d.order ?? 0);
  }
  const existingIds = new Set(existing.map((r) => r.id));
  const remap = new Map<string, string>();
  const out: Rec[] = [];
  for (const r of local) {
    // 一度送ったもの（同じ id）は送り直さない。農場側の編集や削除を古い内容で上書きしないため
    if (r.deleted || existingIds.has(r.id)) continue;
    if (named.includes(r.kind)) {
      const d = r.data as { name: string; order?: number };
      const hit = byName.get(`${r.kind}|${d.name}`);
      if (hit) {
        remap.set(r.id, hit);
        continue;
      }
      if (r.kind === "crop" || r.kind === "location") {
        maxOrder = { ...maxOrder, [r.kind]: maxOrder[r.kind] + 1 };
        out.push({ ...r, data: { ...d, order: maxOrder[r.kind] }, updatedAt: now } as Rec);
        continue;
      }
    }
    out.push({ ...r, updatedAt: now });
  }
  // 日誌の農薬・肥料の参照を付け替え
  return out.map((r) => {
    if (r.kind !== "diary") return r;
    const d = r.data as Rec<"diary">["data"];
    return {
      ...r,
      data: {
        ...d,
        pesticideId: d.pesticideId ? remap.get(d.pesticideId) ?? d.pesticideId : "",
        fertilizers: (d.fertilizers || []).map((u) => ({ ...u, fertilizerId: remap.get(u.fertilizerId) ?? u.fertilizerId })),
      },
    } as Rec;
  });
}

export async function uploadLocalData(): Promise<number> {
  if (!state.farm) throw new Error("農場が選ばれていません");
  await syncNow(); // 先に農場の最新データを取る（重複を避けるため）
  let local = Store.readScope("local");
  if (local.length === 0) {
    // 端末にデータがなくても、作物・場所リストだけは用意する
    const now = new Date().toISOString();
    local = [
      ...DEFAULT_CROPS.map((name, order) => ({ id: newId(), kind: "crop", data: { name, order }, updatedAt: now, deleted: false }) as Rec),
      ...DEFAULT_LOCATIONS.map((name, order) => ({ id: newId(), kind: "location", data: { name, order }, updatedAt: now, deleted: false }) as Rec),
    ];
  }
  const recs = mergeLocalInto(local, store.allRecords());
  store.importRecords(recs);
  await syncNow();
  return recs.filter((r) => r.kind !== "crop" && r.kind !== "location").length;
}

// ---- 同期 ----
const cursorKey = (farmId: string) => `farm2.cursor.${farmId}`;
let syncing: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (syncing) {
    again = true;
    return syncing;
  }
  syncing = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

async function syncOnce() {
  const sb = supabase;
  const farm = state.farm;
  if (!sb || !farm || !state.user) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    set({ status: "offline", pending: store.outbox.size });
    return;
  }
  set({ status: "syncing" });
  try {
    // 送信
    const pending = store.pendingRecords();
    for (let i = 0; i < pending.length; i += 500) {
      const batch = pending.slice(i, i + 500);
      const { error } = await sb.from("records").upsert(
        batch.map((r) => ({ id: r.id, farm_id: farm.id, kind: r.kind, data: r.data, updated_at: r.updatedAt, deleted: r.deleted })),
      );
      if (error) throw error;
      if (store.scope !== farm.id) return; // 途中で農場を切り替えた
      store.markPushed(batch);
    }
    // 受信（差分）。同時に書き込まれた行を取りこぼさないよう、前回から1分さかのぼって取る
    let cursor = localStorage.getItem(cursorKey(farm.id)) || "1970-01-01T00:00:00Z";
    const since = new Date(new Date(cursor).getTime() - 60_000).toISOString();
    let from = 0;
    for (;;) {
      const { data, error } = await sb
        .from("records")
        .select("id, kind, data, updated_at, deleted, server_updated_at")
        .eq("farm_id", farm.id)
        .gt("server_updated_at", since)
        .order("server_updated_at", { ascending: true })
        .range(from, from + 999);
      if (error) throw error;
      if (store.scope !== farm.id) return;
      const rows = data ?? [];
      store.mergeRemote(rows.map(toRec));
      for (const r of rows) if (r.server_updated_at > cursor) cursor = r.server_updated_at;
      if (rows.length < 1000) break;
      from += 1000;
    }
    localStorage.setItem(cursorKey(farm.id), cursor);
    set({ status: "synced", lastSyncedAt: new Date().toISOString(), error: null, pending: store.outbox.size });
  } catch (e) {
    const err = ja(e);
    const offline = /インターネット/.test(err.message);
    set({ status: offline ? "offline" : "error", error: offline ? null : err.message, pending: store.outbox.size });
  }
}

// 変更があったら少し待ってまとめて送る
let pushTimer: ReturnType<typeof setTimeout> | undefined;
function schedule(ms = 1500) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), ms);
}

let channel: RealtimeChannel | null = null;
function subscribeRealtime(farmId: string) {
  unsubscribeRealtime();
  if (!supabase) return;
  channel = supabase
    .channel(`records:${farmId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "records", filter: `farm_id=eq.${farmId}` }, () => schedule(500))
    .subscribe();
}
function unsubscribeRealtime() {
  if (channel && supabase) void supabase.removeChannel(channel);
  channel = null;
}

// ---- 起動 ----
let started = false;
export function startCloud() {
  if (started) return;
  started = true;

  store.subscribe(() => {
    if (store.outbox.size !== state.pending) set({ pending: store.outbox.size });
  });
  store.onLocalChange(() => {
    if (state.farm) schedule();
  });

  if (!supabase) return;
  const sb = supabase;

  const onSession = async (user: { id: string; email?: string } | null) => {
    if (!user) {
      farmRows = [];
      set({ user: null, farms: [] });
      applyFarm(null);
      return;
    }
    if (state.user?.id === user.id && state.farm) return;
    set({ user: { id: user.id, email: user.email ?? "" } });
    try {
      await loadFarms();
      const want = store.scope !== "local" ? store.scope : farmRows[0]?.id ?? null;
      applyFarm(farmRows.some((f) => f.id === want) ? want : farmRows[0]?.id ?? null);
    } catch (e) {
      // オフラインで起動したとき：前回の農場の端末内データでそのまま使えるようにする
      if (store.scope !== "local") set({ status: "offline", error: null });
      else set({ status: "error", error: ja(e).message });
    }
  };

  sb.auth.onAuthStateChange((_event, session) => {
    // コールバック内で await すると supabase-js が詰まるので、次のタイミングで実行
    setTimeout(() => void onSession(session?.user ?? null), 0);
  });

  window.addEventListener("online", () => void syncNow());
  window.addEventListener("offline", () => set({ status: "offline" }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncNow();
  });
  setInterval(() => void syncNow(), 60_000);
}
