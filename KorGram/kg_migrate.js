// Идемпотентные миграции индексов kg_* (PostgreSQL, без PRAGMA)
const STEPS = ['CREATE INDEX IF NOT EXISTS kg_items_user ON kg_items(user_id, owned); CREATE INDEX IF NOT EXISTS kg_list_open ON kg_listings(open, seller); CREATE INDEX IF NOT EXISTS kg_log_user ON kg_gift_log(user_id, id)'];
module.exports = (db, steps = STEPS) => {
  db.exec('CREATE TABLE IF NOT EXISTS kg_schema_version(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL DEFAULT 0)');
  let v = db.prepare('SELECT version FROM kg_schema_version WHERE id=1').get()?.version ?? 0;
  for (; v < steps.length; v++) {
    db.transaction(() => {
      db.exec(steps[v]);
      db.prepare('INSERT INTO kg_schema_version(id,version) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET version=EXCLUDED.version').run(v + 1);
    });
  }
  return v;
};
