import React from 'react';
import { act } from 'react-test-renderer';
import { memoryDb } from '../helpers/memoryDb';
import { Root } from '../../App';
import { allText, byTestId, cleanup, flush, press, render } from './helpers';

afterEach(cleanup);

test('signInErrorStaysVisible', async () => {
  const fetchMock = jest.fn(async () => ({
    ok: false,
    status: 401,
    json: async () => ({}),
    text: async () => '',
  }));
  (global as any).fetch = fetchMock;
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await act(async () => {
    byTestId(r, 'settings-email').props.onChangeText('ada@example.com');
    byTestId(r, 'settings-password').props.onChangeText('wrong password');
  });
  await press(r, 'settings-signin');
  await flush();
  expect(fetchMock).toHaveBeenCalled();
  expect(allText(r)).toContain('Last error');
});

test('signOutUsesStoredServer', async () => {
  const Keychain = require('react-native-keychain');
  Keychain.getGenericPassword.mockResolvedValue({ password: 'tok' });
  const db = memoryDb();
  await db.execute(
    "INSERT INTO meta (key, value) VALUES ('api_base_url', 'https://glanced.example')",
  );
  const fetchMock = jest.fn(async () => ({
    ok: true,
    status: 204,
    json: async () => ({}),
    text: async () => '',
  }));
  (global as any).fetch = fetchMock;
  const r = await render(<Root db={db} />);
  await press(r, 'tab-settings');
  await act(async () => {
    byTestId(r, 'settings-url').props.onChangeText('https://evil.example');
  });
  await press(r, 'settings-signout');
  const urls = fetchMock.mock.calls.map((c: any) => c[0]);
  expect(urls).toContain('https://glanced.example/v1/auth/logout');
  expect(urls.some((u: string) => u.startsWith('https://evil.example'))).toBe(
    false,
  );
  Keychain.getGenericPassword.mockResolvedValue(false);
});

test('createAccountOpensSignupOnTypedServer', async () => {
  const { Linking } = require('react-native');
  (Linking.openURL as jest.Mock).mockResolvedValueOnce(true);
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await act(async () => {
    byTestId(r, 'settings-url').props.onChangeText('https://glanced.example/ ');
  });
  await press(r, 'settings-signup');
  expect(Linking.openURL).toHaveBeenCalledWith(
    'https://glanced.example/signup',
  );
  expect(byTestId(r, 'settings-signup').props.accessibilityRole).toBe('link');
});
