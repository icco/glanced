import React from 'react';
import { BackHandler } from 'react-native';
import { version } from '../../package.json';
import { Root } from '../../App';
import { glyphs } from '../../src/ui/SignalDot';
import { memoryDb } from '../helpers/memoryDb';
import {
  actAsync,
  allText,
  cleanup,
  hasTestId,
  press,
  render,
} from './helpers';

afterEach(cleanup);

test('helpOpensFromSettings', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await press(r, 'settings-help');
  const text = allText(r);
  for (const g of Object.values(glyphs)) {
    expect(text).toContain(g);
  }
  expect(text).toContain('Long-press');
  await press(r, 'page-back');
  expect(hasTestId(r, 'settings-help')).toBe(true);
});

test('helpSeparatesTappableDotsFromOtherMarks', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await press(r, 'settings-help');
  const text = allText(r);
  const tappable = text.slice(
    text.indexOf('Line dots'),
    text.indexOf('Other marks'),
  );
  for (const s of ['empty', 'half', 'done'] as const) {
    expect(tappable).toContain(glyphs[s]);
  }
  expect(tappable).not.toContain(glyphs.delegated);
  expect(tappable).not.toContain(glyphs.migrated);
});

test('aboutShowsVersion', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await press(r, 'settings-about');
  expect(allText(r)).toContain(`Version ${version}`);
  expect(allText(r)).toContain('@babel/runtime');
  expect(allText(r)).not.toContain('Sebastian McKenzie');
  await press(r, 'notice-@babel/runtime');
  expect(allText(r)).toContain('Sebastian McKenzie');
});

test('closeLeavesSubpage', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await press(r, 'settings-about');
  expect(hasTestId(r, 'tab-settings')).toBe(false);
  await press(r, 'settings-close');
  expect(hasTestId(r, 'page-back')).toBe(false);
  expect(hasTestId(r, 'slot-1')).toBe(true);
  await press(r, 'tab-settings');
  expect(hasTestId(r, 'settings-about')).toBe(true);
});

test('helpExplainsClose', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await press(r, 'settings-help');
  expect(allText(r)).toContain('Closes Settings');
});

test('hardwareBackLeavesSubpage', async () => {
  const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  const remove = jest.fn();
  const spy = jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, handler) => {
      handlers.push(handler);
      return { remove };
    });
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  expect(handlers).toHaveLength(0);
  await press(r, 'settings-help');
  let handled: boolean | null | undefined;
  await actAsync(() => {
    handled = handlers[handlers.length - 1]({
      type: 'hardwareBackPress',
      timeStamp: 0,
    });
  });
  expect(handled).toBe(true);
  expect(hasTestId(r, 'settings-help')).toBe(true);
  expect(remove).toHaveBeenCalled();
  spy.mockRestore();
});
