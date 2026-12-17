# AGENTS.md — AI 共通の申し送り書

このファイルは、このリポジトリで作業するすべての AI（Claude、ChatGPT／Codex など）と人が最初に読む「共通の知識」です。
Claude は `CLAUDE.md` 経由で、Codex はこのファイルを直接読みます。**知識はここ（と docs/）にだけ書き、AI ごとに別の場所へ書かないこと。**

## プロジェクトの全体像
- 事業：兵庫県豊岡市（但馬地域）の農業と飲食。
- アプリは2つあり、**同じ Supabase（クラウド）を共有して連動する**。
  - **農業アプリ**（このリポジトリ）：作業日誌、防除・施肥、出荷、資材、ToDo、分析、AI 相談。**開発担当：Claude**
  - **飲食アプリ**（別リポジトリ予定）。**開発担当：ChatGPT／Codex**
- **担当の境界**：それぞれ自分のアプリだけを変更する。2つのアプリをつなぐ部分（共有するテーブル・データの形・連動のルール）は `docs/INTEGRATION.md` を正とし、変えるときは両方の担当が合意してから、両方のリポジトリの同じ文書を更新する。
- 連動の方針（たたき台）：農業の収穫・出荷 → 飲食の仕入れ・在庫。飲食の発注 → 農業の ToDo・出荷予定。栽培履歴を料理の産地情報として使う。
- 将来は GitHub と Supabase の Organization（仕事用の組織）に移し、両アプリを同じ組織で管理する。

## このリポジトリ（農業アプリ）
- 構成：Vite + React 18 + TypeScript。PWA。GitHub Pages に GitHub Actions で公開（`.github/workflows/deploy.yml`）。
- `src/lib/`：データ層（端末内保存・同期・農業の計算）。画面との取り決めは `docs/CONTRACT.md`。
- `src/pages/`、`src/components/`：画面。
- `supabase/migrations/`：DB スキーマと RLS（アクセス権）。`supabase/functions/ai/`：AI（Gemini）のサーバー側処理。
- 他アプリとのデータのやりとりは `docs/INTEGRATION.md` が正。**DB の形を変えるときは、必ずこのファイルも更新する。**

## 作業のルール
- 画面の文言・ドキュメント・コミットメッセージは日本語。利用者は年配の家族や従業員もいるので、専門用語や英語を避ける。
- **秘密の鍵（API キー、service_role キー、パスワード）をコードや文書に書かない。** Gemini のキーは Supabase の Secrets にだけ置く（過去に公開リポジトリへキーを書いてしまった事故あり）。
- 変更したらテストを通す：`npm test`（データ層）、`npm run build`（型チェック込み）、DB を変えたら `bash supabase/tests/run.sh`。
- 農薬まわり（使用回数・収穫前日数・適用作物）は法令に関わる。判定はゆるくせず、安全側に倒す。
- main へは直接 push せず、ブランチで作業して確認してから反映する。

## 決めたこと・経緯
`docs/DECISIONS.md` に、日付つきで追記していく（新しいものを上に）。
