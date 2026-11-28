import React from 'react';
import * as Notifications from 'expo-notifications';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { memoryDb } from '../helpers/memoryDb';
import { Root } from '../../App';
import { loadReminders, saveReminders } from '../../src/reminders/store';
import { timeOfDay } from '../../src/reminders/model';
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

const n = Notifications as jest.Mocked<typeof Notifications>;
const write = {
  id: 'a',
  label: 'Write a post',
  hour: 9,
  minute: 0,
  enabled: true,
};

beforeEach(() => {
  jest.clearAllMocks();
  n.getPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
  } as Notifications.NotificationPermissionsStatus);
});
afterEach(cleanup);

test('addReminderSchedulesDailyNotification', async () => {
  const db = memoryDb();
  const r = await render(<Root db={db} />);
  await press(r, 'tab-settings');
  await press(r, 'reminder-new-time');
  await actAsync(() => {
    const { onValueChange } = (
      DateTimePickerAndroid.open as jest.Mock<
        void,
        [{ onValueChange: (e: unknown, d: Date) => void }]
      >
    ).mock.calls[0][0];
    onValueChange({}, timeOfDay(7, 45));
    handler(r, 'reminder-new-label', 'onChangeText')(' Write a post ');
  });
  await press(r, 'reminder-add');
  const saved = await loadReminders(db);
  expect(saved).toEqual([
    {
      id: saved[0].id,
      label: 'Write a post',
      hour: 7,
      minute: 45,
      enabled: true,
    },
  ]);
  expect(n.scheduleNotificationAsync).toHaveBeenCalledWith({
    identifier: `reminder:${saved[0].id}`,
    content: {
      title: 'Write a post',
      data: { zone: expect.any(String) as unknown },
    },
    trigger: { type: 'daily', hour: 7, minute: 45, channelId: 'reminders' },
  });
  expect(allText(r)).toContain('Write a post');
  expect(hasTestId(r, 'reminder-open-settings')).toBe(false);
});

test('blankReminderIsNotAdded', async () => {
  const db = memoryDb();
  const r = await render(<Root db={db} />);
  await press(r, 'tab-settings');
  await press(r, 'reminder-add');
  expect(await loadReminders(db)).toEqual([]);
});

test('switchOffAndDeleteStopNotifications', async () => {
  const db = memoryDb();
  await saveReminders(db, [write]);
  const r = await render(<Root db={db} />);
  await press(r, 'tab-settings');
  n.scheduleNotificationAsync.mockClear();
  await actAsync(() => {
    handler(r, 'reminder-enabled-a', 'onValueChange')(false);
  });
  await flush();
  expect(await loadReminders(db)).toEqual([{ ...write, enabled: false }]);
  expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
  await press(r, 'reminder-delete-a');
  expect(await loadReminders(db)).toEqual([]);
  expect(hasTestId(r, 'reminder-a')).toBe(false);
});

test('deniedPermissionOffersSystemSettings', async () => {
  n.getPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: false,
  } as Notifications.NotificationPermissionsStatus);
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  await actAsync(() => {
    handler(r, 'reminder-new-label', 'onChangeText')('Stretch');
  });
  await press(r, 'reminder-add');
  expect(hasTestId(r, 'reminder-open-settings')).toBe(true);
});

test('startupReschedulesSavedReminders', async () => {
  const db = memoryDb();
  await saveReminders(db, [write]);
  const App =
    jest.requireActual<typeof import('../../App')>('../../App').default;
  jest
    .spyOn(
      jest.requireActual<typeof import('../../src/db/native')>(
        '../../src/db/native',
      ),
      'openDb',
    )
    .mockReturnValue(db);
  await render(<App />);
  expect(n.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
});

test('tappedReminderOpensToday', async () => {
  const r = await render(<Root db={memoryDb()} />);
  await press(r, 'tab-settings');
  expect(hasTestId(r, 'card-today')).toBe(false);
  n.useLastNotificationResponse.mockReturnValue({
    notification: { request: { identifier: 'reminder:a' } },
  } as unknown as Notifications.NotificationResponse);
  await press(r, 'tab-next');
  n.useLastNotificationResponse.mockReturnValue(null);
  await flush();
  expect(hasTestId(r, 'card-today')).toBe(true);
  expect(n.clearLastNotificationResponse).toHaveBeenCalled();
});

test('deniedPermissionShownWhenSettingsReopen', async () => {
  const db = memoryDb();
  await saveReminders(db, [write]);
  const r = await render(<Root db={db} />);
  n.getPermissionsAsync.mockResolvedValueOnce({
    granted: false,
    canAskAgain: false,
  } as Notifications.NotificationPermissionsStatus);
  await press(r, 'tab-settings');
  expect(hasTestId(r, 'reminder-open-settings')).toBe(true);
});
