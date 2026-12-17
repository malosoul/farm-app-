import { useMemo, useState } from "react";
import { fmtDate, num } from "../lib/constants";
import { useItems, useNames } from "../lib/store";
import { DiaryCard } from "../components/cards";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";
import { Chips, Empty, Fab, groupByDate, TopBar } from "../components/ui";

const PAGE = 60;

export function DiaryPage() {
  const { openDiary } = useApp();
  const diaries = useItems("diary");
  const pesticides = useItems("pesticide");
  const crops = useNames("crop");
  const [crop, setCrop] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const pName = useMemo(() => new Map(pesticides.map((p) => [p.id, p.name])), [pesticides]);
  const used = useMemo(() => {
    const s = new Set(diaries.map((d) => d.crop));
    return [...crops.filter((c) => s.has(c)), ...[...s].filter((c) => c && !crops.includes(c))];
  }, [diaries, crops]);
  const filtered = crop ? diaries.filter((d) => d.crop === crop) : diaries;
  const sorted = useMemo(() => [...filtered].sort((a, b) => b.date.localeCompare(a.date)), [filtered]);
  const groups = groupByDate(sorted.slice(0, limit));

  return (
    <>
      <TopBar title="作業日誌" />
      <main className="main">
        {used.length > 1 && (
          <div style={{ marginBottom: "var(--sp-4)" }}>
            <Chips options={["すべて", ...used]} value={crop || "すべて"} onChange={(v) => setCrop(v === "すべて" || !v ? "" : v)} small scroll allowEmpty={false} />
          </div>
        )}
        {sorted.length === 0 ? (
          <Empty
            icon="diary"
            title={crop ? `${crop}の記録はありません` : "まだ作業の記録がありません"}
            desc="今日やった作業を記録しましょう"
            action={
              <button className="btn primary" onClick={() => openDiary()}>
                <Icon name="plus" /> 作業を記録
              </button>
            }
          />
        ) : (
          <>
            {groups.map(([date, items]) => (
              <section key={date}>
                <h2 className="datehead">
                  {fmtDate(date)}
                  <small className="num">
                    {items.length}件{items.some((i) => num(i.hours)) ? `・${Math.round(items.reduce((a, i) => a + num(i.hours), 0) * 10) / 10}時間` : ""}
                  </small>
                </h2>
                <div className="stack">
                  {items.map((d) => (
                    <DiaryCard key={d.id} d={d} pesticideName={d.pesticideId ? pName.get(d.pesticideId) : undefined} onClick={() => openDiary({ id: d.id })} />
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
      <Fab label="作業を記録" onClick={() => openDiary()} />
    </>
  );
}
