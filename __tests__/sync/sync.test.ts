import { memoryDb } from '../helpers/memoryDb';
import type { Db } from '../../src/db/types';
import { addLine, listLines } from '../../src/cards/repo';
import { ApiError, UnauthorizedError, createApi } from '../../src/sync/api';
import { runSync } from '../../src/sync/sync';
import { clearToken } from '../../src/sync/auth';

jest.mock('../../src/sync/auth', () => ({
  getToken: jest.fn(() => Promise.resolve('tok')),
  setToken: jest.fn(() => Promise.resolve()),
  clearToken: jest.fn(() => Promise.resolve()),
}));

type PushBody = {
  device_id: string;
  cards: { id: string }[];
  lines: { id: string }[];
};
type Call = { method: string; url: string; body?: PushBody };

function fakeServer(
  opts: { pushStatus?: (n: number) => number; pages?: unknown[] } = {},
) {
  const calls: Call[] = [];
  let pushes = 0;
  let pulls = 0;
  const respond = (url: string, init: RequestInit = {}): Response => {
    const method = init.method ?? 'GET';
    const body = init.body
      ? (JSON.parse(init.body as string) as PushBody)
      : undefined;
    calls.push({ method, url, body });
    let status = 200;
    let out: unknown = {};
    if (url.includes('/v1/sync/push')) {
      if (!body) {
        throw new Error('push without body');
      }
      pushes++;
      status = opts.pushStatus?.(pushes) ?? 200;
      out = { accepted: body.cards.length + body.lines.length };
    } else if (url.includes('/v1/sync/pull')) {
      const pages = opts.pages ?? [
        { cards: [], lines: [], cursor: 0, more: false },
      ];
      out = pages[Math.min(pulls, pages.length - 1)];
      pulls++;
    }
    return {
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(out),
      text: () => Promise.resolve(JSON.stringify(out)),
    } as Response;
  };
  const fetchFn = jest.fn(
    (url: string, init?: RequestInit) =>
      new Promise<Response>(resolve => resolve(respond(url, init))),
  );
  return {
    calls,
    fetchFn,
    api: createApi(
      'https://glanced.example',
      fetchFn as unknown as typeof fetch,
    ),
  };
}

async function seedOutbox(db: Db, n: number) {
  for (let i = 0; i < n; i++) {
    await db.execute(
      "INSERT INTO outbox (entity, entity_id, payload) VALUES ('line', ?, ?)",
      [
        `l${i}`,
        JSON.stringify({
          id: `l${i}`,
          card_id: 'next',
          position: 0,
          text: 'x',
          signal: 'empty',
          migrated_to: null,
          updated_at: i,
          device_id: 'device-alice',
          deleted: false,
        }),
      ],
    );
  }
}

async function outboxCount(db: Db) {
  return (await db.execute('SELECT COUNT(*) AS n FROM outbox')).rows[0].n;
}

beforeEach(() => jest.clearAllMocks());

test('pushesInBatchesOf200', async () => {
  const db = memoryDb();
  await seedOutbox(db, 450);
  const { calls, api } = fakeServer();
  const out = await runSync(db, api, 'tok');
  const pushes = calls.filter(c => c.url.includes('push'));
  expect(pushes.map(p => p.body?.lines.length)).toEqual([200, 200, 50]);
  expect(pushes[0].body?.device_id).toBe('device-alice');
  expect(out.pushed).toBe(450);
  expect(await outboxCount(db)).toBe(0);
});

test('pushSendsBearerToken', async () => {
  const db = memoryDb();
  await seedOutbox(db, 1);
  const { fetchFn, api } = fakeServer();
  await runSync(db, api, 'tok');
  expect(
    (fetchFn.mock.calls[0][1]?.headers as Record<string, string>).Authorization,
  ).toBe('Bearer tok');
});

test('pushFailureKeepsOutbox', async () => {
  const db = memoryDb();
  await seedOutbox(db, 450);
  const { api } = fakeServer({ pushStatus: n => (n === 2 ? 500 : 200) });
  await expect(runSync(db, api, 'tok')).rejects.toBeInstanceOf(ApiError);
  expect(await outboxCount(db)).toBe(250);
});

test('crashBetweenPushAndDeleteRepushes', async () => {
  const db = memoryDb();
  await seedOutbox(db, 3);
  let failDelete = true;
  const flaky: Db = {
    execute: (sql, params) => {
      if (failDelete && sql.startsWith('DELETE FROM outbox')) {
        failDelete = false;
        return Promise.reject(new Error('killed'));
      }
      return db.execute(sql, params);
    },
    transaction: fn => db.transaction(fn),
  };
  const first = fakeServer();
  await expect(runSync(flaky, first.api, 'tok')).rejects.toThrow('killed');
  const second = fakeServer();
  await runSync(flaky, second.api, 'tok');
  const pushed = second.calls.filter(c => c.url.includes('push'));
  expect(pushed[0].body?.lines.map(l => l.id)).toEqual(['l0', 'l1', 'l2']);
  expect(await outboxCount(db)).toBe(0);
});

test('pullsUntilNotMore', async () => {
  const db = memoryDb();
  const line = (id: string) => ({
    id,
    card_id: 'next',
    position: id === 'a' ? 0 : 1,
    text: id,
    signal: 'empty',
    migrated_to: null,
    updated_at: 5,
    device_id: 'device-bob',
    deleted: false,
  });
  const { calls, api } = fakeServer({
    pages: [
      { cards: [], lines: [line('a')], cursor: 7, more: true },
      { cards: [], lines: [line('b')], cursor: 9, more: false },
    ],
  });
  const out = await runSync(db, api, 'tok');
  const pulls = calls.filter(c => c.url.includes('pull')).map(c => c.url);
  expect(pulls).toEqual([
    'https://glanced.example/v1/sync/pull?cursor=0&limit=500',
    'https://glanced.example/v1/sync/pull?cursor=7&limit=500',
  ]);
  expect(out.pulled).toBe(2);
  expect((await listLines(db, 'next')).map(l => l.text)).toEqual(['a', 'b']);
  const { rows } = await db.execute(
    "SELECT value FROM meta WHERE key = 'pull_cursor'",
  );
  expect(rows[0].value).toBe('9');
  const last = await db.execute(
    "SELECT value FROM meta WHERE key = 'last_sync_at'",
  );
  expect(Number(last.rows[0].value)).toBeGreaterThan(0);
});

test('unauthorizedClearsTokenKeepsOutbox', async () => {
  const db = memoryDb();
  await addLine(db, 'next', 'queued');
  const before = await outboxCount(db);
  const { api } = fakeServer({ pushStatus: () => 401 });
  await expect(runSync(db, api, 'tok')).rejects.toBeInstanceOf(
    UnauthorizedError,
  );
  expect(clearToken).toHaveBeenCalled();
  expect(await outboxCount(db)).toBe(before);
});

test('concurrentRunSyncSharesPromise', async () => {
  const db = memoryDb();
  await seedOutbox(db, 1);
  const { calls, api } = fakeServer();
  const [a, b] = await Promise.all([
    runSync(db, api, 'tok'),
    runSync(db, api, 'tok'),
  ]);
  expect(a).toBe(b);
  expect(calls.filter(c => c.url.includes('push'))).toHaveLength(1);
});

test('loginReturnsToken', async () => {
  const fetchFn = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ token: 't1' }),
      text: () => Promise.resolve(''),
    } as unknown as Response),
  );
  const api = createApi('https://glanced.example/', fetchFn);
  await expect(api.login('ada@example.com', 'pw')).resolves.toBe('t1');
  expect(fetchFn.mock.calls[0][0]).toBe(
    'https://glanced.example/v1/auth/login',
  );
});

test('repairsCollisionsOnlyAfterLastPage', async () => {
  const db = memoryDb();
  const l = (
    id: string,
    text: string,
    position: number,
    updated_at: number,
  ) => ({
    id,
    card_id: 'next',
    position,
    text,
    signal: 'empty',
    migrated_to: null,
    updated_at,
    device_id: 'device-bob',
    deleted: false,
  });
  const { api } = fakeServer({
    pages: [
      {
        cards: [],
        lines: [l('a', 'a', 0, 5), l('b', 'b stale', 0, 6)],
        cursor: 2,
        more: true,
      },
      { cards: [], lines: [l('b', 'b fresh', 1, 9)], cursor: 3, more: false },
    ],
  });
  await runSync(db, api, 'tok');
  const lines = await listLines(db, 'next');
  expect(lines.map(x => [x.text, x.position])).toEqual([
    ['a', 0],
    ['b fresh', 1],
  ]);
  const { rows } = await db.execute('SELECT COUNT(*) AS n FROM outbox');
  expect(rows[0].n).toBe(0);
});

test('changingSyncIdentityResetsCursor', async () => {
  const { setSyncIdentity } = jest.requireActual<
    typeof import('../../src/sync/sync')
  >('../../src/sync/sync');
  const db = memoryDb();
  await setSyncIdentity(db, 'https://glanced.example', 'Ada@example.com');
  await db.execute(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('pull_cursor', '1000')",
  );
  await setSyncIdentity(db, 'https://glanced.example', 'ada@example.com');
  let r = await db.execute("SELECT value FROM meta WHERE key = 'pull_cursor'");
  expect(r.rows[0].value).toBe('1000');
  await setSyncIdentity(db, 'https://glanced.example', 'bob@example.com');
  r = await db.execute("SELECT value FROM meta WHERE key = 'pull_cursor'");
  expect(r.rows).toEqual([]);
});
