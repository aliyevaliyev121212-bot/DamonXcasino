// npm run import:gifts — из снимка control/regular-gifts.json, интернет не нужен.
// Метаданные: Gift Club dataset, CC BY 4.0. Картинки: denzyve/cdn-telegram-gifts (права на арт у Telegram).
const fs = require('fs'), path = require('path');
const CDN = 'https://denzyve.github.io/cdn-telegram-gifts/';
const site = (process.env.FRONTEND_URL || '').replace(/\/+$/, '');
const db = require('../database').db;
require('../kg_gifts')({ onText() {}, on() {} }, db);
let added = 0;
for (const r of require('../control/regular-gifts.json')) {
  const id = String(r.id), price = Number(r.stars);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(price) || price < 1) continue;
  const file = `assets/png/gift_${id}.png`;
  const image = site && fs.existsSync(path.join(__dirname, '..', 'public', file)) ? `${site}/public/${file}` : CDN + file;
  if (db.prepare('SELECT 1 FROM kg_gifts WHERE ext_id=?').get(id)) db.prepare('UPDATE kg_gifts SET image=? WHERE ext_id=? AND image=?').run(image, id, CDN + file);
  else added += Number(db.prepare("INSERT INTO kg_gifts(name,rarity,price,stock,image,ext_id) VALUES(?,'regular',?,100,?,?)").run(String(r.name || `Gift ${id}`), price, image, id).changes);
}
console.log(`Добавлено: ${added}`);
process.exit(0);
