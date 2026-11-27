import { getMeta, setMeta } from '../db/meta';
import type { Db } from '../db/types';
import { byTime, parseReminders } from './model';
import type { Reminder } from './model';

const KEY = 'reminders';

export async function loadReminders(db: Db): Promise<Reminder[]> {
  return parseReminders(await getMeta(db, KEY)).sort(byTime);
}

export async function saveReminders(
  db: Db,
  reminders: Reminder[],
): Promise<void> {
  await setMeta(db, KEY, JSON.stringify(reminders));
}
