import React from 'react';
import { memoryDb } from '../helpers/memoryDb';
import { Root } from '../../App';
import {
  actAsync,
  allText,
  byTestId,
  cleanup,
  flush,
  handler,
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
  expect(urls.some(u => u.startsWith('https://evil.example'))).toBe(false);
  Keychain.getGenericPassword.mockResolvedValue(false);
});

test('createAccountOpensSignupOnTypedServer', async () => {
  const { Linking } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(true);
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await actAsync(() => {
    handler(r, 'settings-url', 'onChangeText')('https://glanced.example/ ');
  });
  await press(r, 'settings-signup');
  expect(openURL).toHaveBeenCalledWith('https://glanced.example/signup');
  expect(byTestId(r, 'settings-signup').props.accessibilityRole).toBe('link');
});
