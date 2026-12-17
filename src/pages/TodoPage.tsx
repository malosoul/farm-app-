import { useState } from "react";
import { useItems } from "../lib/store";
import { sortTodos, TodoRow } from "../components/cards";
import { Icon } from "../components/Icon";
import { useApp } from "../components/nav";
import { Empty, Fab, TopBar } from "../components/ui";

export function TodoPage() {
  const { openTodo } = useApp();
  const todos = useItems("todo");
  const [showDone, setShowDone] = useState(false);
  const open = sortTodos(todos.filter((t) => !t.done));
  const done = todos.filter((t) => t.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || ""));

  return (
    <>
      <TopBar title="ToDo" />
      <main className="main">
        {open.length === 0 ? (
          <Empty
            icon="todo"
            title="未完了のToDoはありません"
            desc="やることを追加しておくと、期限が近づいたらホームでお知らせします"
            action={
              <button className="btn primary" onClick={() => openTodo()}>
                <Icon name="plus" /> ToDoを追加
              </button>
            }
          />
        ) : (
          <div className="stack">
            {open.map((t) => (
              <TodoRow key={t.id} t={t} onEdit={() => openTodo({ id: t.id })} />
            ))}
          </div>
        )}

        {done.length > 0 && (
          <>
            <button className="collapse-btn" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
              <Icon name={showDone ? "up" : "down"} />
              完了したもの（{done.length}件）
            </button>
            {showDone && (
              <div className="stack">
                {done.slice(0, 100).map((t) => (
                  <TodoRow key={t.id} t={t} onEdit={() => openTodo({ id: t.id })} />
                ))}
              </div>
            )}
          </>
        )}
      </main>
      <Fab label="ToDoを追加" onClick={() => openTodo()} />
    </>
  );
}
