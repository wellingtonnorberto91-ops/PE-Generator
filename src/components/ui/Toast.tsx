import { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { subscribeToToasts, type ToastEntry } from './toastBus';

export function ToastViewport() {
  const [list, setList] = useState<ToastEntry[]>([]);

  const dismiss = useCallback((id: number) => {
    setList((curr) => curr.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    return subscribeToToasts((entry) => {
      setList((curr) => [...curr, entry]);
      setTimeout(() => dismiss(entry.id), 4200);
    });
  }, [dismiss]);

  if (list.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none print:hidden">
      {list.map((item) => {
        const tone =
          item.kind === 'success'
            ? 'bg-surface-container-lowest border-emerald-500/50 text-emerald-700'
            : item.kind === 'error'
            ? 'bg-surface-container-lowest border-primary/50 text-primary'
            : 'bg-surface-container-lowest border-primary/40 text-on-surface';

        return (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-xl border-2 shadow-xl ${tone}`}
          >
            {item.kind === 'success' && <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />}
            {item.kind === 'error' && <AlertTriangle size={18} className="text-primary shrink-0 mt-0.5" />}
            {item.kind === 'info' && <Info size={18} className="text-primary shrink-0 mt-0.5" />}
            <span className="text-xs font-medium leading-relaxed flex-1 text-on-surface">{item.text}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="text-secondary hover:text-on-surface transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
