// トーストと確認ダイアログ
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { store } from "../lib/store";
import { useOverlay } from "./nav";

interface ToastItem {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void };
}
interface ConfirmOpts {
  title: string;
  message?: string;
  ok?: string;
  cancel?: string;
  danger?: boolean;
}

interface FeedbackApi {
  toast: (message: string, action?: ToastItem["action"]) => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
}

const Ctx = createContext<FeedbackApi>({ toast: () => {}, confirm: async () => false });
export const useFeedback = () => useContext(Ctx);

/** 削除してトーストに「元に戻す」を出す */
export function useRemoveWithUndo() {
  const { toast } = useFeedback();
  return useCallback(
    (id: string, label: string) => {
      store.remove(id);
      toast(`${label}を削除しました`, { label: "元に戻す", onClick: () => store.restore(id) });
    },
    [toast],
  );
}

function Dialog({ o, done }: { o: ConfirmOpts; done: (v: boolean) => void }) {
  useOverlay(() => done(false));
  return (
    <div className="dialog-wrap" onClick={(e) => e.target === e.currentTarget && done(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={o.title}>
        <h2>{o.title}</h2>
        {o.message && <p>{o.message}</p>}
        <div className="row">
          <button className="btn" onClick={() => done(false)}>
            {o.cancel ?? "やめる"}
          </button>
          <button className={`btn ${o.danger ? "danger solid" : "primary"}`} onClick={() => done(true)} autoFocus>
            {o.ok ?? "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<{ o: ConfirmOpts; resolve: (v: boolean) => void } | null>(null);
  const seq = useRef(0);

  const toast = useCallback((message: string, action?: ToastItem["action"]) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-1), { id, message, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 7000 : 3500);
  }, []);

  const confirm = useCallback(
    (o: ConfirmOpts) => new Promise<boolean>((resolve) => setDialog({ o, resolve })),
    [],
  );

  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div className="toast" key={t.id} role="status">
            <span className="msg">{t.message}</span>
            {t.action && (
              <button
                className="act"
                onClick={() => {
                  t.action!.onClick();
                  setToasts((x) => x.filter((y) => y.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
      {dialog && (
        <Dialog
          o={dialog.o}
          done={(v) => {
            dialog.resolve(v);
            setDialog(null);
          }}
        />
      )}
    </Ctx.Provider>
  );
}
