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
