export type ToastKind = 'success' | 'error' | 'info';

export interface ToastEntry {
  id: number;
  text: string;
  kind: ToastKind;
}

type ToastListener = (entry: ToastEntry) => void;

const listeners = new Set<ToastListener>();
let seq = 1;

export function showToast(text: string, kind: ToastKind = 'info') {
  const entry: ToastEntry = { id: seq++, text, kind };
  listeners.forEach((fn) => fn(entry));
}

export function subscribeToToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
