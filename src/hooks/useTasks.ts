import {useCallback, useEffect, useRef, useState} from 'react';
import {AppState} from 'react-native';
import {loadTasks, saveTasks, type Task} from '../native/glancedTasks';

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currentTasks = useRef<Task[]>([]);
  const busy = useRef(false);
  const loaded = useRef(false);
  const refreshPending = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) {
      refreshPending.current = true;
      return;
    }
    busy.current = true;
    loaded.current = false;
    setReady(false);
    setLoading(true);
    setError(null);
    try {
      // An activation during a read must not leave us with an older snapshot.
      do {
        refreshPending.current = false;
        const next = await loadTasks();
        currentTasks.current = next;
        setTasks(next);
      } while (refreshPending.current);
      loaded.current = true;
      setReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load tasks');
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const updateTasks = useCallback(
    async (update: (previous: Task[]) => Task[]): Promise<boolean> => {
      // A ref also guards taps occurring before React renders disabled controls.
      if (busy.current || !loaded.current) {
        return false;
      }
      busy.current = true;
      setSaving(true);
      setError(null);
      try {
        const next = update(currentTasks.current);
        await saveTasks(next);
        currentTasks.current = next;
        setTasks(next);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save tasks');
        return false;
      } finally {
        busy.current = false;
        setSaving(false);
        if (refreshPending.current) {
          refresh();
        }
      }
    },
    [refresh],
  );

  return {tasks, loading, saving, ready, error, refresh, updateTasks};
}
