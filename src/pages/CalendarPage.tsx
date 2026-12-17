import { useMemo, useState } from "react";
import { fmtDate, fmtYen, num, today } from "../lib/constants";
import { useItems } from "../lib/store";
import { DiaryCard, ShipmentCard } from "../components/cards";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";
import { TopBar } from "../components/ui";

const pad = (n: number) => String(n).padStart(2, "0");
const WD = ["日", "月", "火", "水", "木", "金", "土"];

export function CalendarPage() {
  const { openDiary, openShipment } = useApp();
  const diaries = useItems("diary");
  const shipments = useItems("shipment");
  const pesticides = useItems("pesticide");
  const t = today();
  const [ym, setYm] = useState(() => ({ y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) }));
  const [sel, setSel] = useState(t);

  const prefix = `${ym.y}-${pad(ym.m)}`;
  const marks = useMemo(() => {
    const m = new Map<string, { d: number; s: number }>();
    for (const x of diaries) if (x.date.startsWith(prefix)) m.set(x.date, { d: (m.get(x.date)?.d ?? 0) + 1, s: m.get(x.date)?.s ?? 0 });
    for (const x of shipments) if (x.date.startsWith(prefix)) m.set(x.date, { d: m.get(x.date)?.d ?? 0, s: (m.get(x.date)?.s ?? 0) + 1 });
    return m;
  }, [diaries, shipments, prefix]);

  const first = new Date(ym.y, ym.m - 1, 1).getDay();
  const days = new Date(ym.y, ym.m, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const move = (k: number) => setYm(({ y, m }) => {
    const d = new Date(y, m - 1 + k, 1);
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  });

  const pName = new Map(pesticides.map((p) => [p.id, p.name]));
  const dayD = diaries.filter((d) => d.date === sel);
  const dayS = shipments.filter((s) => s.date === sel);
  const monthSales = shipments.filter((s) => s.date.startsWith(prefix)).reduce((a, s) => a + num(s.price), 0);
  const monthWork = diaries.filter((d) => d.date.startsWith(prefix)).length;

  return (
    <>
      <TopBar title="カレンダー" back />
      <main className="main">
        <div className="cal-head">
          <button className="iconbtn" onClick={() => move(-1)} aria-label="前の月">
            <Icon name="back" size={28} />
          </button>
          <div style={{ textAlign: "center" }}>
            <div className="title num">
              {ym.y}年{ym.m}月
            </div>
            <div className="xs text2 num">
              作業{monthWork}件・売上{fmtYen(monthSales)}
            </div>
          </div>
          <button className="iconbtn" onClick={() => move(1)} aria-label="次の月">
            <Icon name="next" size={28} />
          </button>
        </div>

        <div className="cal" role="grid">
          {WD.map((w, i) => (
            <div key={w} className={`wd${i === 0 ? " sun" : i === 6 ? " sat" : ""}`}>
              {w}
            </div>
          ))}
          {cells.map((d, i) => {
            if (d === null) return <div key={`b${i}`} className="day blank" />;
            const ds = `${prefix}-${pad(d)}`;
            const mk = marks.get(ds);
            const wd = (first + d - 1) % 7;
            return (
              <button
                key={ds}
                className={`day${ds === t ? " today" : ""}${wd === 0 ? " sun" : wd === 6 ? " sat" : ""}`}
                aria-pressed={sel === ds}
                aria-label={`${ym.m}月${d}日${mk?.d ? ` 作業${mk.d}件` : ""}${mk?.s ? ` 出荷${mk.s}件` : ""}`}
                onClick={() => setSel(ds)}
              >
                <span className="d num">{d}</span>
                <span className="dots">
                  {mk?.d ? <i className="dot-diary" /> : null}
                  {mk?.s ? <i className="dot-ship" /> : null}
                </span>
              </button>
            );
          })}
        </div>
        <div className="legend">
          <span>
            <i className="dot-diary" />
            作業
          </span>
          <span>
            <i className="dot-ship" />
            出荷
          </span>
          <button className="linkbtn" style={{ marginLeft: "auto" }} onClick={() => { setYm({ y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) }); setSel(t); }}>
            今日へ
          </button>
        </div>

        <h2 className="h2">{fmtDate(sel)}</h2>
        <div className="grid2" style={{ marginBottom: "var(--sp-4)" }}>
          <button className="btn primary" onClick={() => openDiary({ date: sel })}>
            <Icon name="plus" /> 作業
          </button>
          <button className="btn soil" onClick={() => openShipment({ date: sel })}>
            <Icon name="plus" /> 出荷
          </button>
        </div>
        {dayD.length === 0 && dayS.length === 0 && <div className="card text2">この日の記録はありません</div>}
        <div className="stack">
          {dayD.map((d) => (
            <DiaryCard key={d.id} d={d} pesticideName={d.pesticideId ? pName.get(d.pesticideId) : undefined} onClick={() => openDiary({ id: d.id })} />
          ))}
          {dayS.map((s) => (
            <ShipmentCard key={s.id} s={s} onClick={() => openShipment({ id: s.id })} />
          ))}
        </div>
      </main>
    </>
  );
}
