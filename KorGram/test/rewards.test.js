const test = require('node:test'), assert = require('node:assert');
const pgFixture = require('./pg-fixture');
const M = require('../database/rewards'), select = require('../kg_select');
test('ежедневная награда: один раз в день и по порядку', (t) => {
  const db = pgFixture(t);
  db.exec(`CREATE TABLE daily_rewards(telegram_id TEXT, ${[1,2,3,4,5,6,7].map(i => `day_${i}_collected INTEGER DEFAULT 0`)}, last_collect_date TEXT); INSERT INTO daily_rewards(telegram_id) VALUES('1')`);
  const r = Object.create((M.RewardsDB || M).prototype); r.db = db;
  const get = (i) => r.collectDailyReward('1', i).success;
  assert.deepEqual([get(6), get(0), get(0), get(1)], [false, true, false, false]);
});
test('выбор предметов: чужое и подмена остатка не проходят', (t) => {
  const cur = { ink_id: 'INK001', ink_remaining: 3 };
  const { selected } = select(cur, { pen_id: 'PEN999', ink_id: 'INK001', ink_remaining: 999 }, '[]');
  assert.equal(selected.pen_id, null);
  assert.equal(selected.ink_remaining, 3);
});
