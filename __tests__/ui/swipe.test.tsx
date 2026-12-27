import React from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';
import { Root } from '../../App';
import { localDate } from '../../src/cards/day';
import { addLine, listLines } from '../../src/cards/repo';
import { memoryDb } from '../helpers/memoryDb';
import {
  actAsync,
  allText,
  cleanup,
  flush,
  handler,
  hasTestId,
  press,
  render,
} from './helpers';

afterEach(cleanup);

const todayId = () => `today:${localDate(new Date())}`;

const touch = (pageX: number, pageY: number) => ({
  nativeEvent: { pageX, pageY },
});

async function swipe(r: ReactTestRenderer, id: string, dx: number, dy = 0) {
  const row = `swipe-${id}`;
  let claimed = false;
  await actAsync(() => {
    handler(r, row, 'onStartShouldSetResponderCapture')(touch(200, 200));
    claimed = !!handler(
      r,
      row,
      'onMoveShouldSetResponderCapture',
    )(touch(200 + dx, 200 + dy));
  });
  if (!claimed) {
    return false;
  }
  await actAsync(() => {
    handler(r, row, 'onResponderMove')(touch(200 + dx, 200 + dy));
  });
  await actAsync(() => {
    handler(r, row, 'onResponderRelease')(touch(200 + dx, 200 + dy));
  });
  await flush();
  return true;
}

test('swipeRightMovesToTheCardOnTheRight', async () => {
  const db = memoryDb();
  const line = await addLine(db, todayId(), 'Buy stamps');
  const r = await render(<Root db={db} />);
  await swipe(r, line.id, 150);
  expect(await listLines(db, todayId())).toEqual([]);
  expect((await listLines(db, 'next')).map(l => l.id)).toEqual([line.id]);
  expect(allText(r)).toContain('Moved to Next');
});

test('swipeLeftMovesToTheCardOnTheLeft', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'someday', 'Learn piano');
  const r = await render(<Root db={db} />);
  await press(r, 'tab-someday');
  await swipe(r, line.id, -150);
  expect((await listLines(db, 'next')).map(l => l.id)).toEqual([line.id]);
});

test('swipeWithNoCardOnThatSideDoesNothing', async () => {
  const db = memoryDb();
  const line = await addLine(db, todayId(), 'Buy stamps');
  const r = await render(<Root db={db} />);
  expect(await swipe(r, line.id, -150)).toBe(false);
  expect((await listLines(db, todayId())).map(l => l.id)).toEqual([line.id]);
});

test('shortSwipeDoesNotMove', async () => {
  const db = memoryDb();
  const line = await addLine(db, todayId(), 'Buy stamps');
  const r = await render(<Root db={db} />);
  expect(await swipe(r, line.id, 40)).toBe(true);
  expect((await listLines(db, todayId())).map(l => l.id)).toEqual([line.id]);
});

test('verticalDragIsLeftToTheScrollView', async () => {
  const db = memoryDb();
  const line = await addLine(db, todayId(), 'Buy stamps');
  const r = await render(<Root db={db} />);
  expect(await swipe(r, line.id, 30, 150)).toBe(false);
});

test('swipeIsOffWhileEditing', async () => {
  const db = memoryDb();
  const line = await addLine(db, todayId(), 'Buy stamps');
  const r = await render(<Root db={db} />);
  await press(r, `text-${line.id}`);
  expect(await swipe(r, line.id, 150)).toBe(false);
});

test('swipeToFullCardKeepsTheLine', async () => {
  const db = memoryDb();
  for (let i = 0; i < 10; i++) {
    await addLine(db, 'next', `task ${i}`);
  }
  const line = await addLine(db, todayId(), 'Stay here');
  const r = await render(<Root db={db} />);
  await swipe(r, line.id, 150);
  expect(allText(r)).toContain('That card is full');
  expect(hasTestId(r, `swipe-${line.id}`)).toBe(true);
  expect((await listLines(db, todayId())).map(l => l.id)).toEqual([line.id]);
});

test('archivedLineSwipesLeftToToday', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'today:2026-01-02', 'Old task');
  const r = await render(<Root db={db} />);
  await press(r, 'tab-archive');
  await press(r, 'archive-today:2026-01-02');
  await swipe(r, line.id, -150);
  expect((await listLines(db, todayId())).map(l => l.id)).toEqual([line.id]);
});
