import type { CloudState } from "../lib/cloud";

/** AI が使えない理由（AI 画面と資材画面で同じ文を使う） */
export function aiReason(c: CloudState): string {
  if (!c.configured) return "このアプリはまだクラウドにつながっていません。管理している人に設定を頼んでください。";
  if (!c.user) return "メニュー → 設定 から、メールアドレスでログインしてください。";
  return "設定で農場を作るか、招待コードで農場に参加してください。";
}
