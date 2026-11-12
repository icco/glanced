import NativeGlanced from '../../specs/NativeGlanced';
import { serializedDb } from './serialized';
import type { Db, Row } from './types';

let db: Db | null = null;

export function openDb(): Db {
  if (!db) {
    db = serializedDb({
      execute: async (sql, params) =>
        JSON.parse(
          await NativeGlanced.execute(sql, JSON.stringify(params)),
        ) as Row[],
      begin: () => NativeGlanced.begin(),
      commit: () => NativeGlanced.commit(),
      rollback: () => NativeGlanced.rollback(),
    });
  }
  return db;
}

export function refreshWidgets(): void {
  NativeGlanced.refreshWidgets();
}
