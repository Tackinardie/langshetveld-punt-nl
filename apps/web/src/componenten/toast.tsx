/** Melding bovenin (toast, 2.4 punt 6): na opslaan, verdwijnt na 4 seconden. */
import { IconAlertCircle, IconCircleCheckFilled } from "@tabler/icons-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Toast = { id: number; tekst: string; soort: "ok" | "fout" };
const ToastContext = createContext<(tekst: string, soort?: Toast["soort"]) => void>(() => {});

export const useToast = () => useContext(ToastContext);

let volgnummer = 0;

export function ToastBron({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toon = useCallback((tekst: string, soort: Toast["soort"] = "ok") => {
    const id = ++volgnummer;
    setToasts((t) => [...t, { id, tekst, soort }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastContext.Provider value={toon}>
      {children}
      <div className="lhv lhv-toasts" aria-live="polite" style={{ background: "transparent" }}>
        {toasts.map((t) => (
          <div key={t.id} className={`lhv-toast${t.soort === "fout" ? " lhv-toast--fout" : ""}`} role="status">
            <span className="lhv-toast__icoon">
              {t.soort === "fout" ? <IconAlertCircle size={20} stroke={1.5} aria-hidden /> : <IconCircleCheckFilled size={20} aria-hidden />}
            </span>
            {t.tekst}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
