import { useMemo, useState } from "react";
import { fmtYen } from "../lib/constants";
import { exportCSV } from "../lib/backup";
import { hoursByMonth, hoursByWorkType, salesByChannel, salesByCrop, salesByMonth, years } from "../lib/domain";
import { useItems } from "../lib/store";
import { ColumnChart, DataTable, HBarChart } from "../components/Charts";
import { useFeedback } from "../components/feedback";
import { Icon } from "../components/Icon";
import { Chips, TopBar } from "../components/ui";

const hrs = (v: number) => `${Math.round(v * 10) / 10}時間`;

export function AnalyticsPage() {
  const diaries = useItems("diary");
  const shipments = useItems("shipment");
  const { toast } = useFeedback();
  const ys = useMemo(() => years(diaries, shipments), [diaries, shipments]);
  const [year, setYear] = useState(ys[0]);

  const d = useMemo(() => {
    const sm = salesByMonth(shipments, year);
    const hm = hoursByMonth(diaries, year);
    return {
      sm,
      hm,
      crop: salesByCrop(shipments, year),
      ch: salesByChannel(shipments, year),
      wt: hoursByWorkType(diaries, year),
      sales: sm.reduce((a, x) => a + x.total, 0),
      hours: hm.reduce((a, x) => a + x.hours, 0),
      shipCount: shipments.filter((s) => s.date.startsWith(String(year))).length,
      workCount: diaries.filter((x) => x.date.startsWith(String(year))).length,
    };
  }, [diaries, shipments, year]);

  const csv = (k: "diary" | "shipment") => {
    try {
      exportCSV(k);
      toast("CSVファイルを保存しました");
    } catch (e) {
      toast(e instanceof Error ? e.message : "CSVを作れませんでした");
    }
  };

  return (
    <>
      <TopBar title="分析" back />
      <main className="main">
        <div style={{ marginBottom: "var(--sp-4)" }}>
          <Chips options={ys.map(String)} value={String(year)} onChange={(v) => v && setYear(Number(v))} allowEmpty={false} scroll render={(y) => `${y}年`} />
        </div>

        <div className="hero">
          <div className="label">{year}年の売上</div>
          <div className="value num">{fmtYen(d.sales)}</div>
          <div className="split num">
            <div>
              出荷
              <b>{d.shipCount}件</b>
            </div>
            <div>
              作業時間
              <b>{hrs(d.hours)}</b>
            </div>
            <div>
              作業記録
              <b>{d.workCount}件</b>
            </div>
          </div>
        </div>

        <h2 className="h2">売上</h2>
        <div className="card chart-card">
          <h3>月別の売上</h3>
          <div className="sub">金額（円）</div>
          <ColumnChart data={d.sm.map((x) => ({ label: `${x.month}`, value: x.total }))} format={fmtYen} unitLabel="月別の売上" />
          <DataTable head={["月", "売上"]} rows={d.sm.map((x) => [`${x.month}月`, fmtYen(x.total)])} />
        </div>
        <div className="card chart-card">
          <h3>作物別の売上</h3>
          <div className="sub">多い順</div>
          <HBarChart data={d.crop.map((x) => ({ label: x.crop, value: x.total }))} format={fmtYen} />
          {d.crop.length > 0 && <DataTable head={["作物", "売上"]} rows={d.crop.map((x) => [x.crop, fmtYen(x.total)])} />}
        </div>
        <div className="card chart-card">
          <h3>出荷先別の売上</h3>
          <div className="sub">多い順</div>
          <HBarChart data={d.ch.map((x) => ({ label: x.channel, value: x.total }))} format={fmtYen} tone="soil" />
          {d.ch.length > 0 && <DataTable head={["出荷先", "売上"]} rows={d.ch.map((x) => [x.channel, fmtYen(x.total)])} />}
        </div>

        <h2 className="h2">作業時間</h2>
        <div className="card chart-card">
          <h3>作業別の時間</h3>
          <div className="sub">多い順</div>
          <HBarChart data={d.wt.map((x) => ({ label: x.workType, value: x.hours }))} format={hrs} />
          {d.wt.length > 0 && <DataTable head={["作業", "時間"]} rows={d.wt.map((x) => [x.workType, hrs(x.hours)])} />}
        </div>
        <div className="card chart-card">
          <h3>月別の作業時間</h3>
          <div className="sub">時間</div>
          <ColumnChart data={d.hm.map((x) => ({ label: `${x.month}`, value: x.hours }))} format={hrs} unitLabel="月別の作業時間" />
          <DataTable head={["月", "時間"]} rows={d.hm.map((x) => [`${x.month}月`, hrs(x.hours)])} />
        </div>

        <h2 className="h2">データの書き出し</h2>
        <p className="small text2" style={{ marginBottom: "var(--sp-3)" }}>
          Excel で開けるCSVファイルを保存します。日誌のCSVは農薬の使用記録（防除日誌）としても使えます。
        </p>
        <div className="grid2">
          <button className="btn" onClick={() => csv("diary")}>
            <Icon name="download" /> 日誌CSV
          </button>
          <button className="btn" onClick={() => csv("shipment")}>
            <Icon name="download" /> 出荷CSV
          </button>
        </div>
      </main>
    </>
  );
}
