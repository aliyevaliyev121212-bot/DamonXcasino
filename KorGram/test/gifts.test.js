const test = require('node:test'), assert = require('node:assert');
const pgFixture = require('./pg-fixture');
const session = require('../kg_session');

test('покупка, продажа, upgrade, повторы', (t) => {
  const db = pgFixture(t);
  db.exec("CREATE TABLE user_coins(telegram_id TEXT, coins INT); INSERT INTO user_coins VALUES('5',250)");
  let n = 0;
  const api = require('../kg_gifts')({ onText() {}, on() {} }, db, '1', () => n);
  db.exec("INSERT INTO kg_stars VALUES('5',250)");
  const a = api.add(100, 5, 'common', 'A', 'x'), b = api.add(200, 1, 'rare', 'B', 'x');
  const coins = () => db.prepare('SELECT balance FROM kg_stars').get().balance;
  api.buy('5', a, 'k1');
  assert.throws(() => api.buy('5', a, 'k1'), /Уже/);
  api.buy('5', a, 'k2');
  assert.throws(() => api.buy('5', a, 'k3'), /Недостаточно Stars/);
  assert.throws(() => api.sell('6', 1, 'k4'), /не найден/);
  api.sell('5', 1, 'k5');
  assert.equal(coins(), 120);
  assert.match(api.upgrade('5', 2, b, 'k6'), /Успех/);
  assert.throws(() => api.upgrade('5', 2, b, 'k7'), /не найден/);
});

test('upgrade: границы множителя x1.1–x100', (t) => {
  const db = pgFixture(t);
  db.exec("CREATE TABLE user_coins(telegram_id TEXT, coins INT); INSERT INTO user_coins VALUES('5',100)");
  const api = require('../kg_gifts')({ onText() {}, on() {} }, db, '1');
  db.exec("INSERT INTO kg_stars VALUES('5',100)");
  const a = api.add(100, 1, 'r', 'A', 'x');
  const [low, min, max, high] = [109, 110, 10000, 10001].map(p => api.add(p, 1, 'r', 'T', 'x'));
  api.buy('5', a, 'k1');
  assert.throws(() => api.quote('5', 1, low), /1\.1/);
  assert.throws(() => api.quote('5', 1, high), /1\.1/);
  assert.match(api.quote('5', 1, min), /81\.81%/);
  assert.match(api.quote('5', 1, max), /0\.9%/);
});

test('сессии: подмена UID, срок, отзыв, бан', (t) => {
  process.env.SESSION_SECRET = 'test-only-secret-value';
  const db = pgFixture(t);
  const now = 1_800_000_000_000;
  const tok = session.sign(db, 5, now);
  assert.ok(session.verify(db, 5, tok, now + 1000));
  assert.ok(!session.verify(db, 6, tok, now + 1000));
  assert.ok(!session.verify(db, 5, tok, now + 25 * 3600e3));
  db.exec("INSERT INTO kg_bans VALUES('5')");
  assert.ok(!session.verify(db, 5, tok, now + 1000));
  db.exec('DELETE FROM kg_bans');
  session.revoke(db, 5);
  assert.ok(!session.verify(db, 5, tok, now + 1000));
});
