import { useEffect, useMemo, useState } from "react";
import type { Route } from "./lib/domain";
import { useItems } from "./lib/store";
import { DiaryForm } from "./components/DiaryForm";
import { FeedbackProvider } from "./components/feedback";
import { Icon } from "./components/Icon";
import { AppCtx, initHistory, navigate, type AppActions, type EditorOpts } from "./components/nav";
import { ShipmentForm } from "./components/ShipmentForm";
import { TodoForm } from "./components/TodoForm";
import { AiPage } from "./pages/AiPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { CalendarPage } from "./pages/CalendarPage";
import { DiaryPage } from "./pages/DiaryPage";
import { Home } from "./pages/Home";
import { MaterialsPage } from "./pages/MaterialsPage";
import { MenuPage } from "./pages/MenuPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ShipmentPage } from "./pages/ShipmentPage";
import { TodoPage } from "./pages/TodoPage";

type Editor = { kind: "diary" | "shipment" | "todo"; opts: EditorOpts; key: number } | null;

const TABS: { route: Route; label: string; icon: string }[] = [
  { route: "home", label: "ホーム", icon: "home" },
  { route: "diary", label: "日誌", icon: "diary" },
  { route: "shipment", label: "出荷", icon: "ship" },
  { route: "todo", label: "ToDo", icon: "todo" },
  { route: "menu", label: "メニュー", icon: "menu" },
];
const MENU_ROUTES: Route[] = ["calendar", "materials", "analytics", "ai", "settings"];

export function App() {
  const [route, setRoute] = useState<Route>("home");
  const [editor, setEditor] = useState<Editor>(null);
  const todos = useItems("todo");
  const openCount = todos.filter((t) => !t.done).length;

  useEffect(() => initHistory(setRoute), []);

  const actions = useMemo<AppActions>(
    () => ({
      route,
      navigate,
      openDiary: (opts = {}) => setEditor({ kind: "diary", opts, key: Date.now() }),
      openShipment: (opts = {}) => setEditor({ kind: "shipment", opts, key: Date.now() }),
      openTodo: (opts = {}) => setEditor({ kind: "todo", opts, key: Date.now() }),
    }),
    [route],
  );
  const close = () => setEditor(null);
  const activeTab = MENU_ROUTES.includes(route) ? "menu" : route;

  return (
    <AppCtx.Provider value={actions}>
      <FeedbackProvider>
        <div className="app">
          {route === "home" && <Home />}
          {route === "diary" && <DiaryPage />}
          {route === "shipment" && <ShipmentPage />}
          {route === "todo" && <TodoPage />}
          {route === "menu" && <MenuPage />}
          {route === "calendar" && <CalendarPage />}
          {route === "materials" && <MaterialsPage />}
          {route === "analytics" && <AnalyticsPage />}
          {route === "ai" && <AiPage />}
          {route === "settings" && <SettingsPage />}
        </div>

        <nav className="bottomnav" aria-label="メイン">
          <div className="bottomnav-inner">
            {TABS.map((t) => (
              <button key={t.route} className="navbtn" aria-current={activeTab === t.route ? "page" : undefined} onClick={() => navigate(t.route)}>
                <Icon name={t.icon} size={26} stroke={activeTab === t.route ? 2.4 : 2} />
                {t.label}
                {t.route === "todo" && openCount > 0 && (
                  <span className="badge num" aria-label={`未完了${openCount}件`}>
                    {openCount > 99 ? "99+" : openCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>

        {editor?.kind === "diary" && <DiaryForm key={editor.key} {...editor.opts} onClose={close} />}
        {editor?.kind === "shipment" && <ShipmentForm key={editor.key} {...editor.opts} onClose={close} />}
        {editor?.kind === "todo" && <TodoForm key={editor.key} {...editor.opts} onClose={close} />}
      </FeedbackProvider>
    </AppCtx.Provider>
  );
}
