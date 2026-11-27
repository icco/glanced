import { readFileSync } from 'fs';
import { join } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { serializedDb } from '../../src/db/serialized';
import type { Db, Driver } from '../../src/db/types';

const schema = readFileSync(
  join(__dirname, '../../android/app/src/main/assets/schema.sql'),
  'utf8',
);

// Runs fn synchronously like an async function body, turning a throw into a rejection.
const settle = <T>(fn: () => T): Promise<T> =>
  new Promise(resolve => resolve(fn()));

export function memoryDb(deviceId = 'device-alice'): Db {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  sqlite
    .prepare("INSERT INTO meta (key, value) VALUES ('device_id', ?)")
    .run(deviceId);
  const driver: Driver = {
    execute: (sql, params) =>
      settle(() => {
        const stmt = sqlite.prepare(sql);
        if (stmt.columns().length > 0) {
          return stmt.all(...params);
        }
        stmt.run(...params);
        return [];
      }),
    begin: () => settle(() => sqlite.exec('BEGIN IMMEDIATE')),
    commit: () => settle(() => sqlite.exec('COMMIT')),
    rollback: () => settle(() => sqlite.exec('ROLLBACK')),
  };
  return serializedDb(driver);
}
