const HOLD_MS = 15 * 60 * 1000;

export function createReservation(db, sku, now = Date.now()) {
  const expiresAt = new Date(now + HOLD_MS).toISOString();
  const { lastInsertRowid } = db
    .prepare("INSERT INTO reservations (sku, status, expires_at) VALUES (?, 'held', ?)")
    .run(sku, expiresAt);
  return { id: Number(lastInsertRowid), sku, status: "held", expiresAt };
}

export function findReservation(db, id) {
  const row = db.prepare("SELECT id, sku, status, expires_at AS expiresAt FROM reservations WHERE id = ?").get(id);
  return row ? { ...row } : undefined;
}
