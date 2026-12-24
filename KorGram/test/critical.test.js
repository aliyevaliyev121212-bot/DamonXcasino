const test = require('node:test'), assert = require('node:assert');
const pgFixture = require('./pg-fixture');

test('роли, бан и демо-баланс', (t) => {
  const db = pgFixture(t);
  db.exec('CREATE TABLE user_coins(telegram_id TEXT, coins INT, total_words INT)');
  let handler, re, last, id = 0;
  require('../korgram_admin')({ onText: (r, f) => { re = r; handler = f; }, sendMessage: async (c, t) => { last = t; } }, db, '1');
  const send = (user, text, mid = ++id) => { handler({ chat: { id: user, type: 'private' }, from: { id: user }, message_id: mid }, text.match(re)); return last; };
  const coins = () => db.prepare("SELECT coins FROM user_coins WHERE telegram_id='5000000000'").get().coins;
  const u = 5000000000;

  assert.equal(send(u, `/give ${u} 50`), 'Нет доступа');
  send(1, `/give ${u} 100`, 900); send(1, `/give ${u} 100`, 900);
  assert.equal(coins(), 100);
  send(1, `/take ${u} 500`);
  assert.equal(coins(), 100);
  send(1, '/addadmin 7');
  assert.match(send(7, '/users'), /5000000000/);
  assert.equal(send(7, `/ban ${u}`), 'Нет доступа');
  send(1, `/ban ${u}`);
  assert.equal(send(u, '/balance'), 'Вы заблокированы');
});
