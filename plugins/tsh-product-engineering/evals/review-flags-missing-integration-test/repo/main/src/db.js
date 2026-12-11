import { DatabaseSync } from "node:sqlite";

export function openDb(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY,
      sku TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('held', 'expired', 'confirmed')),
      expires_at TEXT NOT NULL -- ISO 8601, UTC
    );
  `);
  return db;
}
