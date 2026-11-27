import type { Card, Line } from '../cards/model';
import { emitDataChanged } from '../cards/events';
import { refreshWidgets } from '../db/native';
import { getMeta, setMeta } from '../db/meta';
import type { Db } from '../db/types';
import { UnauthorizedError } from './api';
import type { Api } from './api';
import { applyRemote, resolveCollisions } from './apply';
import { clearToken } from './auth';

export const PUSH_BATCH = 200;
export const PULL_LIMIT = 500;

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
      target.set(
        r.entity_id as string,
        JSON.parse(r.payload as string) as Card & Line,
      );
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
  const changed = new Set<string>();
  for (;;) {
    const page = await api.pull(token, cursor, PULL_LIMIT);
    const out = await applyRemote(db, page.cards, page.lines, false);
    out.changedCardIds.forEach(id => changed.add(id));
    pulled += page.cards.length + page.lines.length;
    cursor = page.cursor;
    await setMeta(db, 'pull_cursor', String(cursor));
    if (!page.more) {
      await db.transaction(async tx => {
        for (const id of changed) {
          await resolveCollisions(tx, id);
        }
      });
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

export async function setSyncIdentity(
  db: Db,
  baseUrl: string,
  email: string,
): Promise<void> {
  const identity = `${baseUrl.trim().replace(/\/+$/, '')}|${email.trim().toLowerCase()}`;
  if ((await getMeta(db, 'sync_identity')) !== identity) {
    await db.execute("DELETE FROM meta WHERE key = 'pull_cursor'");
    await setMeta(db, 'sync_identity', identity);
  }
}
