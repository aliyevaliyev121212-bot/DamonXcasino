const session = require('./kg_session');
module.exports = (req, res, parsed) => {
  // Prevent synchronous dependency/session failures from crashing the HTTP process.
  try { handle(req, res, parsed); } catch (e) {
    console.error('[Gifts API]', e.message);
    res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: 'Сервис временно недоступен' }));
  }
};
function handle(req, res, parsed) {
  const db = require('./database').db, api = require('./kg_gifts').current;
  const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  if (req.method !== 'GET' && req.method !== 'POST') return send(405, { error: 'Метод не поддерживается' });
  const uid = String(parsed.query.uid || '');
  if (!session.verify(db, uid, parsed.query.token)) return send(403, { error: 'Ссылка устарела, откройте из бота заново' });
  if (!api) return send(503, { error: 'Gifts API не инициализирован' });
  if (req.method === 'GET') return send(200, api.state(uid));
  let body = '', tooLarge = false;
  req.on('data', c => {
    if (body.length + c.length > 2000) tooLarge = true;
    else if (!tooLarge) body += c;
  });
  req.on('end', () => {
    if (tooLarge) return send(413, { error: 'Слишком большой запрос' });
    try {
      const { type, id, target, price, key, data } = JSON.parse(body), k = `web:${uid}:${key}`;
      if (typeof key !== 'string' || !/^[\w-]{8,64}$/.test(key)) throw new Error('Неверный запрос');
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
}
