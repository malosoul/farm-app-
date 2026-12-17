import { useState } from "react";
import { aiAvailable, askDiaryAdvice, askPlanting, type PlantingAdvice, type Stage } from "../lib/ai";
import { useCloud } from "../lib/cloud";
import { useNames } from "../lib/store";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";
import { Notice, Seg, TopBar } from "../components/ui";

const HIST_KEY = "farm2.ui.aiHistory";
const readHist = (): PlantingAdvice[] => {
  try {
    return JSON.parse(localStorage.getItem(HIST_KEY) || "[]");
  } catch {
    return [];
  }
};

export function AiPage() {
  const cloud = useCloud();
  const { navigate } = useApp();
  const ok = !!cloud.user && aiAvailable();
  const [tab, setTab] = useState<"plant" | "advice">("plant");

  return (
    <>
      <TopBar title="AI相談" back />
      <main className="main">
        {!ok && (
          <div style={{ marginBottom: "var(--sp-4)" }}>
            <Notice
              level="info"
              title="AI相談はクラウドにログインすると使えます"
              detail={
                !cloud.configured
                  ? "このアプリはまだクラウドにつながっていません。管理している人に設定を頼んでください。"
                  : !cloud.user
                    ? "メニュー → 設定 から、メールアドレスでログインしてください。"
                    : "設定で農場を作るか、招待コードで農場に参加してください。"
              }
            >
              {cloud.configured && (
                <button className="btn sm" style={{ marginTop: 8 }} onClick={() => navigate("settings")}>
                  設定を開く
                </button>
              )}
            </Notice>
          </div>
        )}
        <Seg
          options={[
            { value: "plant", label: "作付け相談" },
            { value: "advice", label: "記録からアドバイス" },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === "plant" ? <Planting ok={ok} /> : <Advice ok={ok} />}
      </main>
    </>
  );
}

function Planting({ ok }: { ok: boolean }) {
  const crops = useNames("crop");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<PlantingAdvice | null>(null);
  const [hist, setHist] = useState<PlantingAdvice[]>(readHist);

  const ask = async (name: string) => {
    if (!name.trim() || busy || !ok) return;
    setBusy(true);
    setErr("");
    setRes(null);
    try {
      const r = await askPlanting(name);
      setRes(r);
      const h = [r, ...hist.filter((x) => x.name !== r.name)].slice(0, 10);
      setHist(h);
      localStorage.setItem(HIST_KEY, JSON.stringify(h));
      setQ("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "AIの取得に失敗しました");
    }
    setBusy(false);
  };

  return (
    <>
      <div className="ai-hero">
        <span className="ico">
          <Icon name="sprout" size={28} />
        </span>
        <div className="small">育てたい野菜やハーブの名前を入れると、但馬地域（豊岡）向けにハウスと露地の作付け時期を答えます。</div>
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input className="input grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="例：ズッキーニ、しそ" aria-label="作物名" enterKeyHint="search" />
        <button className="btn primary" type="submit" disabled={!ok || !q.trim() || busy}>
          相談
        </button>
      </form>
      <div className="chips scroll" style={{ marginTop: "var(--sp-3)" }}>
        {crops.filter((c) => c !== "その他").map((c) => (
          <button key={c} className="chip sm" disabled={!ok || busy} onClick={() => void ask(c)}>
            {c}
          </button>
        ))}
      </div>

      {busy && (
        <div className="loading" role="status">
          <span className="spinner" />
          AIが調べています…
        </div>
      )}
      {err && (
        <div style={{ marginTop: "var(--sp-4)" }}>
          <Notice level="warn" title="うまく答えを受け取れませんでした" detail={err} />
        </div>
      )}
      {res && <PlantingCard r={res} />}

      {hist.length > 0 && (
        <>
          <h2 className="h2">最近の相談</h2>
          <div className="list">
            {hist.map((h) => (
              <button key={h.name} className="listitem" onClick={() => { setRes(h); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                <span className="li-body">
                  <span className="li-title" style={{ display: "block" }}>
                    {h.name}
                  </span>
                  <span className="li-sub">ハウスの収穫：{h.house?.harvest || "—"}</span>
                </span>
                <span className="chev">
                  <Icon name="next" />
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function StageBox({ title, icon, s }: { title: string; icon: string; s?: Stage }) {
  return (
    <div className="stage">
      <div className="st">
        <Icon name={icon} size={20} />
        {title}
      </div>
      <div className="grid3">
        <div>
          <small>種まき</small>
          <b>{s?.sowing || "—"}</b>
        </div>
        <div>
          <small>定植</small>
          <b>{s?.transplant || "—"}</b>
        </div>
        <div>
          <small>収穫</small>
          <b>{s?.harvest || "—"}</b>
        </div>
      </div>
      {s?.notes && <div className="small text2" style={{ marginTop: "var(--sp-2)" }}>{s.notes}</div>}
    </div>
  );
}

function PlantingCard({ r }: { r: PlantingAdvice }) {
  const tone = r.difficulty === "初級" ? "green" : r.difficulty === "中級" ? "warn" : "danger";
  return (
    <div className="card" style={{ marginTop: "var(--sp-4)" }}>
      <div className="row">
        <div className="rec-title grow" style={{ fontSize: "var(--fs-xl)" }}>
          {r.name}
        </div>
        {r.difficulty && <span className={`tag ${tone}`}>難しさ：{r.difficulty}</span>}
      </div>
      <StageBox title="ハウス栽培" icon="home" s={r.house} />
      <StageBox title="露地栽培" icon="sun" s={r.field} />
      {r.tip && (
        <div className="tip">
          <div className="small bold" style={{ color: "var(--c-soil)" }}>
            但馬地域でのポイント
          </div>
          <div className="small">{r.tip}</div>
        </div>
      )}
      <div className="xs muted" style={{ marginTop: "var(--sp-3)" }}>AIの答えは目安です。その年の天候や品種に合わせて判断してください。</div>
    </div>
  );
}

function Advice({ ok }: { ok: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [res, setRes] = useState<{ summary: string; advice: string[] } | null>(null);
  const run = async () => {
    setBusy(true);
    setErr("");
    try {
      setRes(await askDiaryAdvice());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "AIの取得に失敗しました");
    }
    setBusy(false);
  };
  return (
    <>
      <div className="ai-hero">
        <span className="ico">
          <Icon name="spark" size={28} />
        </span>
        <div className="small">最近60日の作業日誌と出荷記録をAIが読んで、作業の傾向や気をつけることをまとめます。</div>
      </div>
      <button className="btn primary block lg" disabled={!ok || busy} onClick={() => void run()}>
        <Icon name="spark" />
        アドバイスをもらう
      </button>
      {busy && (
        <div className="loading" role="status">
          <span className="spinner" />
          記録を読んでいます…
        </div>
      )}
      {err && (
        <div style={{ marginTop: "var(--sp-4)" }}>
          <Notice level="warn" title="アドバイスを受け取れませんでした" detail={err} />
        </div>
      )}
      {res && !busy && (
        <div className="card" style={{ marginTop: "var(--sp-4)" }}>
          <div className="bold" style={{ marginBottom: "var(--sp-2)" }}>
            最近の様子
          </div>
          <p className="text2">{res.summary}</p>
          {res.advice?.length > 0 && (
            <>
              <div className="bold" style={{ marginTop: "var(--sp-4)" }}>
                アドバイス
              </div>
              <ul className="advice">
                {res.advice.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </>
  );
}
