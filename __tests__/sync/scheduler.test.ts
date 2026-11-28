import { memoryDb } from '../helpers/memoryDb';
import { getToken } from '../../src/sync/auth';
import { apiBaseUrl, syncNow } from '../../src/sync/scheduler';
import { setMeta } from '../../src/db/meta';

jest.mock('../../src/sync/auth', () => ({
  getToken: jest.fn(),
  setToken: jest.fn(),
  clearToken: jest.fn(),
}));

const mockedGetToken = getToken as jest.Mock;

test('syncNowSkipsWithoutToken', async () => {
  mockedGetToken.mockResolvedValue(null);
  const fetchFn = jest.fn();
  await expect(
    syncNow(memoryDb(), fetchFn as unknown as typeof fetch),
  ).resolves.toBeNull();
  expect(fetchFn).not.toHaveBeenCalled();
});

test('syncNowRecordsLastError', async () => {
  mockedGetToken.mockResolvedValue('tok');
  const db = memoryDb();
  const fetchFn = jest.fn(() => Promise.reject(new Error('offline')));
  await expect(syncNow(db, fetchFn as unknown as typeof fetch)).rejects.toThrow(
    'offline',
  );
  const { rows } = await db.execute(
    "SELECT value FROM meta WHERE key = 'last_sync_error'",
  );
  expect(rows[0].value).toBe('offline');
});

test('apiBaseUrlDefaultsAndOverrides', async () => {
  const db = memoryDb();
  expect(await apiBaseUrl(db)).toBe('https://glanced.timeclimbers.com');
  await setMeta(db, 'api_base_url', 'https://glanced.example');
  expect(await apiBaseUrl(db)).toBe('https://glanced.example');
});

test('syncNowErrorNotifiesScreens', async () => {
  mockedGetToken.mockResolvedValue('tok');
  const { subscribeDataChanged } = jest.requireActual<
    typeof import('../../src/cards/events')
  >('../../src/cards/events');
  let calls = 0;
  const off = subscribeDataChanged(() => {
    calls++;
  });
  const fetchFn = jest.fn(() => Promise.reject(new Error('offline')));
  await expect(
    syncNow(memoryDb(), fetchFn as unknown as typeof fetch),
  ).rejects.toThrow('offline');
  off();
  expect(calls).toBe(1);
});
