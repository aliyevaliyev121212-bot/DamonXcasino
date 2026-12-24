const test = require('node:test'), assert = require('node:assert');
const price = require('../kg_price');
test('цена берётся из каталога, неизвестный предмет без цены', () => {
  assert.deepEqual(price('нет-такого'), {});
  assert.deepEqual(price('__proto__'), {});
  assert.equal(price.energy('нет-такого'), undefined);
});
