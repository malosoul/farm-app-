// 下から出るシート型のモーダル。保存ボタンなどの footer は下部に固定。
import { useEffect, type ReactNode } from "react";
import { Icon } from "./Icon";
import { useOverlay } from "./nav";

export function Sheet({
  title,
  onClose,
  children,
  footer,
  full,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  full?: boolean;
}) {
  useOverlay(onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet${full ? " full" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="iconbtn" onClick={onClose} aria-label="閉じる">
            <Icon name="close" size={26} />
          </button>
        </div>
        <div
          className="sheet-body"
          onFocus={(e) => {
            const t = e.target as HTMLElement;
            if (!/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
            // キーボードが出たあと、入力欄が保存ボタンの帯に隠れないように動かす
            setTimeout(() => t.scrollIntoView({ block: "center", behavior: "smooth" }), 320);
          }}
        >
          {children}
        </div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  );
}
