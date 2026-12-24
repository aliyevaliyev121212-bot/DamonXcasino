// Цены и энергия берутся только из серверного каталога
const store = require('./control/store.json');
const find = (o, id) => {
  if (!o || typeof o !== 'object') return;
  if (o.items && Object.hasOwn(o.items, id)) return o.items[id];
  for (const v of Object.values(o)) { const r = find(v, id); if (r) return r; }
};
module.exports = (id) => {
  const p = find(store, id)?.price;
  if (!Number.isSafeInteger(p) || p < 0) return {};
  const fee = Math.ceil(p * 0.02);
  return { itemPrice: p, deliveryFee: fee, totalPrice: p + fee };
};
module.exports.energy = (id) => Object.entries(find(store, id) || {}).find(([k, v]) => /energy/i.test(k) && typeof v === 'number')?.[1];
