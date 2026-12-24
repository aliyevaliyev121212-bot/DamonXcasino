// Параллельные запросы из разных процессов; нужен настоящий PostgreSQL
const test = require('node:test'), assert = require('node:assert');
const { execFile } = require('node:child_process');
const pgFixture = require('./pg-fixture');

const worker = `
const { PgSyncConnection } = require('./database/pg-sync');
const [schema, lock, code] = process.argv.slice(1);
const db = new PgSyncConnection(process.env.DATABASE_URL);
db.exec('SET search_path TO ' + schema + ', public');
const api = require('./kg_gifts')({ onText() {}, on() {} }, db, '1');
db.prepare('SELECT pg_advisory_lock_shared(?)').get(Number(lock));
try { eval(code); console.log('OK'); } catch (e) { console.log('FAIL ' + e.message); }
db.close();`;

async function race(db, calls) {
  const schema = db.prepare('SELECT current_schema() s').get().s, lock = Math.floor(Math.random() * 1e9);
  db.prepare('SELECT pg_advisory_lock(?)').get(lock);
  const runs = calls.map(code => new Promise((done, fail) => execFile(process.execPath, ['-e', worker, schema, String(lock), code], { cwd: require('node:path').join(__dirname, '..') }, (e, out) => e ? fail(e) : done(out))));
  await new Promise(f => setTimeout(f, 3000));
  db.prepare('SELECT pg_advisory_unlock(?)').get(lock);
  return Promise.all(runs);
}
const wins = (out) => out.filter(o => /^OK/m.test(o)).length;

test('один лот и один предмет нельзя потратить дважды', async (t) => {
  const db = pgFixture(t);
  const api = require('../kg_gifts')({ onText() {}, on() {} }, db, '1');
  db.exec("INSERT INTO kg_stars VALUES('5',300),('6',100),('7',100)");
  const a = api.add(100, 5, 'r', 'A', 'x');
  api.buy('5', a, 'k1'); api.list('5', 1, 100, 'k2');
  assert.equal(wins(await race(db, ["api.take('6',1,'r1')", "api.take('7',1,'r2')"])), 1);
  api.buy('5', a, 'k3');
  assert.equal(wins(await race(db, ["api.sell('5',2,'r3')", "api.sell('5',2,'r4')"])), 1);
  assert.equal(wins(await race(db, [`api.buy('5',${a},'same')`, `api.buy('5',${a},'same')`])), 1);
});
