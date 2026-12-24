const test = require('node:test'), assert = require('node:assert'), { DatabaseSync } = require('node:sqlite');
const { migrate } = require('../scripts/sqlite-to-postgres');
test('импорт: схема, COMMIT и ROLLBACK при расхождении (имитация pg)', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE u(id INTEGER PRIMARY KEY, coins INTEGER DEFAULT 0 CHECK(coins>=0), code TEXT UNIQUE, at DATETIME DEFAULT CURRENT_TIMESTAMP); CREATE INDEX u_c ON u(coins); INSERT INTO u(id,coins) VALUES(1,5)');
  const fake = sum => { const log = []; return { log, query: async s => { log.push(s); return { rows: [{ n: '1', s0: '1', s1: sum }] }; } }; };
  const ok = fake('5');
  assert.deepEqual(await migrate(db, ok), { u: 1 });
  const ddl = ok.log.join('\n');
  for (const x of ['IDENTITY', 'CHECK (coins>=0)', 'UNIQUE ("code")', 'TIMESTAMPTZ', 'CREATE INDEX "u_c"']) assert.ok(ddl.includes(x), x);
  assert.equal(ok.log.at(-1), 'COMMIT');
  const bad = fake('4');
  await assert.rejects(migrate(db, bad), /не сходится/);
  assert.equal(bad.log.at(-1), 'ROLLBACK');
});
