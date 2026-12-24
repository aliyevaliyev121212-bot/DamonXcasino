const test = require('node:test'), assert = require('node:assert');
const guard = require('../kg_guard');
const req = (method = 'GET') => ({ method, socket: { remoteAddress: 'ip' } });
test('выход из каталога через .. запрещён', () => {
  for (const p of ['/public/../botconfig.json', '/locations/a/../../../database.js', '/public\\..\\x', '/public/..']) assert.equal(guard(req(), p)[0], 400);
  assert.equal(guard(req(), '/public/index.html'), null);
});
test('инвентарь и результат игры от клиента не принимаются', () => {
  for (const p of ['/api/inventory', '/api/games/football/record', '/api/games/memorygame/end']) assert.equal(guard(req('POST'), p)[0], 403);
  assert.equal(guard(req(), '/api/inventory'), null);
});
test('лимит запросов и его сброс', () => {
  let r;
  for (let i = 0; i < 101; i++) r = guard(req(), '/api/x', 1e6);
  assert.equal(r[0], 429);
  // подмена uid не сбрасывает счётчик
  assert.equal(guard({ method: 'GET', socket: { remoteAddress: 'ip' } }, '/api/x', 1e6)[0], 429);
  assert.equal(guard(req(), '/api/x', 1e6 + 10000), null);
});
