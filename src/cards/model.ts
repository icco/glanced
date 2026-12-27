export type Kind = 'today' | 'next' | 'someday';
export type Signal = 'empty' | 'half' | 'done' | 'delegated' | 'migrated';

export interface Card {
  id: string;
  kind: Kind;
  date: string | null;
  card_signal: number;
  updated_at: number;
  device_id: string;
  deleted: boolean;
}

export interface Line {
  id: string;
  card_id: string;
  position: number;
  text: string;
  signal: Signal;
  migrated_to: string | null;
  updated_at: number;
  device_id: string;
  deleted: boolean;
}

export const LINES_PER_CARD = 10;

export class CardFullError extends Error {
  constructor(id: string) {
    super(`card ${id} is full`);
    this.name = 'CardFullError';
  }
}

export function cardId(kind: Kind, date?: string): string {
  return kind === 'today' ? `today:${date}` : kind;
}

export function parseCardId(id: string): { kind: Kind; date: string | null } {
  if (id === 'next' || id === 'someday') {
    return { kind: id, date: null };
  }
  const m = /^today:(\d{4}-\d{2}-\d{2})$/.exec(id);
  if (!m) {
    throw new Error(`invalid card id ${id}`);
  }
  return { kind: 'today', date: m[1] };
}

export interface Neighbors {
  left?: Kind;
  right?: Kind;
}

export function neighborsOf(id: string, today: string): Neighbors {
  if (id === 'next') {
    return { left: 'today', right: 'someday' };
  }
  if (id === 'someday') {
    return { left: 'next' };
  }
  return id === cardId('today', today)
    ? { right: 'next' }
    : { left: 'today', right: 'next' };
}

const cycle: Partial<Record<Signal, Signal>> = {
  empty: 'half',
  half: 'done',
  done: 'empty',
};

export function nextSignal(s: Signal): Signal {
  return cycle[s] ?? s;
}

export function cardPayload(c: Card): string {
  return JSON.stringify({
    id: c.id,
    kind: c.kind,
    date: c.date,
    card_signal: c.card_signal,
    updated_at: c.updated_at,
    device_id: c.device_id,
    deleted: c.deleted,
  });
}

export function linePayload(l: Line): string {
  return JSON.stringify({
    id: l.id,
    card_id: l.card_id,
    position: l.position,
    text: l.text,
    signal: l.signal,
    migrated_to: l.migrated_to,
    updated_at: l.updated_at,
    device_id: l.device_id,
    deleted: l.deleted,
  });
}
