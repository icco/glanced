import type { Db } from '../db/types';
import { cardId } from './model';
import type { Card, Line } from './model';
import { notifyLocalWrite } from './events';
import { insertLine, touch } from './repo';
import { getLine, toCard, toLine } from './rows';

export function localDate(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function previousTodayCard(
  db: Db,
  today: string,
): Promise<Card | null> {
  const { rows } = await db.execute(
    "SELECT * FROM cards WHERE kind = 'today' AND deleted = 0 AND date < ? ORDER BY date DESC LIMIT 1",
    [today],
  );
  return rows.length ? toCard(rows[0]) : null;
}

export async function unfinishedLines(
  db: Db,
  fromCardId: string,
): Promise<Line[]> {
  const { rows } = await db.execute(
    "SELECT * FROM lines WHERE card_id = ? AND deleted = 0 AND signal IN ('empty', 'half') ORDER BY position",
    [fromCardId],
  );
  return rows.map(toLine);
}

export async function carryOver(
  db: Db,
  fromCardId: string,
  toDate: string,
  lineIds: string[],
): Promise<Line[]> {
  const target = cardId('today', toDate);
  const copies = await db.transaction(async tx => {
    const out: Line[] = [];
    for (const id of lineIds) {
      const original = await getLine(tx, id);
      if (original.card_id !== fromCardId) {
        throw new Error(`line ${id} is not on ${fromCardId}`);
      }
      if (
        original.deleted ||
        (original.signal !== 'empty' && original.signal !== 'half')
      ) {
        continue;
      }
      const copy = await insertLine(tx, target, original.text);
      await touch(tx, original, { signal: 'migrated', migrated_to: copy.id });
      out.push(copy);
    }
    return out;
  });
  notifyLocalWrite();
  return copies;
}
