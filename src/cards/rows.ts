import type { Db, Row } from '../db/types';
import { cardPayload, linePayload } from './model';
import type { Card, Kind, Line, Signal } from './model';

export function toCard(r: Row): Card {
  return {
    id: r.id as string,
    kind: r.kind as Kind,
    date: (r.date as string | null) ?? null,
    card_signal: Number(r.card_signal),
    updated_at: Number(r.updated_at),
    device_id: r.device_id as string,
    deleted: Number(r.deleted) === 1,
  };
}

export function toLine(r: Row): Line {
  return {
    id: r.id as string,
    card_id: r.card_id as string,
    position: Number(r.position),
    text: r.text as string,
    signal: r.signal as Signal,
    migrated_to: (r.migrated_to as string | null) ?? null,
    updated_at: Number(r.updated_at),
    device_id: r.device_id as string,
    deleted: Number(r.deleted) === 1,
  };
}

export async function storeCard(
  tx: Db,
  c: Card,
  outbox: boolean,
): Promise<void> {
  await tx.execute(
    'INSERT OR REPLACE INTO cards (id, kind, date, card_signal, updated_at, device_id, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      c.id,
      c.kind,
      c.date,
      c.card_signal,
      c.updated_at,
      c.device_id,
      c.deleted ? 1 : 0,
    ],
  );
  if (outbox) {
    await tx.execute(
      "INSERT INTO outbox (entity, entity_id, payload) VALUES ('card', ?, ?)",
      [c.id, cardPayload(c)],
    );
  }
}

export async function storeLine(
  tx: Db,
  l: Line,
  outbox: boolean,
): Promise<void> {
  await tx.execute(
    'INSERT OR REPLACE INTO lines (id, card_id, position, text, signal, migrated_to, updated_at, device_id, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      l.id,
      l.card_id,
      l.position,
      l.text,
      l.signal,
      l.migrated_to,
      l.updated_at,
      l.device_id,
      l.deleted ? 1 : 0,
    ],
  );
  if (outbox) {
    await tx.execute(
      "INSERT INTO outbox (entity, entity_id, payload) VALUES ('line', ?, ?)",
      [l.id, linePayload(l)],
    );
  }
}

export async function getCard(tx: Db, id: string): Promise<Card | null> {
  const { rows } = await tx.execute('SELECT * FROM cards WHERE id = ?', [id]);
  return rows.length ? toCard(rows[0]) : null;
}

export async function getLine(tx: Db, id: string): Promise<Line> {
  const { rows } = await tx.execute('SELECT * FROM lines WHERE id = ?', [id]);
  if (!rows.length) {
    throw new Error(`line ${id} not found`);
  }
  return toLine(rows[0]);
}

export async function deviceId(tx: Db): Promise<string> {
  const { rows } = await tx.execute(
    "SELECT value FROM meta WHERE key = 'device_id'",
  );
  return rows[0].value as string;
}
