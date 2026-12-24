const test = require('node:test'), assert = require('node:assert');
const { createDb } = require('../database/pg');
const fake = answer => {
  const log = [];
  return { log, connect: async () => ({ release() { log.push('release'); }, query: async s => { log.push(s.split(' ')[0]); return answer(s) || { rowCount: 1, rows: [{ name: 'g', price: '5' }] }; } }) };
};
test('покупка: COMMIT; нехватка монет и дубль: ROLLBACK (имитация pg)', async () => {
  const ok = fake(() => null);
  assert.match(await createDb(ok).buy('1', 1, 'k'), /Куплено/);
  assert.ok(ok.log.includes('COMMIT'));
  for (const [sql, error] of [['UPDATE user_coins', /монет/], ['INSERT INTO kg_gift_log', /уже выполнена/]]) {
    const bad = fake(s => s.startsWith(sql) && { rowCount: 0, rows: [] });
    await assert.rejects(createDb(bad).buy('1', 1, 'k'), error);
    assert.ok(bad.log.includes('ROLLBACK') && !bad.log.includes('COMMIT'));
  }
});
test('deadlock повторяется не более 3 раз', async () => {
  let n = 0;
  const db = createDb(fake(() => null));
  await assert.rejects(db.tx(async () => { n++; throw Object.assign(new Error('deadlock'), { code: '40P01' }); }));
  assert.equal(n, 3);
});
