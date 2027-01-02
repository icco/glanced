import React from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';
import { Root } from '../../App';
import { localDate } from '../../src/cards/day';
import { addLine } from '../../src/cards/repo';
import { memoryDb } from '../helpers/memoryDb';
import {
  actAsync,
  byTestId,
  cleanup,
  flush,
  handler,
  hasTestId,
  press,
  render,
} from './helpers';

afterEach(cleanup);

const touch = (pageX: number, pageY: number) => ({
  nativeEvent: { pageX, pageY },
});

async function swipe(r: ReactTestRenderer, dx: number, dy = 0) {
  const id = 'tab-swipe';
  const end = touch(200 + dx, 200 + dy);
  let claimed = false;
  await actAsync(() => {
    handler(r, id, 'onStartShouldSetResponderCapture')(touch(200, 200));
    claimed = !!handler(r, id, 'onMoveShouldSetResponder')(end);
  });
  if (!claimed) {
    return false;
  }
  await actAsync(() => {
    handler(r, id, 'onResponderMove')(end);
  });
  await actAsync(() => {
    handler(r, id, 'onResponderRelease')(end);
  });
  await flush();
  return true;
}

test('swipeLeftWalksThroughEveryTab', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await swipe(r, -150);
  expect(hasTestId(r, 'card-next')).toBe(true);
  await swipe(r, -150);
  expect(hasTestId(r, 'card-someday')).toBe(true);
  await swipe(r, -150);
  expect(hasTestId(r, 'archive')).toBe(true);
  expect(await swipe(r, -150)).toBe(false);
});

test('swipeRightGoesToThePreviousTab', async () => {
  const r = await render(<Root db={memoryDb()} />);
  expect(await swipe(r, 150)).toBe(false);
  await press(r, 'tab-archive');
  await swipe(r, 150);
  expect(hasTestId(r, 'card-someday')).toBe(true);
});

test('shortSwipeStaysOnTheTab', async () => {
  const r = await render(<Root db={memoryDb()} />);
  expect(await swipe(r, -30)).toBe(true);
  expect(hasTestId(r, 'card-today')).toBe(true);
});

test('verticalDragDoesNotSwitchTabs', async () => {
  const r = await render(<Root db={memoryDb()} />);
  expect(await swipe(r, -30, 150)).toBe(false);
});

test('swipeIsOffWhileATextInputIsFocused', async () => {
  const { TextInput } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const spy = jest
    .spyOn(TextInput.State, 'currentlyFocusedInput')
    .mockReturnValue({} as never);
  try {
    const r = await render(<Root db={memoryDb()} />);
    expect(await swipe(r, -150)).toBe(false);
  } finally {
    spy.mockRestore();
  }
});

test('settingsDoesNotSwipe', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  expect(hasTestId(r, 'tab-swipe')).toBe(false);
});

// Touches in a Modal bubble through its React parents, so it must sit outside the swipe area.
test('sheetsSitOutsideTheSwipeArea', async () => {
  const db = memoryDb();
  const line = await addLine(
    db,
    `today:${localDate(new Date())}`,
    'Buy stamps',
  );
  const r = await render(<Root db={db} />);
  await actAsync(() => {
    handler(r, `text-${line.id}`, 'onLongPress')();
  });
  expect(hasTestId(r, 'line-menu')).toBe(true);
  expect(
    byTestId(r, 'tab-swipe').findAll(n => n.props.testID === 'line-menu'),
  ).toEqual([]);
});
