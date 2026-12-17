# 他のアプリとの連携ガイド

農場管理アプリのデータは Supabase（PostgreSQL）に保存しています。
別のアプリ（Web、スマホ、サーバー、どれでも）から同じデータを読み書きするための取り決めをまとめます。

## 接続のしかた

| 方式 | 向いている場面 | アクセス権 |
|---|---|---|
| A. 利用者としてログイン（推奨） | 同じ人が両方のアプリを使う、画面のあるアプリ | 公開キー＋ログイン。RLS により所属する農場のデータだけが見える |
| B. サーバー間連携 | バッチ処理や集計サーバー | `service_role` キー（**サーバー側だけ**で使う。全データにアクセスできるので、扱いに注意） |

- A の場合は、同じ Supabase プロジェクトの URL と公開キーを使い、`supabase.auth.signInWithPassword` でログインします。アカウントは両方のアプリで共通です。
- 新しい表が必要になったら、`farm_id` 列を持たせて、`public.is_farm_member(farm_id)` を使った RLS ポリシーを付けると、同じ「農場単位」のアクセス権になります。

## テーブル

### `farms`（農場）
`id uuid`, `name text`, `invite_code text`, `created_by uuid`, `created_at timestamptz`

### `farm_members`（農場のメンバー）
`farm_id uuid`, `user_id uuid`, `role 'owner' | 'member'`, `joined_at`

### `records`（すべてのデータ）
| 列 | 内容 |
|---|---|
| `id uuid` | レコードの ID（クライアントで UUID を作る） |
| `farm_id uuid` | どの農場のデータか |
| `kind text` | `diary`（作業日誌）, `shipment`（出荷）, `todo`, `pesticide`（農薬）, `fertilizer`（肥料）, `material`（その他資材）, `crop`（作物リスト）, `location`（場所リスト） |
| `data jsonb` | 中身（形は `src/lib/types.ts` を参照） |
| `updated_at timestamptz` | 変更した時刻。**書き込むときは必ず現在時刻を入れる**。これより古い時刻での更新はサーバーが無視する |
| `deleted boolean` | 削除の印。**行は物理削除せず、`deleted = true` に更新する**（他の端末に削除を伝えるため） |
| `updated_by uuid` | 最後に変更した人（サーバーが自動で入れる） |
| `server_updated_at timestamptz` | サーバーに届いた時刻（自動）。差分を取るときはこれより新しい行を取る |

## 読みやすいビュー（読み取り専用）
- `v_diary`：日付・作物・場所・作業・時間・農薬 ID・対象病害虫・希釈倍数・散布量・肥料・メモ
- `v_shipment`：日付・作物・場所・出荷先・数量・単位・金額・メモ
- `v_pesticide`：農薬名・FRAC・IRAC・使用回数上限・収穫前日数・適用作物

どれも削除済みを除き、見る人のアクセス権（RLS）がそのまま効きます。

## 書き込みの例（JavaScript）

```js
await supabase.from("records").upsert({
  id: crypto.randomUUID(),
  farm_id: farmId,
  kind: "shipment",
  data: { date: "2026-12-17", crop: "トマト", location: "ハウス1", channel: "直売", amount: "10", unit: "kg", price: "6000", memo: "" },
  updated_at: new Date().toISOString(),
  deleted: false,
});
```

数値も文字列で入れています（入力途中の値をそのまま保存できるようにするため）。集計するときは数値に変換してください（ビューは変換済みです）。

## 変更の通知
`records` は Supabase Realtime に登録してあるので、`postgres_changes` を購読すれば、他のアプリでの変更をすぐ受け取れます。
