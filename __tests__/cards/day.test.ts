import { memoryDb } from '../helpers/memoryDb';
import { CardFullError } from '../../src/cards/model';
import {
  addLine,
  getOrCreateCard,
  listLines,
  setSignal,
} from '../../src/cards/repo';
import {
  carryOver,
  localDate,
  previousTodayCard,
  unfinishedLines,
} from '../../src/cards/day';

test('localDateUsesLocalZone', () => {
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
    'Pacific/Auckland',
  );
  expect(localDate(new Date('2026-11-12T12:30:00Z'))).toBe('2026-11-13');
});

test('previousSkipsGaps', async () => {
  const db = memoryDb();
  await getOrCreateCard(db, 'today', '2026-11-08');
  await getOrCreateCard(db, 'today', '2026-11-10');
  await getOrCreateCard(db, 'today', '2026-11-12');
  expect((await previousTodayCard(db, '2026-11-12'))?.date).toBe('2026-11-10');
  expect(await previousTodayCard(db, '2026-11-08')).toBeNull();
});

test('carryOverIgnoresDone', async () => {
  const db = memoryDb();
  const from = 'today:2026-11-11';
  await addLine(db, from, 'open');
  const half = await addLine(db, from, 'started');
  await setSignal(db, half.id, 'half');
  const done = await addLine(db, from, 'finished');
  await setSignal(db, done.id, 'done');
  const deleg = await addLine(db, from, 'handed off');
  await setSignal(db, deleg.id, 'delegated');
  expect((await unfinishedLines(db, from)).map(l => l.text)).toEqual([
    'open',
    'started',
  ]);
});

test('carryOverMarksMigrated', async () => {
  const db = memoryDb();
  const from = 'today:2026-11-11';
  const a = await addLine(db, from, 'Call Charles');
  const b = await addLine(db, from, 'Review notes');
  await setSignal(db, b.id, 'half');
  const copies = await carryOver(db, from, '2026-11-12', [a.id, b.id]);
  expect(copies.map(c => [c.text, c.signal, c.card_id, c.position])).toEqual([
    ['Call Charles', 'empty', 'today:2026-11-12', 0],
    ['Review notes', 'empty', 'today:2026-11-12', 1],
  ]);
  const originals = await listLines(db, from);
  expect(originals.map(l => [l.signal, l.migrated_to])).toEqual([
    ['migrated', copies[0].id],
    ['migrated', copies[1].id],
  ]);
});

test('carryOverRollsBackWhenFull', async () => {
  const db = memoryDb();
  const from = 'today:2026-11-11';
  const to = 'today:2026-11-12';
  const a = await addLine(db, from, 'one');
  const b = await addLine(db, from, 'two');
  for (let i = 0; i < 9; i++) {
    await addLine(db, to, `t${i}`);
  }
  const outboxBefore = (await db.execute('SELECT COUNT(*) AS n FROM outbox'))
    .rows[0].n;
  await expect(
    carryOver(db, from, '2026-11-12', [a.id, b.id]),
  ).rejects.toBeInstanceOf(CardFullError);
  expect((await listLines(db, to)).length).toBe(9);
  expect((await listLines(db, from)).map(l => l.signal)).toEqual([
    'empty',
    'empty',
  ]);
  expect((await db.execute('SELECT COUNT(*) AS n FROM outbox')).rows[0].n).toBe(
    outboxBefore,
  );
});

test('carryOverSkipsLinesChangedSinceSnapshot', async () => {
  const db = memoryDb();
  const from = 'today:2026-11-11';
  const open = await addLine(db, from, 'still open');
  const done = await addLine(db, from, 'done meanwhile');
  await setSignal(db, done.id, 'done');
  const copies = await carryOver(db, from, '2026-11-12', [open.id, done.id]);
  expect(copies.map(c => c.text)).toEqual(['still open']);
  const again = await carryOver(db, from, '2026-11-12', [open.id]);
  expect(again).toEqual([]);
  expect((await listLines(db, 'today:2026-11-12')).length).toBe(1);
});
