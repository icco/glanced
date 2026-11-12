export type Param = string | number | null;
export type Row = Record<string, unknown>;

export interface Db {
  execute(sql: string, params?: Param[]): Promise<{ rows: Row[] }>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

export interface Driver {
  execute(sql: string, params: Param[]): Promise<Row[]>;
  begin(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
}
