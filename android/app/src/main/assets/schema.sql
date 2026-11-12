CREATE TABLE cards (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('today', 'next', 'someday')),
  date TEXT,
  card_signal INTEGER NOT NULL DEFAULT 0 CHECK (card_signal BETWEEN 0 AND 3),
  updated_at INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX cards_kind_date ON cards (kind, date) WHERE deleted = 0 AND date IS NOT NULL;
CREATE UNIQUE INDEX cards_kind_undated ON cards (kind) WHERE deleted = 0 AND date IS NULL;
CREATE TABLE lines (
  id TEXT PRIMARY KEY NOT NULL,
  card_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  text TEXT NOT NULL DEFAULT '',
  signal TEXT NOT NULL DEFAULT 'empty' CHECK (signal IN ('empty', 'half', 'done', 'delegated', 'migrated')),
  migrated_to TEXT,
  updated_at INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX lines_card_position ON lines (card_id, position);
CREATE TABLE outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL CHECK (entity IN ('card', 'line')),
  entity_id TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
