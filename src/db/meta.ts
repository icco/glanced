import type { Db } from './types';

export async function getMeta(db: Db, key: string): Promise<string | null> {
  const { rows } = await db.execute('SELECT value FROM meta WHERE key = ?', [
    key,
  ]);
  return rows.length ? (rows[0].value as string) : null;
}

export async function setMeta(
  db: Db,
  key: string,
  value: string,
): Promise<void> {
  await db.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [
    key,
    value,
  ]);
}
