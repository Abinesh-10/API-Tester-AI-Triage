import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState } from "react";

type ToastKind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  push: (kind: ToastKind, message: string) => void;
}

const ToastContext = createContext<ToastApi>({ push: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

const KIND = {
  success: { icon: CheckCircle2, cls: "border-info text-info" },
  error: { icon: AlertTriangle, cls: "border-critical text-critical" },
  info: { icon: Info, cls: "border-medium text-medium" },
} as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);

  const push = useCallback((kind: ToastKind, message: string) => {
    const id = ++idRef.current;
    setItems((prev) => [...prev, { id, kind, message }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const dismiss = (id: number) => setItems((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const { icon: Icon, cls } = KIND[t.kind];
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.16 }}
                className={`pointer-events-auto flex items-start gap-2 border bg-surface px-3 py-2.5 text-xs ${cls}`}
              >
                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span className="flex-1 text-ink-dim">{t.message}</span>
                <button onClick={() => dismiss(t.id)} className="text-ink-faint hover:text-ink">
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
