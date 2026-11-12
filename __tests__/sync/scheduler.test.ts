import { memoryDb } from '../helpers/memoryDb';
import { getToken } from '../../src/sync/auth';
import { apiBaseUrl, syncNow } from '../../src/sync/scheduler';
import { setMeta } from '../../src/sync/sync';

jest.mock('../../src/sync/auth', () => ({
  getToken: jest.fn(),
  setToken: jest.fn(),
  clearToken: jest.fn(),
}));

const mockedGetToken = getToken as jest.Mock;

test('syncNowSkipsWithoutToken', async () => {
  mockedGetToken.mockResolvedValue(null);
  const fetchFn = jest.fn();
  await expect(syncNow(memoryDb(), fetchFn as any)).resolves.toBeNull();
  expect(fetchFn).not.toHaveBeenCalled();
});

test('syncNowRecordsLastError', async () => {
  mockedGetToken.mockResolvedValue('tok');
  const db = memoryDb();
  const fetchFn = jest.fn(() => Promise.reject(new Error('offline')));
  await expect(syncNow(db, fetchFn as any)).rejects.toThrow('offline');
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
