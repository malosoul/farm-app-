import { createRoot } from "react-dom/client";
import { App } from "./App";
import { startCloud } from "./lib/cloud";
import { migrateLegacy } from "./lib/migrate";
import "./styles.css";

// 旧アプリのデータを一度だけ取り込み、そのあとクラウド同期を始める
try {
  migrateLegacy();
} catch (e) {
  console.error("旧データの取り込みに失敗しました", e);
}
startCloud();

// StrictMode は使わない（開発時に effect が2回走り、戻るボタン用の履歴が二重に積まれるため）
createRoot(document.getElementById("root")!).render(<App />);
