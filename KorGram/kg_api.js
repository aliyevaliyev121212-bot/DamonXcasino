const session = require('./kg_session');
module.exports = (req, res, parsed) => {
  const db = require('./database').db, api = require('./kg_gifts').current;
  const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  const uid = String(parsed.query.uid || '');
  if (!session.verify(db, uid, parsed.query.token)) return send(403, { error: 'Ссылка устарела, откройте из бота заново' });
  if (req.method === 'GET') return send(200, api.state(uid));
  let body = '';
  req.on('data', c => { body += c; if (body.length > 2000) req.destroy(); });
  req.on('end', () => {
    try {
      const { type, id, target, price, key, data } = JSON.parse(body), k = `web:${uid}:${key}`;
      if (!/^[\w-]{8,64}$/.test(key)) throw new Error('Неверный запрос');
      const extra = { daily: () => api.daily(uid), promo: () => api.promo(uid, data?.code), referral: () => api.referral(uid) };
      if (Object.hasOwn(extra, type)) return send(200, { message: extra[type]() });
      if (type === 'admin') return send(200, { message: api.admin(uid, data || {}, k) });
      if ( ![id, target ?? 1, price ?? 1].every(n => Number.isSafeInteger(n) && n > 0 && n <= 1e9)) throw new Error('Неверный запрос');
      const run = { buy: () => api.buy(uid, id, k), sell: () => api.sell(uid, id, k), quote: () => api.quote(uid, id, target),
        upgrade: () => api.upgrade(uid, id, target, k), list: () => api.list(uid, id, price, k),
        cancel: () => api.cancel(uid, id, k), take: () => api.take(uid, id, k, price), reprice: () => api.reprice(uid, id, price, k), open: () => api.open(uid, id, k, price) };
      if (!Object.hasOwn(run, type)) throw new Error('Неизвестное действие');
      send(200, { message: run[type]() });
    } catch (e) { send(400, { error: e.message }); }
  });
};
