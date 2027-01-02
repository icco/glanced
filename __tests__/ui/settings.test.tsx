import React from 'react';
import { memoryDb } from '../helpers/memoryDb';
import { Root } from '../../App';
import { addLine } from '../../src/cards/repo';
import {
  actAsync,
  allText,
  byTestId,
  cleanup,
  flush,
  handler,
  hasTestId,
  press,
  render,
} from './helpers';

afterEach(cleanup);

test('signInErrorStaysVisible', async () => {
  const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
    Promise.resolve({
      ok: false,
      status: 401,
      json: () => Promise.resolve({}),
      text: () => Promise.resolve(''),
    } as Response),
  );
  globalThis.fetch = fetchMock;
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await actAsync(() => {
    handler(r, 'settings-email', 'onChangeText')('ada@example.com');
    handler(r, 'settings-password', 'onChangeText')('wrong password');
  });
  await press(r, 'settings-signin');
  await flush();
  expect(fetchMock).toHaveBeenCalled();
  expect(allText(r)).toContain('Last error');
});

test('signOutUsesStoredServer', async () => {
  const Keychain = jest.requireMock<{ getGenericPassword: jest.Mock }>(
    'react-native-keychain',
  );
  Keychain.getGenericPassword.mockResolvedValue({ password: 'tok' });
  const db = memoryDb();
  await db.execute(
    "INSERT INTO meta (key, value) VALUES ('api_base_url', 'https://glanced.example')",
  );
  const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
    Promise.resolve({
      ok: true,
      status: 204,
      json: () => Promise.resolve({}),
      text: () => Promise.resolve(''),
    } as Response),
  );
  globalThis.fetch = fetchMock;
  const r = await render(<Root db={db} />);
  await press(r, 'tab-settings');
  await actAsync(() => {
    handler(r, 'settings-url', 'onChangeText')('https://evil.example');
  });
  await press(r, 'settings-signout');
  const urls = fetchMock.mock.calls.map(c => c[0] as string);
  expect(urls).toContain('https://glanced.example/v1/auth/logout');
  expect(urls.every(u => u.startsWith('https://glanced.example/'))).toBe(true);
  Keychain.getGenericPassword.mockResolvedValue(false);
});

test('createAccountOpensSignupOnTypedServer', async () => {
  const { Linking } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce();
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await actAsync(() => {
    handler(r, 'settings-url', 'onChangeText')('https://glanced.example/ ');
  });
  await press(r, 'settings-signup');
  expect(openURL).toHaveBeenCalledWith('https://glanced.example/signup');
  expect(byTestId(r, 'settings-signup').props.accessibilityRole).toBe('link');
});

test('settingsShowsCloseInsteadOfGear', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'next', 'Book the flight');
  const r = await render(<Root db={db} />);
  await press(r, 'tab-next');
  expect(hasTestId(r, 'settings-close')).toBe(false);
  await press(r, 'tab-settings');
  expect(hasTestId(r, 'tab-settings')).toBe(false);
  await press(r, 'settings-close');
  expect(hasTestId(r, 'settings-help')).toBe(false);
  expect(hasTestId(r, `text-${line.id}`)).toBe(true);
  expect(hasTestId(r, 'tab-settings')).toBe(true);
});

test('closeReturnsToArchivedCard', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'today:2026-01-02', 'Old task');
  const r = await render(<Root db={db} />);
  await press(r, 'tab-archive');
  await press(r, 'archive-today:2026-01-02');
  await press(r, 'tab-settings');
  expect(hasTestId(r, 'archive-back')).toBe(false);
  await press(r, 'settings-close');
  expect(hasTestId(r, 'archive-back')).toBe(true);
  expect(hasTestId(r, `text-${line.id}`)).toBe(true);
});
