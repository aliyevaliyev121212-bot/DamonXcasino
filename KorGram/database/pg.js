// Слой PostgreSQL: пул, транзакции, операции с монетами. К приложению ПОКА НЕ ПОДКЛЮЧЁН.
function createPool() {
  if (!process.env.DATABASE_URL) throw new Error('Не задан DATABASE_URL');
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.PG_POOL_MAX) || 10, connectionTimeoutMillis: 5000 });
  pool.on('error', e => console.error('PostgreSQL:', e.message));
  return pool;
}
const fail = m => { throw new Error(m); };
function createDb(pool) {
  async function tx(fn) {
    for (let attempt = 1; ; attempt++) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const result = await fn(c);
        await c.query('COMMIT');
        return result;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        // Повтор только при конфликте транзакций: они гарантированно откатились
        if (!['40001', '40P01'].includes(e.code) || attempt >= 3) throw e;
      } finally { c.release(); }
    }
  }
  // Уникальный op_key занимается первым: параллельный дубль ждёт и получает отказ
  const once = (uid, key, fn) => tx(async c => {
    const r = await c.query('INSERT INTO kg_gift_log(user_id,action,op_key) VALUES($1,$2,$3) ON CONFLICT(op_key) DO NOTHING', [uid, 'pending', key]);
    if (!r.rowCount) fail('Операция уже выполнена');
    const message = await fn(c);
    await c.query('UPDATE kg_gift_log SET action=$1 WHERE op_key=$2', [message, key]);
    return message;
  });
  // Условный UPDATE атомарен: две покупки не уведут баланс в минус
  const spend = async (c, uid, n) => (await c.query('UPDATE user_coins SET coins=coins-$1 WHERE telegram_id=$2 AND coins>=$1', [n, uid])).rowCount || fail('Недостаточно монет');
  const buy = (uid, giftId, key) => once(uid, key, async c => {
    const g = (await c.query('UPDATE kg_gifts SET stock=stock-1 WHERE id=$1 AND stock>0 AND active=1 RETURNING name,price', [giftId])).rows[0] || fail('Нет в наличии');
    await spend(c, uid, g.price);
    await c.query('INSERT INTO kg_items(user_id,gift_id,got_at) VALUES($1,$2,CURRENT_TIMESTAMP)', [uid, giftId]);
    return `Куплено: ${g.name} за ${g.price}`;
  });
  return { tx, once, spend, buy, close: () => pool.end() };
}
module.exports = { createPool, createDb };
