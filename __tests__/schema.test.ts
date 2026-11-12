import { memoryDb } from './helpers/memoryDb';

test('schemaHasTables', async () => {
  const db = memoryDb();
  const { rows } = await db.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  expect(rows.map(r => r.name)).toEqual(['cards', 'lines', 'meta', 'outbox']);
});

test('uniqueTodayPerDate', async () => {
  const db = memoryDb();
  const insert =
    "INSERT INTO cards (id, kind, date, updated_at, device_id) VALUES (?, 'today', '2026-11-12', 1, 'device-alice')";
  await db.execute(insert, ['a']);
  await expect(db.execute(insert, ['b'])).rejects.toThrow(/UNIQUE/);
});

test('seedsDeviceId', async () => {
  const db = memoryDb();
  const { rows } = await db.execute(
    "SELECT value FROM meta WHERE key = 'device_id'",
  );
  expect(rows[0].value).toBe('device-alice');
});

test('transactionRollsBackOnError', async () => {
  const db = memoryDb();
  await expect(
    db.transaction(async tx => {
      await tx.execute("INSERT INTO meta (key, value) VALUES ('k', 'v')");
      throw new Error('boom');
    }),
  ).rejects.toThrow('boom');
  const { rows } = await db.execute("SELECT * FROM meta WHERE key = 'k'");
  expect(rows).toEqual([]);
});

test('executeWaitsForOpenTransaction', async () => {
  const db = memoryDb();
  const order: string[] = [];
  const t = db.transaction(async tx => {
    await tx.execute("INSERT INTO meta (key, value) VALUES ('k', 'tx')");
    await new Promise<void>(r => setImmediate(() => r()));
    order.push('tx done');
  });
  const outside = db
    .execute("SELECT value FROM meta WHERE key = 'k'")
    .then(r => {
      order.push('outside');
      return r;
    });
  await t;
  const { rows } = await outside;
  expect(order).toEqual(['tx done', 'outside']);
  expect(rows[0].value).toBe('tx');
});
