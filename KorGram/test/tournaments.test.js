const test = require('node:test'), assert = require('node:assert');
const pgFixture = require('./pg-fixture');
test('OWNER-турниры: доступ, взнос, приз один раз', (t) => {
  const db = pgFixture(t);
  db.exec('CREATE TABLE user_coins(telegram_id INTEGER PRIMARY KEY, coins INTEGER);INSERT INTO user_coins VALUES(2,100)');
  const api = require('../kg_tournaments')(db, '1'), coins = () => db.prepare('SELECT coins FROM user_coins').get().coins;
  const cmd = { op: 'save', title: 'T', starts: 1, ends: Date.now() + 1e6, fee: 10, min_coins: 0, prizes: [50] };
  assert.throws(() => api('2', cmd), /доступа/);
  api('1', cmd); api('1', { op: 'start', id: 1 });
  api('2', { op: 'join', id: 1 });
  assert.throws(() => api('2', { op: 'join', id: 1 }));
  assert.throws(() => api('2', { op: 'finish', id: 1 }), /доступа/);
  api('1', { op: 'finish', id: 1 });
  assert.throws(() => api('1', { op: 'finish', id: 1 }));
  assert.equal(coins(), 140);
  api('1', { op: 'delete', id: 1, confirm: true });
  assert.equal(api('2', { op: 'list' }).payouts[0].prize, 50);
  assert.equal(api('3', { op: 'list' }).payouts.length, 0);
});
