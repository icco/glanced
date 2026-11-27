import { memoryDb } from '../helpers/memoryDb';
import type { Card, Line } from '../../src/cards/model';
import { addLine, listLines, updateText } from '../../src/cards/repo';
import { applyRemote } from '../../src/sync/apply';

function remoteLine(over: Partial<Line>): Line {
  return {
    id: 'r1',
    card_id: 'next',
    position: 0,
    text: 'remote',
    signal: 'empty',
    migrated_to: null,
    updated_at: 1000,
    device_id: 'device-bob',
    deleted: false,
    ...over,
  };
}

const nextCard: Card = {
  id: 'next',
  kind: 'next',
  date: null,
  card_signal: 0,
  updated_at: 1,
  device_id: 'device-bob',
  deleted: false,
};

async function outboxCount(db: ReturnType<typeof memoryDb>) {
  return (await db.execute('SELECT COUNT(*) AS n FROM outbox')).rows[0].n;
}

test('applyRemoteNewerWins', async () => {
  const db = memoryDb();
  const local = await addLine(db, 'next', 'local');
  await applyRemote(
    db,
    [],
    [
      {
        ...local,
        text: 'from bob',
        updated_at: local.updated_at + 10,
        device_id: 'device-bob',
      },
    ],
  );
  expect((await listLines(db, 'next'))[0].text).toBe('from bob');
});

test('applyRemoteKeepsNewerLocal', async () => {
  const db = memoryDb();
  const local = await addLine(db, 'next', 'mine');
  const edited = await updateText(db, local.id, 'mine, newer');
  const before = await outboxCount(db);
  await applyRemote(
    db,
    [],
    [
      {
        ...local,
        text: 'stale',
        updated_at: edited.updated_at - 1,
        device_id: 'device-bob',
      },
    ],
  );
  expect((await listLines(db, 'next'))[0].text).toBe('mine, newer');
  expect(await outboxCount(db)).toBe(before);
});

test('applyRemoteTieBreaksOnDeviceId', async () => {
  const db = memoryDb();
  const local = await addLine(db, 'next', 'alice');
  await applyRemote(
    db,
    [],
    [{ ...local, text: 'aaron', device_id: 'device-aaron' }],
  );
  expect((await listLines(db, 'next'))[0].text).toBe('alice');
  await applyRemote(
    db,
    [],
    [{ ...local, text: 'bob', device_id: 'device-bob' }],
  );
  expect((await listLines(db, 'next'))[0].text).toBe('bob');
});

test('applyRemoteWritesNoOutbox', async () => {
  const db = memoryDb();
  const out = await applyRemote(db, [nextCard], [remoteLine({})]);
  expect(await outboxCount(db)).toBe(0);
  expect(out.changedCardIds).toEqual(['next']);
  expect((await listLines(db, 'next')).map(l => l.text)).toEqual(['remote']);
});

test('collisionMovesNewerToFreeSlot', async () => {
  const db = memoryDb();
  const mine = await addLine(db, 'next', 'mine');
  await applyRemote(
    db,
    [],
    [remoteLine({ position: 0, updated_at: mine.updated_at + 5 })],
  );
  const lines = await listLines(db, 'next');
  expect(lines.map(l => [l.text, l.position])).toEqual([
    ['mine', 0],
    ['remote', 1],
  ]);
  const { rows } = await db.execute(
    "SELECT payload FROM outbox WHERE entity_id = 'r1'",
  );
  expect(
    (JSON.parse(rows[0].payload as string) as { position: number }).position,
  ).toBe(1);
});

test('collisionOnFullCardOverflows', async () => {
  const db = memoryDb();
  for (let i = 0; i < 10; i++) {
    await addLine(db, 'next', `t${i}`);
  }
  await applyRemote(
    db,
    [],
    [remoteLine({ position: 3, updated_at: Date.now() + 1000 })],
  );
  const moved = (await listLines(db, 'next')).find(l => l.id === 'r1');
  expect(moved?.position).toBe(10);
});

test('remoteTombstoneHidesLine', async () => {
  const db = memoryDb();
  const local = await addLine(db, 'next', 'bye');
  await applyRemote(
    db,
    [],
    [{ ...local, deleted: true, updated_at: local.updated_at + 1 }],
  );
  expect(await listLines(db, 'next')).toEqual([]);
});
