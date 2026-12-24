// Выбор предметов: только свои; остатки чернил и страниц берутся на сервере, не от клиента
module.exports = (cur, want, slotsJson) => {
  let slots = [];
  try { slots = JSON.parse(slotsJson || '[]'); } catch {}
  const find = (id) => id && slots.find((s) => s && (s.id === id || s.itemId === id));
  const selected = {};
  for (const k of ['pen_id', 'book_id', 'ink_id']) {
    const id = want?.[k] ?? null;
    selected[k] = !id || id === cur[k] || find(id) ? id : cur[k] ?? null;
  }
  for (const [k, n, f] of [['book_id', 'book_words', 'currentWords'], ['ink_id', 'ink_remaining', 'wordsRemaining']]) {
    if (selected[k] === (cur[k] ?? null)) { selected[n] = cur[n] || 0; continue; }
    const old = find(cur[k]), next = find(selected[k]);
    if (old) old[f] = cur[n] || 0;
    selected[n] = next?.[f] ?? (f === 'wordsRemaining' ? next?.wordCapacity : 0) ?? 0;
  }
  return { selected, slots: JSON.stringify(slots) };
};
module.exports.apply = (uid, want) => {
  const db = require('./database').db;
  const cur = db.prepare('SELECT * FROM user_selected WHERE telegram_id=?').get(uid) || {};
  const r = module.exports(cur, want, db.prepare('SELECT slots FROM user_inventory WHERE telegram_id=?').get(uid)?.slots);
  db.prepare('UPDATE user_inventory SET slots=? WHERE telegram_id=?').run(r.slots, uid);
  return r.selected;
};
