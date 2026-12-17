# セットアップ手順（クラウド保存・共有・AI を使えるようにする）

クラウドの設定をしなくても、アプリは「この端末だけに保存」で使えます。
家族や従業員とデータを共有したり、AI 機能を使ったりするには、下の手順を一度だけ行ってください。

所要時間：30分ほど。費用：Supabase の無料プランの範囲で使えます。

---

## 1. Supabase のプロジェクトを作る

1. https://supabase.com で、GitHub アカウントを使ってサインアップします。
2. 「New project」を押して、次のように入力します。
   - Name：`farm-app` など
   - Database Password：自動生成のままで構いません（あとで使わないので、控えなくても大丈夫です）
   - Region：**Northeast Asia (Tokyo)**
3. 作成が終わるまで1〜2分待ちます。

## 2. データベースを準備する

1. 左のメニューから **SQL Editor** を開きます。
2. このリポジトリの `supabase/migrations/20261217000000_init.sql` の中身を全部コピーして貼り付け、**Run** を押します。
3. 「Success」と出れば完了です。

## 3. ログインの設定

1. 左のメニューの **Authentication** → **URL Configuration** を開きます。
2. **Site URL** に、アプリの URL `https://malosoul.github.io/farm-app-/` を入れて保存します。
   （新規登録の確認メールやパスワード再設定のリンクが、この URL に戻ってくるようになります）

## 4. アプリに Supabase をつなぐ

1. Supabase で **Project Settings** → **API**（または「API Keys」）を開き、次の2つを控えます。
   - Project URL（`https://xxxx.supabase.co`）
   - 公開キー（**anon public** または **publishable** と書かれたもの）
   - ※ `service_role` や `secret` と書かれたキーは**絶対に使わないでください**（何でもできてしまう秘密の鍵です）。
2. GitHub のリポジトリで **Settings** → **Secrets and variables** → **Actions** → **Variables** タブ → **New repository variable** を押し、次の2つを登録します。
   - `VITE_SUPABASE_URL` ＝ Project URL
   - `VITE_SUPABASE_ANON_KEY` ＝ 公開キー
   - 公開キーは、ブラウザに見えても問題ない設計の鍵です（データは「農場のメンバー」にしか見えないよう、データベース側で守っています）。

## 5. GitHub Pages の公開方法を切り替える

1. GitHub のリポジトリで **Settings** → **Pages** を開きます。
2. **Source** を「**GitHub Actions**」に変えます。
3. 以後は main ブランチが更新されるたびに、自動でテスト・ビルド・公開されます（**Actions** タブで進み具合を見られます）。

## 6. AI 機能を使えるようにする（任意）

AI の鍵（Gemini API キー）は、Supabase のサーバー側にだけ置きます。アプリのコードには入れません。

1. https://aistudio.google.com/apikey で、**新しい** API キーを作ります。
   - 以前コードに書かれていたキーは公開されてしまっているので、**必ず削除（無効化）してください**。
2. パソコンに Supabase CLI を入れて、次のコマンドを順に実行します（`xxxx` はプロジェクトの ID。Project URL の `https://xxxx.supabase.co` の部分です）。

```bash
npx supabase login
```

```bash
npx supabase link --project-ref xxxx
```

```bash
npx supabase secrets set GEMINI_API_KEY=作った新しいキー
```

```bash
npx supabase functions deploy ai
```

- 使うモデルを変えたいときは `npx supabase secrets set GEMINI_MODEL=モデル名` を実行します（既定は `gemini-flash-latest`）。
- 使いすぎを防ぐため、AI は1人1日50回までにしてあります。
- 使えるのは、ログインしていて、農場のメンバーになっている人だけです。

## 7. 使い始める

1. アプリを開いて、**メニュー → 設定** から新規登録します（確認メールが届いたら、メール内のリンクを開きます）。
2. ログインして「農場を作る」を押します。**この端末に保存されていたデータ（旧アプリのデータを含む）が、農場に自動で入ります。**
3. 設定画面に出る**招待コード**を、家族や従業員に伝えます。
4. 家族や従業員は、自分のスマホで新規登録 → ログイン → 「招待コードで参加」から参加します。

### 旧アプリのデータについて
- 旧アプリを使っていたスマホで新しいアプリを開くと、旧データが自動で取り込まれます（旧データは消さずに残します）。
- 念のため、**メニュー → 設定 → バックアップを保存** で、ファイルとして保存しておくのがおすすめです。

---

## 他のアプリとつなぐ場合

すべてのデータは Supabase の `records` テーブルに入っています（`kind` が種類、`data` が中身の JSON）。
読みやすい形のビュー `v_diary`（作業日誌）、`v_shipment`（出荷）、`v_pesticide`（農薬）も用意してあります。
他のアプリからは、同じ Supabase プロジェクトに、**同じ農場のメンバーとしてログイン**して読み書きすれば、アクセス権の仕組みがそのまま効きます。
くわしくは `docs/INTEGRATION.md` を見てください。

## 開発者向け

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

- テスト：`npm test`（データ層）、`bash supabase/tests/run.sh`（データベースのアクセス権。PostgreSQL 16 が必要）
- AI と人の共通の知識：`AGENTS.md`、決めたこと：`docs/DECISIONS.md`
- 構成：`src/lib/`＝データ層（端末内保存・同期・計算）、`src/pages/`・`src/components/`＝画面、`supabase/`＝データベースと AI サーバー
