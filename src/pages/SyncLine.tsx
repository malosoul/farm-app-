import { syncNow, useCloud } from "../lib/cloud";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";

const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 同期の状態を1行で表示（ホーム・設定） */
export function SyncLine() {
  const c = useCloud();
  const { navigate } = useApp();
  let text: string;
  let icon = "cloud";
  switch (c.status) {
    case "local":
      text = c.configured ? "この端末だけに保存中（ログインすると家族と共有できます）" : "この端末だけに保存中";
      icon = "phone";
      break;
    case "offline":
      text = `電波がないため端末に保存中${c.pending ? `（未送信 ${c.pending}件）` : ""}`;
      icon = "cloudOff";
      break;
    case "syncing":
      text = "同期しています…";
      break;
    case "synced":
      text = `同期済み${c.lastSyncedAt ? `（${fmtTime(c.lastSyncedAt)}）` : ""}${c.pending ? `・未送信 ${c.pending}件` : ""}`;
      break;
    default:
      text = `同期できませんでした${c.pending ? `（未送信 ${c.pending}件）` : ""}`;
      icon = "alert";
  }
  return (
    <div className="sync" role="status">
      <span className={`dot ${c.status}`} />
      <Icon name={icon} size={20} />
      <span className="grow" style={{ flex: 1 }}>
        {text}
        {c.status === "error" && c.error && <span className="xs" style={{ display: "block" }}>{c.error}</span>}
      </span>
      {c.status === "error" || (c.status === "synced" && c.pending > 0) ? (
        <button className="btn sm" onClick={() => void syncNow().catch(() => {})}>
          <Icon name="refresh" size={18} />
          再送信
        </button>
      ) : c.status === "local" && c.configured ? (
        <button className="btn sm" onClick={() => navigate("settings")}>
          設定
        </button>
      ) : null}
    </div>
  );
}
