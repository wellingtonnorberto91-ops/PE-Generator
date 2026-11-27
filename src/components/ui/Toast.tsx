import { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'info';

interface ToastEntry {
  id: number;
  text: string;
  kind: ToastKind;
}

const listeners = new Set<(entry: ToastEntry) => void>();
let seq = 1;

export function showToast(text: string, kind: ToastKind = 'info') {
  const entry: ToastEntry = { id: seq++, text, kind };
  listeners.forEach(fn => fn(entry));
}

export function ToastViewport() {
  const [list, setList] = useState<ToastEntry[]>([]);

  const dismiss = useCallback((id: number) => {
    setList(curr => curr.filter(item => item.id !== id));
  }, []);

  useEffect(() => {
    const onToast = (entry: ToastEntry) => {
      setList(curr => [...curr, entry]);
      setTimeout(() => dismiss(entry.id), 4200);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, [dismiss]);

  if (list.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none print:hidden">
      {list.map(item => {
        const tone =
          item.kind === 'success'
            ? 'bg-industrial-900 border-emerald-500/50 text-emerald-300'
            : item.kind === 'error'
            ? 'bg-industrial-900 border-red-500/50 text-red-300'
            : 'bg-industrial-900 border-primary/50 text-slate-200';

        return (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-xl border-2 shadow-xl ${tone}`}
          >
            {item.kind === 'success' && <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />}
            {item.kind === 'error' && <AlertTriangle size={18} className="text-red-400 shrink-0 mt-0.5" />}
            {item.kind === 'info' && <Info size={18} className="text-primary shrink-0 mt-0.5" />}
            <span className="text-xs font-medium leading-relaxed flex-1 text-white">{item.text}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
