import React from 'react';
import { StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { memoryDb } from '../helpers/memoryDb';
import { Root } from '../../App';
import { byTestId, cleanup, press, render } from './helpers';

afterEach(cleanup);

function bg(r: Awaited<ReturnType<typeof render>>, id: string) {
  return StyleSheet.flatten(byTestId(r, id).props.style as StyleProp<ViewStyle>)
    ?.backgroundColor;
}

function withScheme(scheme: 'light' | 'dark') {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  return jest.spyOn(RN, 'useColorScheme').mockReturnValue(scheme);
}

test('followsPhoneDarkSetting', async () => {
  const spy = withScheme('dark');
  try {
    const r = await render(<Root db={memoryDb()} />);
    expect(bg(r, 'card-today')).toBe('#2A2722');
  } finally {
    spy.mockRestore();
  }
});

test('lightOverrideBeatsPhoneDark', async () => {
  const spy = withScheme('dark');
  try {
    const db = memoryDb();
    await db.execute("INSERT INTO meta (key, value) VALUES ('theme', 'light')");
    const r = await render(<Root db={db} />);
    expect(bg(r, 'card-today')).toBe('#FAF8F3');
  } finally {
    spy.mockRestore();
  }
});

test('appearanceSettingSwitchesAndPersists', async () => {
  const NativeGlanced = jest.requireMock<{
    default: { refreshWidgets: jest.Mock };
  }>('../../specs/NativeGlanced').default;
  const spy = withScheme('light');
  try {
    const db = memoryDb();
    const r = await render(<Root db={db} />);
    await press(r, 'tab-settings');
    NativeGlanced.refreshWidgets.mockClear();
    await press(r, 'settings-theme-dark');
    const { rows } = await db.execute(
      "SELECT value FROM meta WHERE key = 'theme'",
    );
    expect(rows[0].value).toBe('dark');
    expect(NativeGlanced.refreshWidgets).toHaveBeenCalled();
    await press(r, 'tab-next');
    expect(bg(r, 'card-next')).toBe('#332D1E');
  } finally {
    spy.mockRestore();
  }
});

test('overrideAppliesToNativeAppearance', async () => {
  const { Appearance } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const spy = jest
    .spyOn(Appearance, 'setColorScheme')
    .mockImplementation(() => {});
  try {
    const r = await render(<Root db={memoryDb()} />);
    expect(spy).toHaveBeenLastCalledWith('unspecified');
    await press(r, 'tab-settings');
    await press(r, 'settings-theme-dark');
    expect(spy).toHaveBeenLastCalledWith('dark');
  } finally {
    spy.mockRestore();
  }
});
