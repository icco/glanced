import React from 'react';
import { memoryDb } from '../helpers/memoryDb';
import type { StyleProp, TextStyle } from 'react-native';
import { Root } from '../../App';
import type { Db, Param } from '../../src/db/types';
import { addLine, listLines, setSignal } from '../../src/cards/repo';
import { localDate } from '../../src/cards/day';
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
  textOf,
} from './helpers';

afterEach(cleanup);

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return localDate(d);
}

test('appRendersTabs', async () => {
  const r = await render(<Root db={memoryDb()} />);
  for (const t of ['tab-today', 'tab-next', 'tab-someday', 'tab-archive']) {
    expect(hasTestId(r, t)).toBe(true);
  }
  expect(allText(r)).toContain('Today');
});

test('tapDotCyclesSignal', async () => {
  const db = memoryDb();
  const line = await addLine(
    db,
    `today:${localDate(new Date())}`,
    'Write the notes',
  );
  const r = await render(<Root db={db} />);
  await press(r, `dot-${line.id}`);
  expect((await listLines(db, line.card_id))[0].signal).toBe('half');
  expect(textOf(byTestId(r, `dot-${line.id}`))).toBe('◐');
});

test('doneLineIsStruckThrough', async () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  const db = memoryDb();
  const card = `today:${localDate(new Date())}`;
  const open = await addLine(db, card, 'Write the notes');
  const done = await addLine(db, card, 'Call Ada');
  await setSignal(db, done.id, 'done');
  const r = await render(<Root db={db} />);
  const decoration = (id: string) => {
    const label = byTestId(r, `text-${id}`).findAll(
      n => typeof n.type === 'string' && typeof n.props.children === 'string',
    )[0];
    return RN.StyleSheet.flatten(label.props.style as StyleProp<TextStyle>)
      ?.textDecorationLine;
  };
  expect(decoration(done.id)).toBe('line-through');
  expect(decoration(open.id)).toBeUndefined();
});

test('carryOverSheetShownWhenYesterdayUnfinished', async () => {
  const db = memoryDb();
  const a = await addLine(db, `today:${yesterday()}`, 'Call Charles');
  const done = await addLine(db, `today:${yesterday()}`, 'Done already');
  await setSignal(db, done.id, 'done');
  const r = await render(<Root db={db} />);
  expect(hasTestId(r, 'carryover-sheet')).toBe(true);
  expect(allText(r)).toContain('Call Charles');
  expect(allText(r)).not.toContain('Done already');
  await press(r, 'carryover-confirm');
  const today = await listLines(db, `today:${localDate(new Date())}`);
  expect(today.map(l => l.text)).toEqual(['Call Charles']);
  expect(
    (await listLines(db, a.card_id)).find(l => l.id === a.id)?.signal,
  ).toBe('migrated');
  expect(hasTestId(r, 'carryover-sheet')).toBe(false);
});

test('carryOverNotNowPersistsForDate', async () => {
  const db = memoryDb();
  await addLine(db, `today:${yesterday()}`, 'Call Charles');
  const r = await render(<Root db={db} />);
  await press(r, 'carryover-dismiss');
  expect(hasTestId(r, 'carryover-sheet')).toBe(false);
  const again = await render(<Root db={db} />);
  expect(hasTestId(again, 'carryover-sheet')).toBe(false);
});

test('moveToFullCardShowsMessage', async () => {
  const db = memoryDb();
  for (let i = 0; i < 10; i++) {
    await addLine(db, 'someday', `idea ${i}`);
  }
  const line = await addLine(db, `today:${localDate(new Date())}`, 'Stay here');
  const r = await render(<Root db={db} />);
  await actAsync(() => {
    handler(r, `text-${line.id}`, 'onLongPress')();
  });
  await flush();
  await press(r, 'menu-move-someday');
  expect(allText(r)).toContain('That card is full');
  expect((await listLines(db, line.card_id)).map(l => l.id)).toEqual([line.id]);
});

test('archiveListsPastCardsNewestFirst', async () => {
  const db = memoryDb();
  await addLine(db, 'today:2026-01-02', 'b');
  await addLine(db, 'today:2026-01-05', 'a');
  const r = await render(<Root db={db} />);
  await press(r, 'tab-archive');
  const rows = r.root.findAll(
    n =>
      typeof n.props.testID === 'string' &&
      n.props.testID.startsWith('archive-') &&
      typeof n.type === 'string',
  );
  expect(rows.map(n => n.props.testID as string)).toEqual([
    'archive-today:2026-01-05',
    'archive-today:2026-01-02',
  ]);
});

test('todayTabFollowsDateChange', async () => {
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
  try {
    jest.setSystemTime(new Date(2026, 10, 12, 23, 59, 0));
    const r = await render(<Root db={memoryDb()} />);
    expect(allText(r)).toContain('Thu, Nov 12');
    await actAsync(() => {
      jest.setSystemTime(new Date(2026, 10, 13, 0, 0, 5));
      jest.advanceTimersByTime(70_000);
    });
    await flush();
    expect(allText(r)).toContain('Fri, Nov 13');
  } finally {
    jest.useRealTimers();
  }
});

test('submitThenBlurSavesNewLineOnce', async () => {
  const db = memoryDb();
  const r = await render(<Root db={db} />);
  await press(r, 'slot-1');
  const input = byTestId(r, 'input-new-1');
  await actAsync(() => {
    (input.props as { onChangeText: (t: string) => void }).onChangeText(
      'Buy stamps',
    );
  });
  await actAsync(() => {
    handler(r, 'input-new-1', 'onSubmitEditing')();
    handler(r, 'input-new-1', 'onBlur')();
  });
  await flush();
  const lines = await listLines(db, `today:${localDate(new Date())}`);
  expect(lines.map(l => l.text)).toEqual(['Buy stamps']);
});

test('midnightDoesNotReapplyLaunchLink', async () => {
  const { Linking } =
    jest.requireActual<typeof import('react-native')>('react-native');
  jest
    .spyOn(Linking, 'getInitialURL')
    .mockResolvedValueOnce('glanced://card/next');
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
  try {
    jest.setSystemTime(new Date(2026, 10, 12, 23, 59, 0));
    const r = await render(<Root db={memoryDb()} />);
    expect(hasTestId(r, 'card-next')).toBe(true);
    await press(r, 'tab-someday');
    await actAsync(() => {
      jest.setSystemTime(new Date(2026, 10, 13, 0, 0, 5));
      jest.advanceTimersByTime(70_000);
    });
    await flush();
    expect(hasTestId(r, 'card-someday')).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

test('emptySlotHasAccessibleName', async () => {
  const r = await render(<Root db={memoryDb()} />);
  const slot = byTestId(r, 'slot-3');
  expect(slot.props.accessibilityRole).toBe('button');
  expect(slot.props.accessibilityLabel).toBe('Add task on line 3');
});

test('archiveCountsInOneQuery', async () => {
  const db = memoryDb();
  const a = await addLine(db, 'today:2026-01-02', 'x');
  await addLine(db, 'today:2026-01-02', 'y');
  await setSignal(db, a.id, 'done');
  let selects = 0;
  const counting = {
    execute: (sql: string, params?: Param[]) => {
      if (sql.startsWith('SELECT')) {
        selects++;
      }
      return db.execute(sql, params);
    },
    transaction: <T,>(fn: (tx: Db) => Promise<T>) => db.transaction(fn),
  };
  const r = await render(<Root db={counting} />);
  await press(r, 'tab-archive');
  selects = 0;
  await actAsync(() => {
    const { emitDataChanged } = jest.requireActual<
      typeof import('../../src/cards/events')
    >('../../src/cards/events');
    emitDataChanged();
  });
  await flush();
  expect(allText(r)).toContain('1/2 done');
  expect(selects).toBeLessThanOrEqual(2);
});

test('activeTabVisibleInDarkMode', async () => {
  const RN = jest.requireActual<typeof import('react-native')>('react-native');
  const spy = jest.spyOn(RN, 'useColorScheme').mockReturnValue('dark');
  try {
    const r = await render(<Root db={memoryDb()} />);
    const label = byTestId(r, 'tab-today').findAll(
      n => typeof n.type === 'string' && typeof n.props.children === 'string',
    )[0];
    const style = RN.StyleSheet.flatten(
      label.props.style as StyleProp<TextStyle>,
    );
    expect(style?.color).toBe('#EDE6D6');
  } finally {
    spy.mockRestore();
  }
});

test('archivedLineCanMoveToToday', async () => {
  const db = memoryDb();
  const line = await addLine(db, 'today:2026-01-02', 'Old task');
  const r = await render(<Root db={db} />);
  await press(r, 'tab-archive');
  await press(r, 'archive-today:2026-01-02');
  await actAsync(() => {
    handler(r, `text-${line.id}`, 'onLongPress')();
  });
  await flush();
  expect(hasTestId(r, 'menu-move-today')).toBe(true);
  await press(r, 'menu-move-today');
  const today = await listLines(db, `today:${localDate(new Date())}`);
  expect(today.map(l => l.id)).toEqual([line.id]);
});

test('failedSaveKeepsDraftForRetry', async () => {
  const db = memoryDb();
  let fail = true;
  const flaky = {
    execute: (sql: string, params?: Param[]) =>
      fail && sql.startsWith('INSERT OR REPLACE INTO lines')
        ? Promise.reject(new Error('disk full'))
        : db.execute(sql, params),
    transaction: <T,>(fn: (tx: Db) => Promise<T>) =>
      db.transaction(tx =>
        fn({
          execute: (sql: string, params?: Param[]) =>
            fail && sql.startsWith('INSERT OR REPLACE INTO lines')
              ? Promise.reject(new Error('disk full'))
              : tx.execute(sql, params),
          transaction: <U,>(inner: (t: Db) => Promise<U>) =>
            tx.transaction(inner),
        }),
      ),
  };
  const r = await render(<Root db={flaky} />);
  await press(r, 'slot-1');
  await actAsync(() => {
    handler(r, 'input-new-1', 'onChangeText')('Buy stamps');
  });
  await actAsync(() => {
    handler(r, 'input-new-1', 'onSubmitEditing')();
  });
  await flush();
  expect(allText(r)).toContain('disk full');
  expect(byTestId(r, 'input-new-1').props.value).toBe('Buy stamps');
  fail = false;
  await actAsync(() => {
    handler(r, 'input-new-1', 'onSubmitEditing')();
  });
  await flush();
  const lines = await listLines(db, `today:${localDate(new Date())}`);
  expect(lines.map(l => l.text)).toEqual(['Buy stamps']);
});

test('inputLockedWhileSaving', async () => {
  const db = memoryDb();
  let release!: () => void;
  const gate = new Promise<void>(r => {
    release = r;
  });
  const slow = {
    execute: (sql: string, params?: Param[]) => db.execute(sql, params),
    transaction: <T,>(fn: (tx: Db) => Promise<T>) =>
      gate.then(() => db.transaction(fn)),
  };
  const r = await render(<Root db={slow} />);
  await press(r, 'slot-1');
  await actAsync(() => {
    handler(r, 'input-new-1', 'onChangeText')('Buy stamps');
  });
  await actAsync(() => {
    handler(r, 'input-new-1', 'onSubmitEditing')();
  });
  expect(byTestId(r, 'input-new-1').props.editable).toBe(false);
  await actAsync(() => {
    release();
  });
  await flush();
  expect(hasTestId(r, 'input-new-1')).toBe(false);
});
