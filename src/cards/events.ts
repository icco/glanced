import { refreshWidgets } from '../db/native';

type Listener = () => void;

let localWrite: Listener = () => {};
const changed = new Set<Listener>();

export function setWriteListener(fn: Listener): void {
  localWrite = fn;
}

export function subscribeDataChanged(fn: Listener): () => void {
  changed.add(fn);
  return () => {
    changed.delete(fn);
  };
}

export function emitDataChanged(): void {
  changed.forEach(fn => fn());
}

export function notifyLocalWrite(): void {
  refreshWidgets();
  localWrite();
  emitDataChanged();
}
