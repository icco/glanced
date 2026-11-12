import { readFileSync } from 'fs';
import { join } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { serializedDb } from '../../src/db/serialized';
import type { Db, Driver, Row } from '../../src/db/types';

const schema = readFileSync(
  join(__dirname, '../../android/app/src/main/assets/schema.sql'),
  'utf8',
);

export function memoryDb(deviceId = 'device-alice'): Db {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  sqlite
    .prepare("INSERT INTO meta (key, value) VALUES ('device_id', ?)")
    .run(deviceId);
  const driver: Driver = {
    execute: async (sql, params) => {
      const stmt = sqlite.prepare(sql);
      if (stmt.columns().length > 0) {
        return stmt.all(...params) as Row[];
      }
      stmt.run(...params);
      return [];
    },
    begin: async () => {
      sqlite.exec('BEGIN IMMEDIATE');
    },
    commit: async () => {
      sqlite.exec('COMMIT');
    },
    rollback: async () => {
      sqlite.exec('ROLLBACK');
    },
  };
  return serializedDb(driver);
}
