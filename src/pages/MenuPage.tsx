import type { Route } from "../lib/domain";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";
import { TopBar } from "../components/ui";
import { SyncLine } from "./SyncLine";

const ITEMS: { to: Route; icon: string; title: string; sub: string; soil?: boolean }[] = [
  { to: "calendar", icon: "calendar", title: "カレンダー", sub: "月ごとの作業と出荷" },
  { to: "materials", icon: "flask", title: "資材", sub: "農薬・肥料・その他の資材", soil: true },
  { to: "analytics", icon: "chart", title: "分析", sub: "売上・作業時間の集計、CSV出力" },
  { to: "ai", icon: "spark", title: "AI相談", sub: "作付けの時期、最近の記録からアドバイス" },
  { to: "settings", icon: "gear", title: "設定", sub: "クラウド共有、作物・場所、バックアップ", soil: true },
];

export function MenuPage() {
  const { navigate } = useApp();
  return (
    <>
      <TopBar title="メニュー" />
      <main className="main">
        <nav className="list" aria-label="メニュー">
          {ITEMS.map((it) => (
            <button key={it.to} className="listitem" onClick={() => navigate(it.to)}>
              <span className={`li-ico${it.soil ? " soil" : ""}`}>
                <Icon name={it.icon} />
              </span>
              <span className="li-body">
                <span className="li-title" style={{ display: "block" }}>
                  {it.title}
                </span>
                <span className="li-sub">{it.sub}</span>
              </span>
              <span className="chev">
                <Icon name="next" />
              </span>
            </button>
          ))}
        </nav>
        <div style={{ marginTop: "var(--sp-5)" }}>
          <SyncLine />
        </div>
        <p className="xs muted" style={{ textAlign: "center", marginTop: "var(--sp-6)" }}>
          農場管理 v2
        </p>
      </main>
    </>
  );
}
