import React from 'react';
import { version } from '../../package.json';
import { Root } from '../../App';
import { glyphs } from '../../src/ui/SignalDot';
import { memoryDb } from '../helpers/memoryDb';
import { allText, cleanup, hasTestId, press, render } from './helpers';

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

test('gearLeavesSubpage', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await press(r, 'settings-about');
  await press(r, 'tab-settings');
  expect(hasTestId(r, 'settings-about')).toBe(true);
});
