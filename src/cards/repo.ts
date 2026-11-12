import type { Db } from '../db/types';
import {
  CardFullError,
  LINES_PER_CARD,
  cardId,
  nextSignal,
  parseCardId,
} from './model';
import type { Card, Kind, Line, Signal } from './model';
import {
  deviceId,
  getCard,
  getLine,
  storeCard,
  storeLine,
  toCard,
  toLine,
} from './rows';
import { uuidv7 } from './uuid';

let onWrite: () => void = () => {};

export function setWriteListener(fn: () => void): void {
  onWrite = fn;
}

async function write<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  const out = await db.transaction(fn);
  onWrite();
  return out;
}

export async function ensureCard(tx: Db, id: string): Promise<Card> {
  const existing = await getCard(tx, id);
  if (existing && !existing.deleted) {
    return existing;
  }
  const { kind, date } = parseCardId(id);
  const card: Card = {
    id,
    kind,
    date,
    card_signal: 0,
    updated_at: Date.now(),
    device_id: await deviceId(tx),
    deleted: false,
  };
  await storeCard(tx, card, true);
  return card;
}

export async function getOrCreateCard(
  db: Db,
  kind: Kind,
  date?: string,
): Promise<Card> {
  const id = cardId(kind, date);
  const existing = await getCard(db, id);
  if (existing && !existing.deleted) {
    return existing;
  }
  return write(db, tx => ensureCard(tx, id));
}

export async function listLines(db: Db, id: string): Promise<Line[]> {
  const { rows } = await db.execute(
    'SELECT * FROM lines WHERE card_id = ? AND deleted = 0 ORDER BY position, updated_at, id',
    [id],
  );
  return rows.map(toLine);
}

export async function freeSlot(tx: Db, id: string): Promise<number> {
  const { rows } = await tx.execute(
    'SELECT position FROM lines WHERE card_id = ? AND deleted = 0',
    [id],
  );
  const used = new Set(rows.map(r => Number(r.position)));
  for (let p = 0; p < LINES_PER_CARD; p++) {
    if (!used.has(p)) {
      return p;
    }
  }
  throw new CardFullError(id);
}

export async function touch(
  tx: Db,
  line: Line,
  changes: Partial<Line>,
): Promise<Line> {
  const next: Line = {
    ...line,
    ...changes,
    updated_at: Math.max(Date.now(), line.updated_at + 1),
    device_id: await deviceId(tx),
  };
  await storeLine(tx, next, true);
  return next;
}

export function addLine(
  db: Db,
  id: string,
  text: string,
  position?: number,
): Promise<Line> {
  return write(db, tx => insertLine(tx, id, text, position));
}

export async function insertLine(
  tx: Db,
  id: string,
  text: string,
  position?: number,
): Promise<Line> {
  await ensureCard(tx, id);
  const line: Line = {
    id: uuidv7(),
    card_id: id,
    position: position ?? (await freeSlot(tx, id)),
    text,
    signal: 'empty',
    migrated_to: null,
    updated_at: Date.now(),
    device_id: await deviceId(tx),
    deleted: false,
  };
  await storeLine(tx, line, true);
  return line;
}

export function updateText(
  db: Db,
  lineId: string,
  text: string,
): Promise<Line> {
  return write(db, async tx => touch(tx, await getLine(tx, lineId), { text }));
}

export function setSignal(
  db: Db,
  lineId: string,
  signal: Signal,
): Promise<Line> {
  return write(db, async tx =>
    touch(tx, await getLine(tx, lineId), { signal }),
  );
}

export async function cycleSignal(db: Db, lineId: string): Promise<Line> {
  const out = await db.transaction(async tx => {
    const line = await getLine(tx, lineId);
    const signal = nextSignal(line.signal);
    return signal === line.signal ? null : touch(tx, line, { signal });
  });
  if (out) {
    onWrite();
    return out;
  }
  return getLine(db, lineId);
}

export function deleteLine(db: Db, lineId: string): Promise<Line> {
  return write(db, async tx =>
    touch(tx, await getLine(tx, lineId), { deleted: true }),
  );
}

export function moveLine(
  db: Db,
  lineId: string,
  targetCardId: string,
): Promise<Line> {
  return write(db, async tx => {
    const line = await getLine(tx, lineId);
    await ensureCard(tx, targetCardId);
    const position = await freeSlot(tx, targetCardId);
    return touch(tx, line, { card_id: targetCardId, position });
  });
}

export function setCardSignal(
  db: Db,
  id: string,
  n: 0 | 1 | 2 | 3,
): Promise<Card> {
  if (!Number.isInteger(n) || n < 0 || n > 3) {
    return Promise.reject(new Error('card signal must be 0 to 3'));
  }
  return write(db, async tx => {
    const card = await ensureCard(tx, id);
    const next: Card = {
      ...card,
      card_signal: n,
      updated_at: Math.max(Date.now(), card.updated_at + 1),
      device_id: await deviceId(tx),
    };
    await storeCard(tx, next, true);
    return next;
  });
}

export async function listTodayCards(
  db: Db,
  beforeDate: string,
): Promise<Card[]> {
  const { rows } = await db.execute(
    "SELECT * FROM cards WHERE kind = 'today' AND deleted = 0 AND date < ? ORDER BY date DESC",
    [beforeDate],
  );
  return rows.map(toCard);
}

export function setWriteListenerNotify(): void {
  onWrite();
}
