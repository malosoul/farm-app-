// ToDo の入力・編集シート
import { useState } from "react";
import { addDays, emptyTodo, PRIORITIES, today } from "../lib/constants";
import { store, useNames } from "../lib/store";
import type { Todo } from "../lib/types";
import { useFeedback, useRemoveWithUndo } from "./feedback";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Chips, Field, TextInput } from "./ui";

export function TodoForm({ id, date, onClose }: { id?: string; date?: string; onClose: () => void }) {
  const crops = useNames("crop");
  const { toast } = useFeedback();
  const removeUndo = useRemoveWithUndo();
  const [form, setForm] = useState<Todo>(() => {
    const base = emptyTodo();
    if (id) {
      const it = store.get("todo", id);
      if (it) {
        const { id: _omit, ...rest } = it;
        void _omit;
        return { ...base, ...rest };
      }
    }
    return date ? { ...base, dueDate: date } : base;
  });
  const [tried, setTried] = useState(false);
  const set = <K extends keyof Todo>(k: K, v: Todo[K]) => setForm((f) => ({ ...f, [k]: v }));
  const t = today();
  const quick: [string, string][] = [
    ["今日", t],
    ["明日", addDays(t, 1)],
    ["1週間後", addDays(t, 7)],
  ];

  const save = () => {
    setTried(true);
    if (!form.title.trim()) return;
    store.put("todo", { ...form, title: form.title.trim() }, id);
    toast(id ? "ToDoを更新しました" : "ToDoを追加しました");
    onClose();
  };

  return (
    <Sheet
      title={id ? "ToDoを編集" : "ToDoを追加"}
      onClose={onClose}
      footer={
        <>
          {id && (
            <button
              className="btn danger"
              aria-label="このToDoを削除"
              onClick={() => {
                removeUndo(id, "ToDo");
                onClose();
              }}
            >
              <Icon name="trash" />
            </button>
          )}
          <button className="btn primary lg" onClick={save}>
            <Icon name="check" stroke={2.6} />
            {id ? "更新する" : "追加する"}
          </button>
        </>
      }
    >
      <Field label="やること" required htmlFor="t-title" error={tried && !form.title.trim() ? "やることを入れてください" : undefined}>
        <TextInput id="t-title" value={form.title} onChange={(v) => set("title", v)} placeholder="例：ハウス1の換気扇を点検" />
      </Field>
      <Field label="期限" htmlFor="t-due">
        <input id="t-due" type="date" className="input" value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
        <div className="chips" style={{ marginTop: "var(--sp-2)" }}>
          {quick.map(([l, d]) => (
            <button key={l} type="button" className="chip sm" aria-pressed={form.dueDate === d} onClick={() => set("dueDate", form.dueDate === d ? "" : d)}>
              {l}
            </button>
          ))}
          {form.dueDate && (
            <button type="button" className="chip sm" onClick={() => set("dueDate", "")}>
              期限なし
            </button>
          )}
        </div>
      </Field>
      <Field label="優先度">
        <Chips options={PRIORITIES} value={form.priority} onChange={(v) => v && set("priority", v)} allowEmpty={false} />
      </Field>
      <Field label="作物" hint="任意">
        <Chips options={crops} value={form.crop} onChange={(v) => set("crop", v)} small />
      </Field>
      <Field label="メモ" htmlFor="t-memo">
        <textarea id="t-memo" className="textarea" value={form.memo} onChange={(e) => set("memo", e.target.value)} />
      </Field>
      {id && (
        <label className="row" style={{ minHeight: 48, gap: 12, fontWeight: 700 }}>
          <input type="checkbox" checked={form.done} onChange={(e) => setForm((f) => ({ ...f, done: e.target.checked, doneAt: e.target.checked ? today() : "" }))} style={{ width: 26, height: 26, accentColor: "var(--c-primary)" }} />
          完了した
        </label>
      )}
    </Sheet>
  );
}
