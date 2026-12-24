const test = require('node:test');
const assert = require('node:assert/strict');
const pgFixture = require('./pg-fixture');
const TradingDB = require('../database/trading');

test('trading position ID comes from INSERT RETURNING, not lastval', (t) => {
  const db = pgFixture(t);
  db.exec('CREATE TABLE users(telegram_id BIGINT PRIMARY KEY)');
  db.prepare('INSERT INTO users(telegram_id) VALUES(?)').run(42);
  const trading = new TradingDB(db);
  const result = trading.createTradingPosition(
    42, 'demo-asset', 'Demo Asset', 100, 1.25, new Date(Date.now() + 60_000)
  );
  assert.equal(result.success, true);
  assert.ok(Number(result.position.id) > 0);
  assert.equal(result.position.asset_id, 'demo-asset');
});
