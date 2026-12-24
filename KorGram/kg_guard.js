// Проверки до маршрутизации: путь, отключённые клиентские мутации, лимит по IP.
const UNTRUSTED = new Set(['/api/inventory', '/api/games/football/record', '/api/games/memorygame/end']);
const hits = new Map();
const WINDOW = 10000;
const MAX_HITS = 100;
const MAX_KEYS = 20000;
let start = 0;

module.exports = (req, pathname, now = Date.now()) => {
  if (/(^|[\/\\])\.\.([\/\\]|$)/.test(pathname)) return [400, 'Неверный путь'];
  if (req.method === 'POST' && UNTRUSTED.has(pathname)) return [403, 'Отключено: сервер не может проверить данные клиента'];
  if (pathname.startsWith('/api/')) {
    if (Math.abs(now - start) >= WINDOW) { hits.clear(); start = now; }
    // Ключ только по IP: подмена ?uid= не позволяет обойти лимит
    const k = req.socket.remoteAddress || 'unknown';
    const n = (hits.get(k) || 0) + 1;
    if (hits.size > MAX_KEYS) hits.clear();
    hits.set(k, n);
    if (n > MAX_HITS) return [429, 'Слишком много запросов'];
  }
  return null;
};
