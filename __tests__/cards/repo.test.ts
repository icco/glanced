import { memoryDb } from '../helpers/memoryDb';
import {
  CardFullError,
  cardId,
  nextSignal,
  parseCardId,
} from '../../src/cards/model';
import {
  addLine,
  cycleSignal,
  deleteLine,
  getOrCreateCard,
  listLines,
  listTodayCards,
  moveLine,
  setCardSignal,
  setSignal,
  setWriteListener,
  updateText,
} from '../../src/cards/repo';

afterEach(() => setWriteListener(() => {}));

test('cardIdAndParse', () => {
  expect(cardId('today', '2026-11-12')).toBe('today:2026-11-12');
  expect(cardId('next')).toBe('next');
  expect(parseCardId('today:2026-11-12')).toEqual({
    kind: 'today',
    date: '2026-11-12',
  });
  expect(parseCardId('someday')).toEqual({ kind: 'someday', date: null });
  expect(() => parseCardId('later')).toThrow();
});

test('getOrCreateIsIdempotent', async () => {
  const db = memoryDb();
  const a = await getOrCreateCard(db, 'today', '2026-11-12');
  const b = await getOrCreateCard(db, 'today', '2026-11-12');
  expect(a).toEqual(b);
  expect(a).toMatchObject({
    id: 'today:2026-11-12',
    kind: 'today',
    date: '2026-11-12',
    card_signal: 0,
    device_id: 'device-alice',
    deleted: false,
  });
  const { rows } = await db.execute('SELECT COUNT(*) AS n FROM cards');
  expect(rows[0].n).toBe(1);
});

test('addLineFillsFirstFreeSlot', async () => {
  const db = memoryDb();
  await addLine(db, 'next', 'a', 0);
  await addLine(db, 'next', 'b', 1);
  await addLine(db, 'next', 'd', 3);
  const line = await addLine(db, 'next', 'c');
  expect(line.position).toBe(2);
  expect((await listLines(db, 'next')).map(l => l.text)).toEqual([
    'a',
    'b',
    'c',
    'd',
  ]);
});

test('addLineToFullCardThrows', async () => {
  const db = memoryDb();
  for (let i = 0; i < 10; i++) {
    await addLine(db, 'someday', `task ${i}`);
  }
  await expect(addLine(db, 'someday', 'one more')).rejects.toBeInstanceOf(
    CardFullError,
  );
});

test('cycleSignalOrder', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'next', 'Write notes on the engine');
  const seen = [];
  for (let i = 0; i < 3; i++) {
    seen.push((await cycleSignal(db, line.id)).signal);
  }
  expect(seen).toEqual(['half', 'done', 'empty']);
  expect(nextSignal('delegated')).toBe('delegated');
});

test('cycleSignalSkipsDelegated', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'next', 'Ask Charles');
  await setSignal(db, line.id, 'delegated');
  const before = await db.execute('SELECT COUNT(*) AS n FROM outbox');
  expect((await cycleSignal(db, line.id)).signal).toBe('delegated');
  const after = await db.execute('SELECT COUNT(*) AS n FROM outbox');
  expect(after.rows[0].n).toBe(before.rows[0].n);
});

test('everyWriteAppendsOutbox', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'next', 'draft');
  await updateText(db, line.id, 'final');
  await setSignal(db, line.id, 'half');
  const { rows } = await db.execute(
    "SELECT entity, entity_id, payload FROM outbox WHERE entity = 'line' ORDER BY seq",
  );
  expect(rows).toHaveLength(3);
  const last = JSON.parse(rows[2].payload as string) as Record<string, unknown>;
  expect(Object.keys(last)).toEqual([
    'id',
    'card_id',
    'position',
    'text',
    'signal',
    'migrated_to',
    'updated_at',
    'device_id',
    'deleted',
  ]);
  expect(last).toMatchObject({
    id: line.id,
    text: 'final',
    signal: 'half',
    deleted: false,
    migrated_to: null,
  });
  const cards = await db.execute(
    "SELECT payload FROM outbox WHERE entity = 'card'",
  );
  expect(
    Object.keys(JSON.parse(cards.rows[0].payload as string) as object),
  ).toEqual([
    'id',
    'kind',
    'date',
    'card_signal',
    'updated_at',
    'device_id',
    'deleted',
  ]);
});

test('deleteIsTombstone', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'next', 'gone');
  await deleteLine(db, line.id);
  expect(await listLines(db, 'next')).toEqual([]);
  const { rows } = await db.execute('SELECT deleted FROM lines WHERE id = ?', [
    line.id,
  ]);
  expect(rows[0].deleted).toBe(1);
});

test('moveLineToFullCardThrowsAndLeavesSource', async () => {
  const db = memoryDb();
  for (let i = 0; i < 10; i++) {
    await addLine(db, 'someday', `idea ${i}`);
  }
  const line = await addLine(db, 'next', 'stay put');
  await expect(moveLine(db, line.id, 'someday')).rejects.toBeInstanceOf(
    CardFullError,
  );
  expect((await listLines(db, 'next')).map(l => l.id)).toEqual([line.id]);
});

test('moveLineTakesFirstFreeSlot', async () => {
  const db = memoryDb();
  await addLine(db, 'today:2026-11-12', 'first');
  const line = await addLine(db, 'next', 'moving');
  const moved = await moveLine(db, line.id, 'today:2026-11-12');
  expect(moved).toMatchObject({ card_id: 'today:2026-11-12', position: 1 });
  expect(await listLines(db, 'next')).toEqual([]);
});

test('setCardSignalRejectsOutOfRange', async () => {
  const db = memoryDb();
  await getOrCreateCard(db, 'today', '2026-11-12');
  await expect(
    setCardSignal(db, 'today:2026-11-12', 4 as never),
  ).rejects.toThrow(/0 to 3/);
  expect((await setCardSignal(db, 'today:2026-11-12', 3)).card_signal).toBe(3);
});

test('writeListenerCalledAfterCommit', async () => {
  const db = memoryDb();
  const counts: number[] = [];
  setWriteListener(() => {
    void db
      .execute('SELECT COUNT(*) AS n FROM lines')
      .then(r => counts.push(r.rows[0].n as number));
  });
  await addLine(db, 'next', 'x');
  await new Promise(r => setImmediate(r));
  expect(counts).toEqual([1]);
});

test('listTodayCardsNewestFirst', async () => {
  const db = memoryDb();
  for (const d of ['2026-11-10', '2026-11-12', '2026-11-08']) {
    await getOrCreateCard(db, 'today', d);
  }
  await getOrCreateCard(db, 'next');
  expect((await listTodayCards(db, '2026-11-12')).map(c => c.date)).toEqual([
    '2026-11-10',
    '2026-11-08',
  ]);
});

test('localWriteRefreshesWidgetsAndNotifies', async () => {
  const NativeGlanced = jest.requireMock<{
    default: { refreshWidgets: jest.Mock };
  }>('../../specs/NativeGlanced').default;
  const { subscribeDataChanged } = jest.requireActual<
    typeof import('../../src/cards/events')
  >('../../src/cards/events');
  NativeGlanced.refreshWidgets.mockClear();
  const seen: number[] = [];
  const off = subscribeDataChanged(() => seen.push(1));
  await addLine(memoryDb(), 'next', 'x');
  off();
  expect(NativeGlanced.refreshWidgets).toHaveBeenCalledTimes(1);
  expect(seen).toEqual([1]);
});

test('addLineAtTakenPositionFallsBackToFreeSlot', async () => {
  const db = memoryDb();
  await addLine(db, 'next', 'first', 0);
  const second = await addLine(db, 'next', 'second', 0);
  expect(second.position).toBe(1);
  for (let i = 2; i < 10; i++) {
    await addLine(db, 'next', `t${i}`);
  }
  await expect(addLine(db, 'next', 'eleventh', 3)).rejects.toBeInstanceOf(
    CardFullError,
  );
});
