import type { Db } from '../db/types';
import { LINES_PER_CARD } from '../cards/model';
import type { Card, Line } from '../cards/model';
import { touch } from '../cards/repo';
import { storeCard, storeLine, toLine } from '../cards/rows';

function wins(
  inAt: number,
  inDev: string,
  curAt: number,
  curDev: string,
): boolean {
  return inAt > curAt || (inAt === curAt && inDev > curDev);
}

async function current(tx: Db, table: 'cards' | 'lines', id: string) {
  const { rows } = await tx.execute(
    table === 'lines'
      ? 'SELECT updated_at, device_id, card_id FROM lines WHERE id = ?'
      : 'SELECT updated_at, device_id FROM cards WHERE id = ?',
    [id],
  );
  return rows[0];
}

export async function applyRemote(
  db: Db,
  cards: Card[],
  lines: Line[],
  repair = true,
): Promise<{ changedCardIds: string[] }> {
  return db.transaction(async tx => {
    const changed = new Set<string>();
    for (const c of cards) {
      const cur = await current(tx, 'cards', c.id);
      if (
        !cur ||
        wins(
          c.updated_at,
          c.device_id,
          Number(cur.updated_at),
          cur.device_id as string,
        )
      ) {
        await storeCard(tx, c, false);
        changed.add(c.id);
      }
    }
    for (const l of lines) {
      const cur = await current(tx, 'lines', l.id);
      if (
        !cur ||
        wins(
          l.updated_at,
          l.device_id,
          Number(cur.updated_at),
          cur.device_id as string,
        )
      ) {
        await storeLine(tx, l, false);
        changed.add(l.card_id);
        if (cur && cur.card_id !== l.card_id) {
          changed.add(cur.card_id as string);
        }
      }
    }
    if (repair) {
      for (const id of changed) {
        await resolveCollisions(tx, id);
      }
    }
    return { changedCardIds: [...changed] };
  });
}

export async function resolveCollisions(tx: Db, cardId: string): Promise<void> {
  const { rows } = await tx.execute(
    'SELECT * FROM lines WHERE card_id = ? AND deleted = 0 ORDER BY position, updated_at, id',
    [cardId],
  );
  const lines = rows.map(toLine);
  const used = new Set<number>();
  const losers: Line[] = [];
  for (const l of lines) {
    if (used.has(l.position)) {
      losers.push(l);
    } else {
      used.add(l.position);
    }
  }
  for (const l of losers) {
    let position = -1;
    for (let p = 0; p < LINES_PER_CARD; p++) {
      if (!used.has(p)) {
        position = p;
        break;
      }
    }
    if (position < 0) {
      position = Math.max(LINES_PER_CARD - 1, ...used) + 1;
    }
    used.add(position);
    await touch(tx, l, { position });
  }
}
