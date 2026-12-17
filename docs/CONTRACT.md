# チーム内の取り決め（画面 ⇔ データ層）

画面（CD 担当：`src/components/`, `src/pages/`, `src/styles.css`, `src/App.tsx`, `src/main.tsx`）は、
データ層（リード担当：`src/lib/`）を下記の API だけで使う。`src/lib/` は画面側から編集しない。

## src/lib/types.ts（実装済み）
`Kind`, `Diary`, `Shipment`, `Todo`, `Pesticide`, `Fertilizer`, `Material`, `NamedItem`, `Item<K>` など。

## src/lib/store.ts（実装済み）
- `useItems(kind)` → `Item<kind>[]`（削除済みを除く。並び替えは画面側で）
- `useNames("crop" | "location")` → `string[]`（並び順どおり）
- `store.put(kind, data, id?)` → id（id 省略で新規）
- `store.remove(id)` / `store.restore(id)`（削除の「元に戻す」に使う）
- `store.get(kind, id)`

## src/lib/constants.ts
- `WORK_TYPES: string[]`, `CHANNELS: string[]`, `UNITS: string[]`, `WEATHERS`, `FERTILIZER_TYPES`, `PRIORITIES`
- `emptyDiary(): Diary`, `emptyShipment(): Shipment`, `emptyTodo(): Todo`, `emptyPesticide()`, `emptyFertilizer()`, `emptyMaterial()`
- `today(): string`（YYYY-MM-DD, 端末のローカル日付）, `fmtDate(d): string`（例「3月13日(金)」）, `fmtYen(n): string`

## src/lib/domain.ts（農業の計算）
- `pesticideUsageOf(diaries, pesticides, pesticideId, year?)` → `{ used: number; max: number | null; remaining: number | null }`（画面ではこちらを使う）
- `pesticideUsage(diaries, pesticideId, year?, maxUses?)` → 同上（低レベル版）
- `Route` と `Alert` 型は domain.ts から export
- `isApplicable(pesticide, crop)` → `boolean | null`（適用作物未登録なら null）
- `rotationWarning(diaries, pesticides, pesticideId, ctx?)` → `boolean`。`ctx = { excludeId?, date?, crop?, location? }`：その日付以前の、同じ作物・場所の直前の防除と比べる（日誌フォームでは全部渡す。資材一覧では省略＝今日時点で全体の直前と比較）
- `npkTotal(uses: FertilizerUse[], fertilizers)` → `{ N: number; P: number; K: number }`（kg）
- `preharvestBlocks(diaries, pesticides, crop, location, date)` → `{ pesticideName: string; sprayDate: string; okDate: string }[]`
  （その作物・場所で、収穫前日数を満たしていない防除の一覧。出荷・収穫の入力時に警告表示）
- `alerts(state)` → `Alert[]`（ホーム画面用。期限切れ ToDo、農薬回数上限間近、収穫前日数 など）
  - `state = { diaries, shipments, todos, pesticides }`, `Alert = { level: "danger" | "warn" | "info"; title: string; detail: string; to?: Route }`
- `lastDiary(diaries)` → 直近の日誌（「前回と同じ」入力用）
- 集計：
  - `salesByMonth(shipments, year)` → `{ month: 1..12; total: number }[]`
  - `salesByCrop(shipments, year)` → `{ crop: string; total: number }[]`（多い順）
  - `salesByChannel(shipments, year)` → `{ channel: string; total: number }[]`
  - `hoursByWorkType(diaries, year)` → `{ workType: string; hours: number }[]`
  - `hoursByMonth(diaries, year)` → `{ month: number; hours: number }[]`
  - `years(diaries, shipments)` → データのある年（新しい順、今年は必ず含む）
- `Route = "home" | "diary" | "shipment" | "todo" | "menu" | "calendar" | "materials" | "analytics" | "ai" | "settings"`

## src/lib/cloud.ts（Supabase 接続・同期）
- `useCloud()` →
  ```ts
  {
    configured: boolean;            // Supabase の URL/キーがビルドに入っているか
    user: { id: string; email: string } | null;
    farm: { id: string; name: string; inviteCode: string; role: "owner" | "member" } | null;
    farms: { id: string; name: string }[];
    status: "local" | "offline" | "syncing" | "synced" | "error";
    pending: number;                // 未送信の件数
    lastSyncedAt: string | null;
    error: string | null;
  }
  ```
- `signIn(email, password)`, `signOut()`, `sendPasswordReset(email)` → `Promise<void>`（失敗時は日本語メッセージの Error を throw）
- `signUp(email, password)` → `Promise<boolean>`（true＝確認メールを送った。「メールのリンクを開いてください」と案内する）
- `regenerateInviteCode()` → `Promise<string | undefined>`（オーナーだけ。招待コードを作り直す）
- `startCloud()` → `main.tsx` で起動時に1回呼ぶ（`migrateLegacy()` のあと）
- `createFarm(name)`, `joinFarm(inviteCode)`, `switchFarm(farmId | "local")` → `Promise<void>`
- `uploadLocalData()` → `Promise<number>`（この端末だけにあるデータを今の農場に追加。件数を返す）
- `localDataCount()` → `number`
- `syncNow()` → `Promise<void>`

## src/lib/ai.ts（AI。キーはサーバー側にだけ置く）
- `aiAvailable()` → `boolean`（クラウドにログイン中のときだけ true）
- `askPlanting(crop: string)` → `Promise<PlantingAdvice>`
  `PlantingAdvice = { name; difficulty: "初級"|"中級"|"上級"; house: Stage; field: Stage; tip }`, `Stage = { sowing; transplant; harvest; notes }`
- `askPesticideInfo(name: string)` → `Promise<Partial<Pesticide>>`
- `askDiaryAdvice()` → `Promise<{ summary: string; advice: string[] }>`（直近の日誌・出荷から助言）
- 失敗時は日本語メッセージの Error を throw

## src/lib/backup.ts（データの持ち出し）
- `exportBackup()` → JSON ファイルをダウンロード
- `importBackup(file: File)` → `Promise<number>`（取り込んだ件数）
- `exportCSV(kind: "diary" | "shipment")` → CSV（Excel で開ける BOM 付き）をダウンロード。日誌 CSV は農薬使用記録としても使える列にする

## src/lib/migrate.ts
- `migrateLegacy()` → 旧アプリ（localStorage の `farm_diary` など）のデータを一度だけ取り込む。`main.tsx` の起動時に呼ぶ。
