import { AppState } from 'react-native';
import BackgroundFetch from 'react-native-background-fetch';
import type { HeadlessEvent } from 'react-native-background-fetch';
import { emitDataChanged, setWriteListener } from '../cards/events';
import { openDb } from '../db/native';
import type { Db } from '../db/types';
import { DEFAULT_API_BASE_URL, createApi } from './api';
import { getToken } from './auth';
import { setMeta } from '../db/meta';
import { runSync } from './sync';

const WRITE_DEBOUNCE_MS = 2000;

export async function apiBaseUrl(db: Db): Promise<string> {
  const { rows } = await db.execute(
    "SELECT value FROM meta WHERE key = 'api_base_url'",
  );
  return rows.length ? (rows[0].value as string) : DEFAULT_API_BASE_URL;
}

export async function syncNow(db: Db, fetchFn: typeof fetch = fetch) {
  const token = await getToken();
  if (!token) {
    return null;
  }
  try {
    const out = await runSync(
      db,
      createApi(await apiBaseUrl(db), fetchFn),
      token,
    );
    await db.execute("DELETE FROM meta WHERE key = 'last_sync_error'");
    return out;
  } catch (e) {
    await setMeta(
      db,
      'last_sync_error',
      e instanceof Error ? e.message : String(e),
    );
    emitDataChanged();
    throw e;
  }
}

function report(e: unknown) {
  console.warn('sync failed', e);
}

export function startSync(db: Db): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  setWriteListener(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      syncNow(db).catch(report);
    }, WRITE_DEBOUNCE_MS);
  });
  const sub = AppState.addEventListener('change', state => {
    if (state === 'active') {
      syncNow(db).catch(report);
    }
  });
  BackgroundFetch.configure(
    {
      minimumFetchInterval: 15,
      stopOnTerminate: false,
      startOnBoot: true,
      enableHeadless: true,
    },
    taskId => {
      void syncNow(db)
        .catch(report)
        .then(() => BackgroundFetch.finish(taskId));
    },
    taskId => BackgroundFetch.finish(taskId),
  ).catch(report);
  syncNow(db).catch(report);
  return () => {
    clearTimeout(timer);
    sub.remove();
    setWriteListener(() => {});
  };
}

export async function headlessSync(event: HeadlessEvent): Promise<void> {
  if (!event.timeout) {
    await syncNow(openDb()).catch(report);
  }
  BackgroundFetch.finish(event.taskId);
}
