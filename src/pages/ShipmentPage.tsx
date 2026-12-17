import { useMemo, useState } from "react";
import { fmtDate, fmtYen, num, today } from "../lib/constants";
import { useItems } from "../lib/store";
import { ShipmentCard } from "../components/cards";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";
import { Empty, Fab, groupByDate, TopBar } from "../components/ui";

const PAGE = 60;

export function ShipmentPage() {
  const { openShipment, navigate } = useApp();
  const shipments = useItems("shipment");
  const [limit, setLimit] = useState(PAGE);
  const t = today();

  const totals = useMemo(() => {
    const m = t.slice(0, 7);
    const y = t.slice(0, 4);
    let month = 0, year = 0;
    for (const s of shipments) {
      if (s.date.startsWith(y)) year += num(s.price);
      if (s.date.startsWith(m)) month += num(s.price);
    }
    return { month, year };
  }, [shipments, t]);

  const sorted = useMemo(() => [...shipments].sort((a, b) => b.date.localeCompare(a.date)), [shipments]);
  const groups = groupByDate(sorted.slice(0, limit));

  return (
    <>
      <TopBar title="出荷記録" />
      <main className="main">
        <div className="hero" style={{ marginBottom: "var(--sp-5)" }}>
          <div className="label">今月の売上（{Number(t.slice(5, 7))}月）</div>
          <div className="value num">{fmtYen(totals.month)}</div>
          <div className="split">
            <div>
              今年の合計
              <b className="num">{fmtYen(totals.year)}</b>
            </div>
            <button style={{ color: "#fff", marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, minHeight: 48 }} onClick={() => navigate("analytics")}>
              分析を見る
              <Icon name="next" size={18} />
            </button>
          </div>
        </div>

        {sorted.length === 0 ? (
          <Empty
            icon="ship"
            title="まだ出荷の記録がありません"
            desc="出荷したら金額と出荷先を記録しましょう"
            action={
              <button className="btn primary" onClick={() => openShipment()}>
                <Icon name="plus" /> 出荷を記録
              </button>
            }
          />
        ) : (
          <>
            {groups.map(([date, items]) => (
              <section key={date}>
                <h2 className="datehead">
                  {fmtDate(date)}
                  <small className="num">{fmtYen(items.reduce((a, s) => a + num(s.price), 0))}</small>
                </h2>
                <div className="stack">
                  {items.map((s) => (
                    <ShipmentCard key={s.id} s={s} onClick={() => openShipment({ id: s.id })} />
                  ))}
                </div>
              </section>
            ))}
            {sorted.length > limit && (
              <button className="btn block" style={{ marginTop: "var(--sp-5)" }} onClick={() => setLimit(limit + PAGE)}>
                もっと見る（残り{sorted.length - limit}件）
              </button>
            )}
          </>
        )}
      </main>
      <Fab label="出荷を記録" onClick={() => openShipment()} />
    </>
  );
}
