// Токены доступа к платным локациям: HMAC + запись в БД + привязка к uid/локации/сроку.
const crypto = require('crypto');
const session = require('./kg_session');
const TTL = 24 * 3600 * 1000;

function init(db) {
  db.exec('CREATE TABLE IF NOT EXISTS kg_loc_tokens(token TEXT PRIMARY KEY, uid TEXT NOT NULL, location TEXT NOT NULL, exp BIGINT NOT NULL)');
}

function issue(db, uid, location) {
  init(db);
  const u = String(uid), loc = String(location), exp = Date.now() + TTL;
  const token = crypto.createHmac('sha256', session.secretKey())
    .update(`loc:${u}:${loc}:${exp}`).digest('hex');
  db.prepare('DELETE FROM kg_loc_tokens WHERE exp < ?').run(Date.now());
  db.prepare('INSERT INTO kg_loc_tokens(token,uid,location,exp) VALUES(?,?,?,?) ON CONFLICT(token) DO UPDATE SET exp=EXCLUDED.exp')
    .run(token, u, loc, exp);
  return token;
}

function verify(db, uid, location, token) {
  if (!token || typeof token !== 'string') return false;
  init(db);
  const u = String(uid), loc = String(location);
  const row = db.prepare('SELECT exp FROM kg_loc_tokens WHERE token=? AND uid=? AND location=?').get(token, u, loc);
  if (!row || !(row.exp > Date.now())) return false;
  const expected = crypto.createHmac('sha256', session.secretKey())
    .update(`loc:${u}:${loc}:${row.exp}`).digest('hex');
  return expected.length === token.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}

function revoke(db, uid) {
  init(db);
  db.prepare('DELETE FROM kg_loc_tokens WHERE uid=?').run(String(uid));
}

module.exports = { issue, verify, revoke };
