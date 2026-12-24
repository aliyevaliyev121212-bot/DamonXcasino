const test = require('node:test'), assert = require('node:assert');
const pgFixture = require('./pg-fixture');

// Регрессия: PostgreSQL identity-последовательности не откатываются при ROLLBACK.
// Код и тесты не должны предполагать непрерывность идентификаторов кейсов/подарков.
test('кейсы работают при пробелах в identity-последовательности', (t) => {
  const db = pgFixture(t);
  db.exec("CREATE TABLE user_coins(telegram_id TEXT, coins INT); INSERT INTO user_coins VALUES('5',500)");
  let n = 0;
  const api = require('../kg_gifts')({ onText() {}, on() {} }, db, '1', () => n);
  db.exec("INSERT INTO kg_stars VALUES('5',500)");
  const a = api.add(10, 5, 'r', 'A', 'x');
  const b = api.add(90, 5, 'r', 'B', 'x');

  // Создаём несколько откачен транзакций, которые расходуют значения sequence
  for (let i = 0; i < 3; i++) {
    assert.throws(() => api.admin('1', { op: 'case', name: 'Bad', price: 40, rewards: `${a}:30` }), /100/);
  }
  assert.equal(db.prepare('SELECT COUNT(*) c FROM kg_cases').get().c, 0);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM kg_audit').get().c, 0);

  api.admin('1', { op: 'case', name: 'C', price: 40, rewards: `${a}:30,${b}:70` });
  const state = api.state('1');
  const caseId = state.adminCases[0].id;
  assert.ok(caseId >= 4, `ожидали пробел в identity, получили id=${caseId}`);
  assert.equal(state.adminCases[0].rewards, `${a}:30,${b}:70`);

  // Редактирование по фактическому id и откат невалидных наград
  assert.throws(() => api.admin('1', { op: 'caseedit', id: caseId, name: 'C2', price: 50, rewards: `${a}:50,${a}:50` }), /дважды/);
  assert.equal(api.state('1').adminCases[0].price, 40);
  api.admin('1', { op: 'caseedit', id: caseId, name: 'C2', price: 50, rewards: `${a}:30,${b}:70` });
  assert.equal(api.state('1').adminCases[0].price, 50);

  // Открытие кейса по фактическому id: сервер списывает Stars и выдаёт подарок
  n = 3000;
  assert.match(api.open('5', caseId, 'open-1', 50), /: B/);
  assert.equal(api.state('5').stars, 450);
  assert.throws(() => api.open('5', caseId, 'open-1'), /Уже/);
});
