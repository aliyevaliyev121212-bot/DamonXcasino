// Ежедневный кейс, промокоды, бонус за приглашение, рейтинг, live feed
module.exports = (api, { db, q, once, fail, move }) => {
  db.exec(`CREATE TABLE IF NOT EXISTS kg_promo(code TEXT PRIMARY KEY, amount BIGINT CHECK(amount>0), uses_left BIGINT CHECK(uses_left>=0));
    CREATE TABLE IF NOT EXISTS kg_promo_used(code TEXT, user_id TEXT, PRIMARY KEY(code, user_id))`);
  const setting = (key) => q('SELECT value FROM kg_settings WHERE key=?').get(key)?.value ?? 0;
  const today = () => new Date().toISOString().slice(0, 10);
  const mask = (id, uid) => (id === uid ? 'вы' : '…' + id.slice(-4));

  // Раз в сутки (UTC): дата входит в ключ операции, повтор отклоняется
  api.daily = (uid) => once(uid, `daily:${uid}:${today()}`, () => {
    const c = q('SELECT * FROM kg_cases WHERE id=? AND active=1').get(setting('daily_case')) || fail('Ежедневный кейс не настроен');
    return `Ежедневный кейс: ${api.draw(uid, c, () => {})}`;
  });
  api.promo = (uid, raw) => {
    const code = String(raw || '').trim().toUpperCase(), key = `promo:${code}:${uid}`;
    return once(uid, key, () => {
      const p = q('UPDATE kg_promo SET uses_left=uses_left-1 WHERE code=? AND uses_left>0').run(code).changes ? q('SELECT amount FROM kg_promo WHERE code=?').get(code) : fail('Промокод недействителен');
      q('INSERT INTO kg_promo_used VALUES(?,?)').run(code, uid);
      move(uid, p.amount, `Промокод ${code}`, key);
      return `Промокод принят: +${p.amount} ⭐`;
    });
  };
  // Использует существующее поле users.referred_by; по умолчанию бонус выключен
  api.referral = (uid) => once(uid, `ref:${uid}`, () => {
    const bonus = setting('ref_bonus') || fail('Бонус за приглашение выключен');
    const from = q('SELECT referred_by FROM users WHERE telegram_id=?').get(uid)?.referred_by;
    if (!from || String(from) === uid || !q('SELECT 1 FROM users WHERE telegram_id=?').get(from)) fail('Приглашение не найдено');
    move(uid, bonus, 'Бонус приглашённому', `ref:${uid}`);
    move(String(from), bonus, 'Бонус за приглашение', `ref:${uid}`);
    return `Бонус за приглашение: +${bonus} ⭐`;
  });

  const base = api.state;
  api.state = (uid) => ({ ...base(uid),
    daily: { on: !!setting('daily_case'), used: !!q('SELECT 1 FROM kg_gift_log WHERE op_key=?').get(`daily:${uid}:${today()}`) },
    opens: q("SELECT action,created_at FROM kg_gift_log WHERE user_id=? AND (action LIKE 'Из кейса%' OR action LIKE 'Ежедневный кейс%') ORDER BY id DESC LIMIT 30").all(uid),
    upgrades: q("SELECT action,created_at FROM kg_gift_log WHERE user_id=? AND (action LIKE 'Успех%' OR action LIKE 'Неудача%') ORDER BY id DESC LIMIT 30").all(uid),
    top: q('SELECT i.user_id, COUNT(*) items, SUM(g.price) total FROM kg_items i JOIN kg_gifts g ON g.id=i.gift_id WHERE i.owned IN (1,2) AND i.user_id NOT IN (SELECT user_id FROM kg_bans) GROUP BY i.user_id ORDER BY total DESC LIMIT 10').all().map(r => ({ who: mask(r.user_id, uid), items: Number(r.items), total: Number(r.total) })),
    feed: q("SELECT h.user_id, h.source, h.created_at, g.name FROM kg_item_history h JOIN kg_items i ON i.id=h.item_id JOIN kg_gifts g ON g.id=i.gift_id WHERE h.source LIKE 'Кейс%' OR h.source='Upgrade' ORDER BY h.id DESC LIMIT 20").all().map(r => ({ who: mask(r.user_id, uid), source: r.source, at: r.created_at, name: r.name })),
  });
};
