import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, AlertCircle, Info, TriangleAlert } from "lucide-react";

const ToastContext = createContext({ notify: () => {}, confirm: async () => false });
export const useToast = () => useContext(ToastContext);
/** Promise-based replacement for window.confirm:  if (!(await confirm({ title, message }))) return; */
export const useConfirm = () => useContext(ToastContext).confirm;

const ICONS = {
  success: <CheckCircle2 size={18} color="var(--success)" />,
  error: <AlertCircle size={18} color="var(--danger)" />,
  info: <Info size={18} color="var(--info)" />,
  warning: <TriangleAlert size={18} color="var(--warning)" />,
};

function ConfirmDialog({ options, onResult }) {
  const okRef = useRef(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onResult(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onResult]);
  const { title = "Are you sure?", message = "", confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false } = options;
  return (
    <div className="modalBackdrop" onMouseDown={(e) => e.target === e.currentTarget && onResult(false)}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="qm-confirm-title" aria-describedby="qm-confirm-msg">
        <h3 id="qm-confirm-title">{title}</h3>
        {message && <p id="qm-confirm-msg">{message}</p>}
        <div className="modalActions">
          <button type="button" className="secondaryBtn" onClick={() => onResult(false)}>{cancelLabel}</button>
          <button type="button" ref={okRef} className={danger ? "dangerBtn solid" : "primaryBtn"} onClick={() => onResult(true)}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const timers = useRef(new Set());

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const notify = useCallback((message, type = "info", ms = 4200) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((t) => [...t.slice(-3), { id, message, type }]);
    const later = (fn, delay) => { const h = setTimeout(() => { timers.current.delete(h); fn(); }, delay); timers.current.add(h); };
    later(() => setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x))), ms);
    later(() => setToasts((t) => t.filter((x) => x.id !== id)), ms + 220);
  }, []);

  const confirm = useCallback((options = {}) => new Promise((resolve) => setDialog({ options, resolve })), []);
  const settle = useCallback((result) => { setDialog((d) => { d?.resolve(result); return null; }); }, []);

  const value = useMemo(() => ({ notify, confirm }), [notify, confirm]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toastHost" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type} ${t.leaving ? "leaving" : ""}`}>
            {ICONS[t.type]}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
      {dialog && <ConfirmDialog options={dialog.options} onResult={settle} />}
    </ToastContext.Provider>
  );
}
