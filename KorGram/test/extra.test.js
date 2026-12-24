const test = require('node:test'), assert = require('node:assert');
const pgFixture = require('./pg-fixture');
const migrate = require('../kg_migrate'), tasks = require('../kg_tasks');
test('миграции: один раз и с откатом', (t) => {
  const db = pgFixture(t);
  assert.equal(migrate(db, ['CREATE TABLE a(x int)']), 1);
  assert.equal(migrate(db, ['CREATE TABLE a(x int)']), 1);
  assert.throws(() => migrate(db, ['CREATE TABLE b(x int)', 'SELECT * FROM missing']));
  assert.equal(db.prepare("SELECT count(*) n FROM information_schema.tables WHERE table_schema=current_schema() AND table_name='b'").get().n, 0);
});
test('награду задания меняет только владелец', (t) => {
  const db = pgFixture(t);
  const api = require('../kg_gifts')({ onText() {}, on() {} }, db, '1');
  const task = tasks.list(tasks.read())[0].taskId;
  assert.throws(() => api.admin('2', { op: 'task', task, coins: 5 }), /Нет доступа/);
  api.admin('1', { op: 'task', task, coins: 5 });
  assert.equal(tasks.list(tasks.apply(structuredClone(tasks.read()), db))[0].coins, 5);
});
