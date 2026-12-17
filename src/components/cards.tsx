// 記録の1件表示（日誌・出荷・ToDo）。一覧・カレンダー・ホームで共通。
import { fmtDate, fmtYen, num, today } from "../lib/constants";
import { store } from "../lib/store";
import type { Item } from "../lib/types";
import { Icon, weatherIcon } from "./Icon";

export function DiaryCard({ d, pesticideName, onClick, showDate }: { d: Item<"diary">; pesticideName?: string; onClick: () => void; showDate?: boolean }) {
  const fert = (d.fertilizers ?? []).filter((f) => f.fertilizerId).length;
  return (
    <button className="card rec" onClick={onClick}>
      <span className={`rec-bar${d.workType === "防除" ? " soil" : ""}`} />
      <div className="rec-body">
        <div className="rec-title">
          {d.workType || "作業"}
          <span className="text2" style={{ fontWeight: 600 }}>
            {"　"}
            {d.crop}
          </span>
        </div>
        <div className="rec-meta">
          {showDate && <span className="tag">{fmtDate(d.date)}</span>}
          {d.location && (
            <span className="tag">
              <Icon name="pin" size={14} />
              {d.location}
            </span>
          )}
          {d.hours && (
            <span className="tag">
              <Icon name="clock" size={14} />
              {d.hours}時間
            </span>
          )}
          {d.weather && (
            <span className="tag">
              <Icon name={weatherIcon(d.weather)} size={14} />
              {d.weather}
            </span>
          )}
          {pesticideName && (
            <span className="tag soil">
              <Icon name="flask" size={14} />
              {pesticideName}
              {d.pest ? `（${d.pest}）` : ""}
            </span>
          )}
          {fert > 0 && (
            <span className="tag green">
              <Icon name="sprout" size={14} />
              肥料{fert}種
            </span>
          )}
        </div>
        {d.memo && <div className="rec-memo">{d.memo}</div>}
      </div>
      <span className="rec-chevron">
        <Icon name="next" />
      </span>
    </button>
  );
}

export function ShipmentCard({ s, onClick, showDate }: { s: Item<"shipment">; onClick: () => void; showDate?: boolean }) {
  return (
    <button className="card rec" onClick={onClick}>
      <span className="rec-bar soil" />
      <div className="rec-body">
        <div className="rec-title">{s.crop}</div>
        <div className="rec-sub">
          {s.channel}・
          <span className="num">
            {s.amount}
            {s.unit}
          </span>
        </div>
        {(showDate || s.location) && (
          <div className="rec-meta">
            {showDate && <span className="tag">{fmtDate(s.date)}</span>}
            {s.location && (
              <span className="tag">
                <Icon name="pin" size={14} />
                {s.location}
              </span>
            )}
          </div>
        )}
        {s.memo && <div className="rec-memo">{s.memo}</div>}
      </div>
      <div className="rec-side">
        <div className="bold num" style={{ fontSize: "var(--fs-lg)" }}>
          {s.price ? fmtYen(num(s.price)) : "—"}
        </div>
      </div>
    </button>
  );
}

export function TodoRow({ t, onEdit }: { t: Item<"todo">; onEdit: () => void }) {
  const overdue = !t.done && !!t.dueDate && t.dueDate < today();
  const isToday = !t.done && t.dueDate === today();
  const toggle = () => {
    const { id, ...data } = t;
    store.put("todo", { ...data, done: !t.done, doneAt: t.done ? "" : today() }, id);
  };
  return (
    <div className={`card todo${t.done ? " done" : ""}${overdue ? " overdue" : ""}`}>
      <button className="check" onClick={toggle} aria-label={t.done ? `${t.title}を未完了に戻す` : `${t.title}を完了にする`} aria-pressed={t.done}>
        <span className="box">{t.done && <Icon name="check" size={20} stroke={3} />}</span>
      </button>
      <button className="tbody" onClick={onEdit}>
        <div className="ttitle">{t.title}</div>
        <div className="rec-meta" style={{ marginTop: 4 }}>
          {t.priority === "高" && !t.done && <span className="tag danger">優先度 高</span>}
          {t.priority === "低" && !t.done && <span className="tag">優先度 低</span>}
          {t.dueDate && (
            <span className={`tag${overdue ? " danger" : isToday ? " warn" : ""}`}>
              <Icon name="calendar" size={14} />
              {overdue ? `期限切れ ${fmtDate(t.dueDate)}` : isToday ? "今日まで" : `${fmtDate(t.dueDate)}まで`}
            </span>
          )}
          {t.crop && <span className="tag green">{t.crop}</span>}
          {t.done && t.doneAt && <span className="tag">{fmtDate(t.doneAt)} 完了</span>}
        </div>
      </button>
    </div>
  );
}

const PR = { 高: 0, 中: 1, 低: 2 } as const;
/** 未完了 ToDo の並び：期限切れ → 期限が近い順 → 期限なし、同じなら優先度 */
export function sortTodos(list: Item<"todo">[]) {
  return [...list].sort((a, b) => {
    const da = a.dueDate || "9999";
    const db = b.dueDate || "9999";
    if (da !== db) return da < db ? -1 : 1;
    return (PR[a.priority] ?? 1) - (PR[b.priority] ?? 1);
  });
}
