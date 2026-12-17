import { useMemo } from "react";
import { addDays, fmtDate, fmtYen, num, parseDate, today } from "../lib/constants";
import { useCloud } from "../lib/cloud";
import { alerts } from "../lib/domain";
import { useItems } from "../lib/store";
import { sortTodos, TodoRow } from "../components/cards";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";
import { Notice } from "../components/ui";
import { SyncLine } from "./SyncLine";

function greeting() {
  const h = new Date().getHours();
  if (h < 10) return "おはようございます";
  if (h < 17) return "こんにちは";
  return "おつかれさまです";
}

export function Home() {
  const { navigate, openDiary, openShipment, openTodo } = useApp();
  const diaries = useItems("diary");
  const shipments = useItems("shipment");
  const todos = useItems("todo");
  const pesticides = useItems("pesticide");
  const cloud = useCloud();
  const t = today();

  const list = useMemo(() => alerts({ diaries, shipments, todos, pesticides }), [diaries, shipments, todos, pesticides]);

  const sum = useMemo(() => {
    const d = parseDate(t);
    const dow = (d.getDay() + 6) % 7; // 月曜はじまり
    const weekStart = addDays(t, -dow);
    const month = t.slice(0, 7);
    const todayD = diaries.filter((x) => x.date === t);
    const weekD = diaries.filter((x) => x.date >= weekStart && x.date <= t);
    const monthS = shipments.filter((x) => x.date.startsWith(month));
    return {
      todayCount: todayD.length,
      todayHours: todayD.reduce((a, x) => a + num(x.hours), 0),
      weekCount: weekD.length,
      weekHours: weekD.reduce((a, x) => a + num(x.hours), 0),
      monthSales: monthS.reduce((a, x) => a + num(x.price), 0),
      monthCount: monthS.length,
    };
  }, [diaries, shipments, t]);

  const openTodos = sortTodos(todos.filter((x) => !x.done));

  return (
    <main className="main" style={{ paddingTop: "calc(var(--safe-t) + var(--sp-5))" }}>
      <div className="hello">
        <div className="row">
          <div className="grow">
            <div className="greet">
              {greeting()}
              {cloud.farm ? `｜${cloud.farm.name}` : ""}
            </div>
            <div className="date">{fmtDate(t)}</div>
          </div>
        </div>
      </div>

      <div className="bigactions">
        <button className="bigaction primary" onClick={() => openDiary()}>
          <span className="ico">
            <Icon name="plus" size={30} stroke={2.6} />
          </span>
          <span>
            作業を記録
            <small>日誌・防除・施肥</small>
          </span>
        </button>
        <button className="bigaction second" onClick={() => openShipment()}>
          <span className="ico">
            <Icon name="ship" size={28} />
          </span>
          <span>
            出荷を記録
            <small>数量・金額・出荷先</small>
          </span>
        </button>
      </div>

      {list.length > 0 && (
        <section aria-label="注意">
          <h2 className="h2">
            <Icon name="alert" /> 注意
          </h2>
          {list.slice(0, 5).map((a, i) => (
            <Notice key={i} level={a.level} title={a.title} detail={a.detail} onClick={a.to ? () => navigate(a.to!) : undefined} />
          ))}
          {list.length > 5 && <div className="small text2" style={{ marginTop: 8 }}>ほか{list.length - 5}件</div>}
        </section>
      )}

      <h2 className="h2">記録のまとめ</h2>
      <div className="stats">
        <button className="stat wide" style={{ textAlign: "left" }} onClick={() => navigate("shipment")}>
          <div className="label" style={{ width: "100%" }}>今月の売上</div>
          <div className="value num">{fmtYen(sum.monthSales)}</div>
          <div className="sub num">出荷{sum.monthCount}件</div>
        </button>
        <button className="stat" style={{ textAlign: "left" }} onClick={() => navigate("diary")}>
          <div className="label">今日の作業</div>
          <div className="value num">
            {sum.todayCount}
            <span className="unit">件</span>
          </div>
          <div className="sub num">{sum.todayHours ? `${round1(sum.todayHours)}時間` : "—"}</div>
        </button>
        <button className="stat" style={{ textAlign: "left" }} onClick={() => navigate("diary")}>
          <div className="label">今週の作業</div>
          <div className="value num">
            {sum.weekCount}
            <span className="unit">件</span>
          </div>
          <div className="sub num">{sum.weekHours ? `${round1(sum.weekHours)}時間` : "—"}</div>
        </button>

      </div>

      <h2 className="h2">
        やること
        <button className="more" onClick={() => navigate("todo")}>
          すべて見る
          <Icon name="next" size={18} />
        </button>
      </h2>
      {openTodos.length === 0 ? (
        <div className="card row">
          <span className="text2 grow">未完了のToDoはありません</span>
          <button className="btn sm" onClick={() => openTodo()}>
            <Icon name="plus" size={20} />
            追加
          </button>
        </div>
      ) : (
        <div className="stack">
          {openTodos.slice(0, 3).map((x) => (
            <TodoRow key={x.id} t={x} onEdit={() => openTodo({ id: x.id })} />
          ))}
        </div>
      )}

      <div style={{ marginTop: "var(--sp-6)" }}>
        <SyncLine />
      </div>
    </main>
  );
}

const round1 = (v: number) => Math.round(v * 10) / 10;
