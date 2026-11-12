import type { Db, Driver, Param } from './types';

export function serializedDb(driver: Driver): Db {
  let tail: Promise<unknown> = Promise.resolve();

  function exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = tail.then(fn, fn);
    tail = run.catch(() => undefined);
    return run;
  }

  const inTx: Db = {
    execute: async (sql, params = []) => ({
      rows: await driver.execute(sql, params),
    }),
    transaction: fn => fn(inTx),
  };

  return {
    execute: (sql: string, params: Param[] = []) =>
      exclusive(async () => ({ rows: await driver.execute(sql, params) })),
    transaction: fn =>
      exclusive(async () => {
        await driver.begin();
        try {
          const out = await fn(inTx);
          await driver.commit();
          return out;
        } catch (e) {
          await driver.rollback();
          throw e;
        }
      }),
  };
}
