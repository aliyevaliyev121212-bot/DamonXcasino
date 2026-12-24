const test = require('node:test'), assert = require('node:assert');
const pgFixture = require('./pg-fixture');
test('кейсы и права OWNER', (t) => {
  const db = pgFixture(t);
  db.exec("CREATE TABLE user_coins(telegram_id TEXT, coins INT); INSERT INTO user_coins VALUES('5',100)");
  let n = 0;
  const api = require('../kg_gifts')({ onText() {}, on() {} }, db, '1', () => n);
  db.exec("INSERT INTO kg_stars VALUES('5',100)");
  const a = api.add(10, 1, 'r', 'A', 'x'), b = api.add(90, 5, 'r', 'B', 'x');
  const data = { op: 'case', name: 'C', price: 40, rewards: `${a}:30,${b}:70` };
  assert.throws(() => api.admin('5', data), /Нет доступа/);
  assert.throws(() => api.admin('1', { ...data, rewards: `${a}:30` }), /100/);
  api.admin('1', data);
  // PostgreSQL identity-последовательности не откатываются при ROLLBACK:
  // откаченный INSERT в kg_audit выше мог «съесть» id=1, поэтому берём
  // фактический id созданного кейса, а не предполагаем непрерывность id.
  const caseId = api.state('1').adminCases[0].id;
  assert.ok(Number.isSafeInteger(caseId) && caseId > 0);
  const edit = { op: 'caseedit', id: caseId, name: 'C2', price: 50, rewards: `${a}:30,${b}:70` };
  assert.throws(() => api.admin('5', edit), /Нет доступа/);
  assert.throws(() => api.admin('1', { ...edit, rewards: `${a}:50,${a}:50` }), /дважды/);
  api.admin('1', edit);
  assert.throws(() => api.open('5', caseId, 'k0', 40), /изменилась/);
  assert.equal(api.state('1').adminCases[0].price, 50);
  assert.equal(api.state('5').adminCases, undefined);
  assert.match(api.admin('1', { op: 'audit' }), /caseedit.*"price":40/);
  api.admin('1', { ...edit, price: 40, name: 'C' });
  n = 3000;
  assert.match(api.open('5', caseId, 'k1'), /: B/);
  assert.throws(() => api.open('5', caseId, 'k1'), /Уже/);
  n = 2999;
  assert.match(api.open('5', caseId, 'k2'), /: A/);
  assert.throws(() => api.open('5', caseId, 'k3'), /недоступен/);
  assert.equal(api.state('5').stars, 20);
});
