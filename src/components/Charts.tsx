// 外部ライブラリを使わない SVG / HTML のグラフ。
// 方針：1系列＝1色（主色の緑）、細い棒（最大 24px）、先端だけ角丸、薄い罫線、
// 数値は最大値だけ直接表示し、ほかはタップで表示。どのグラフも「表で見る」で数値を確認できる。
import { useState, type ReactNode } from "react";

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
};

/** 軸用の短い表記（1万、2.5万、3,000） */
export const compact = (v: number) => {
  if (v >= 10000) {
    const m = v / 10000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}万`;
  }
  return Math.round(v).toLocaleString("ja-JP");
};

/** 上端だけ角丸の棒（下端＝基準線は四角） */
function barPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

export function ColumnChart({
  data,
  format,
  unitLabel,
  tone = "green",
}: {
  data: { label: string; value: number }[];
  format: (v: number) => string;
  unitLabel: string;
  tone?: "green" | "soil";
}) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 340, H = 190, L = 40, R = 6, T = 22, B = 26;
  const pw = W - L - R, ph = H - T - B;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const band = pw / data.length;
  const bw = Math.min(18, band - 6);
  const ticks = [0, max / 2, max];
  const peak = data.reduce((bi, d, i) => (d.value > data[bi].value ? i : bi), 0);
  const total = data.reduce((a, d) => a + d.value, 0);

  return (
    <div>
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${unitLabel}のグラフ`}>
        {ticks.map((t) => {
          const y = T + ph - (t / max) * ph;
          return (
            <g key={t}>
              <line className={t === 0 ? "axis" : "grid"} x1={L} x2={W - R} y1={y} y2={y} />
              <text x={L - 6} y={y + 4} textAnchor="end" fontSize="11" className="num">
                {compact(t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * ph;
          const x = L + band * i + (band - bw) / 2;
          const y = T + ph - h;
          const dim = sel !== null && sel !== i;
          return (
            <g key={d.label}>
              <path className={`bar${tone === "soil" ? " soil" : ""}${dim ? " dim" : ""}`} d={barPath(x, y, bw, h)} />
              <text x={L + band * i + band / 2} y={H - 8} textAnchor="middle" fontSize="11" fontWeight={sel === i ? 700 : 400}>
                {d.label}
              </text>
              {i === peak && d.value > 0 && sel === null && (
                <text x={x + bw / 2} y={y - 6} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: "var(--c-text)" }}>
                  {compact(d.value)}
                </text>
              )}
              <rect className="hit" x={L + band * i} y={T - 10} width={band} height={ph + B + 10} onClick={() => setSel(sel === i ? null : i)}>
                <title>{`${d.label}：${format(d.value)}`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <div className="chart-tip" aria-live="polite">
        {sel !== null ? (
          <>
            {data[sel].label}：<span className="num">{format(data[sel].value)}</span>
          </>
        ) : total > 0 ? (
          <span className="text2" style={{ fontWeight: 500 }}>
            棒をタップすると金額・時間が出ます
          </span>
        ) : (
          <span className="text2" style={{ fontWeight: 500 }}>
            この年の記録はまだありません
          </span>
        )}
      </div>
    </div>
  );
}

export function HBarChart({
  data,
  format,
  tone = "green",
  limit = 8,
}: {
  data: { label: string; value: number }[];
  format: (v: number) => string;
  tone?: "green" | "soil";
  limit?: number;
}) {
  // 多すぎるときは上位だけ出して残りを「その他」にまとめる
  let rows = data.filter((d) => d.value > 0);
  if (rows.length > limit) {
    const rest = rows.slice(limit - 1).reduce((a, d) => a + d.value, 0);
    rows = [...rows.slice(0, limit - 1), { label: "その他（まとめ）", value: rest }];
  }
  const max = Math.max(...rows.map((d) => d.value), 1);
  if (rows.length === 0) return <div className="text2 small">この年の記録はまだありません</div>;
  return (
    <div className="hbar">
      {rows.map((d) => (
        <HBarRow key={d.label} name={d.label}>
          <div className={`fill${tone === "soil" ? " soil" : ""}`} style={{ width: `${Math.max(1, (d.value / max) * 72)}%` }} />
          <span className="val">{format(d.value)}</span>
        </HBarRow>
      ))}
    </div>
  );
}

function HBarRow({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <div className="name" title={name}>
        {name}
      </div>
      <div className="track">{children}</div>
    </>
  );
}

/** 表で見る（グラフの数値を確認するため） */
export function DataTable({ head, rows }: { head: [string, string]; rows: [string, string][] }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button className="linkbtn" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "表を閉じる" : "表で見る"}
      </button>
      {open && (
        <table className="table">
          <thead>
            <tr>
              <th>{head[0]}</th>
              <th className="r">{head[1]}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([a, b]) => (
              <tr key={a}>
                <td>{a}</td>
                <td className="r">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
