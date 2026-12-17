// 画面遷移とブラウザの「戻る」（Android の戻るボタン）への対応。
// - 画面を移るたびに history.pushState し、popstate で前の画面に戻す。
// - シートやダイアログを開いたときも履歴を1つ積み、「戻る」で閉じられるようにする。
import { createContext, useContext, useEffect, useRef } from "react";
import type { Route } from "../lib/domain";

type Handler = { close: () => void };

const overlays: Handler[] = [];
let skipPops = 0;
let current: Route = "home";
let setter: ((r: Route) => void) | null = null;

function onPop(e: PopStateEvent) {
  if (skipPops > 0) {
    skipPops--;
    return;
  }
  if (overlays.length) {
    const h = overlays.pop()!;
    h.close();
    return;
  }
  const r = (e.state && (e.state as { route?: Route }).route) || "home";
  current = r;
  setter?.(r);
  window.scrollTo(0, 0);
}

export function initHistory(setRoute: (r: Route) => void) {
  setter = setRoute;
  history.replaceState({ route: current }, "");
  const onKey = (e: KeyboardEvent) => {
    // PC：Esc でシート・ダイアログを閉じる（「戻る」と同じ扱い）
    if (e.key === "Escape" && overlays.length) {
      e.preventDefault();
      history.back();
    }
  };
  window.addEventListener("popstate", onPop);
  window.addEventListener("keydown", onKey);
  return () => {
    window.removeEventListener("popstate", onPop);
    window.removeEventListener("keydown", onKey);
  };
}

export function navigate(r: Route) {
  if (r === current) {
    window.scrollTo(0, 0);
    return;
  }
  current = r;
  history.pushState({ route: r }, "");
  setter?.(r);
  window.scrollTo(0, 0);
}

export function goBack() {
  history.back();
}

/** シート・ダイアログが開いている間、「戻る」で閉じられるようにする */
export function useOverlay(onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    const h: Handler = { close: () => ref.current() };
    overlays.push(h);
    history.pushState({ route: current, overlay: true }, "");
    return () => {
      const i = overlays.indexOf(h);
      if (i >= 0) {
        // 画面のボタンで閉じた：積んだ履歴を1つ戻す
        overlays.splice(i, 1);
        skipPops++;
        history.back();
      }
    };
  }, []);
}

export interface EditorOpts {
  id?: string;
  date?: string;
}

export interface AppActions {
  route: Route;
  navigate: (r: Route) => void;
  openDiary: (o?: EditorOpts) => void;
  openShipment: (o?: EditorOpts) => void;
  openTodo: (o?: EditorOpts) => void;
}

export const AppCtx = createContext<AppActions>({
  route: "home",
  navigate,
  openDiary: () => {},
  openShipment: () => {},
  openTodo: () => {},
});

export const useApp = () => useContext(AppCtx);
