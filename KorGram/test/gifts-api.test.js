const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

// Exercise the HTTP boundary without requiring a PostgreSQL server.
const stub = (path, exports) => {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
};
let verify = () => true;
let bought = 0;
stub('../database', { db: {} });
stub('../kg_session', { verify: (...args) => verify(...args) });
stub('../kg_gifts', { current: {
  state: () => { throw new Error('secret db detail'); },
  buy: () => { bought++; return 'ok'; }
} });
const handler = require('../kg_api');

function call(method, body) {
  return new Promise((resolve) => {
    const req = Object.assign(new EventEmitter(), { method });
    const res = {
      writeHead(code) { this.code = code; },
      end(data) { resolve({ code: this.code, data: JSON.parse(data) }); }
    };
    handler(req, res, { query: { uid: '1', token: 't' } });
    if (method === 'POST') {
      req.emit('data', JSON.stringify(body));
      req.emit('end');
    }
  });
}

test('POST without a string idempotency key is rejected', async () => {
  for (const key of [undefined, 12345678, ['abcdefgh']]) {
    assert.equal((await call('POST', { type: 'buy', id: 1, key })).code, 400);
  }
  assert.equal(bought, 0);
  assert.equal((await call('POST', { type: 'buy', id: 1, key: 'abcdefgh' })).code, 200);
});

test('database/session failures return 503 without internal details', async () => {
  const a = await call('GET');
  verify = () => { throw new Error('secret db detail'); };
  const b = await call('GET');
  for (const result of [a, b]) {
    assert.equal(result.code, 503);
    assert.doesNotMatch(result.data.error, /secret/);
  }
});
