import type { Card, Line } from '../cards/model';
import { emitDataChanged } from '../cards/events';
import { refreshWidgets } from '../db/native';
import type { Db } from '../db/types';
import { UnauthorizedError } from './api';
import type { Api } from './api';
import { applyRemote } from './apply';
import { clearToken } from './auth';

export const PUSH_BATCH = 200;
export const PULL_LIMIT = 500;

async function getMeta(db: Db, key: string): Promise<string | null> {
  const { rows } = await db.execute('SELECT value FROM meta WHERE key = ?', [
    key,
  ]);
  return rows.length ? (rows[0].value as string) : null;
}

export async function setMeta(
  db: Db,
  key: string,
  value: string,
): Promise<void> {
  await db.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [
    key,
    value,
  ]);
}

async function push(db: Db, api: Api, token: string): Promise<number> {
  const deviceId = (await getMeta(db, 'device_id')) as string;
  let pushed = 0;
  for (;;) {
    const { rows } = await db.execute(
      'SELECT seq, entity, entity_id, payload FROM outbox ORDER BY seq LIMIT ?',
      [PUSH_BATCH],
    );
    if (!rows.length) {
      return pushed;
    }
    const cards = new Map<string, Card>();
    const lines = new Map<string, Line>();
    for (const r of rows) {
      const target = r.entity === 'card' ? cards : lines;
      target.set(r.entity_id as string, JSON.parse(r.payload as string));
    }
    await api.push(token, {
      device_id: deviceId,
      cards: [...cards.values()],
      lines: [...lines.values()],
    });
    await db.execute('DELETE FROM outbox WHERE seq <= ?', [
      Number(rows[rows.length - 1].seq),
    ]);
    pushed += rows.length;
  }
}

async function pull(db: Db, api: Api, token: string): Promise<number> {
  let cursor = Number((await getMeta(db, 'pull_cursor')) ?? 0);
  let pulled = 0;
  for (;;) {
    const page = await api.pull(token, cursor, PULL_LIMIT);
    await applyRemote(db, page.cards, page.lines);
    pulled += page.cards.length + page.lines.length;
    cursor = page.cursor;
    await setMeta(db, 'pull_cursor', String(cursor));
    if (!page.more) {
      return pulled;
    }
  }
}

let inFlight: Promise<{ pushed: number; pulled: number }> | null = null;

export function runSync(
  db: Db,
  api: Api,
  token: string,
): Promise<{ pushed: number; pulled: number }> {
  if (!inFlight) {
    inFlight = (async () => {
      try {
        const pushed = await push(db, api, token);
        const pulled = await pull(db, api, token);
        await setMeta(db, 'last_sync_at', String(Date.now()));
        refreshWidgets();
        emitDataChanged();
        return { pushed, pulled };
      } catch (e) {
        if (e instanceof UnauthorizedError) {
          await clearToken();
        }
        throw e;
      } finally {
        inFlight = null;
      }
    })();
  }
  return inFlight;
}
