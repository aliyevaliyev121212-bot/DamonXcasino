const crypto = require('crypto');
const TTL = 24 * 3600 * 1000;
const table = (db) => db.exec('CREATE TABLE IF NOT EXISTS kg_sessions(user_id TEXT PRIMARY KEY, ver BIGINT NOT NULL);CREATE TABLE IF NOT EXISTS kg_bans(user_id TEXT PRIMARY KEY)');
const ver = (db, uid) => (table(db), db.prepare('SELECT ver FROM kg_sessions WHERE user_id=?').get(String(uid))?.ver ?? 0);
function secretKey() {
  const s = process.env.SESSION_SECRET || '';
  if (s.length < 16) throw new Error('SESSION_SECRET: нужно минимум 16 символов');
  return s;
}
const mac = (db, uid, exp) => crypto.createHmac('sha256', secretKey()).update(`${uid}.${exp}.${ver(db, uid)}`).digest('hex');
exports.sign = (db, uid, now = Date.now()) => `${now + TTL}.${mac(db, uid, now + TTL)}`;
exports.verify = (db, uid, token, now = Date.now()) => {
  const parts = String(token).split('.');
  if (parts.length !== 2) return false;
  const [exp, sig] = parts;
  if (exp.length !== 13 || [...exp].some(c => c < '0' || c > '9') || !/^[a-f0-9]{64}$/i.test(sig)) return false;
  const expiresAt = Number(exp);
  // Tokens are issued for 24 hours; allow 60 seconds of clock skew, never arbitrary future expiries.
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + TTL + 60_000) return false;
  const a = Buffer.from(sig, 'hex'), b = Buffer.from(mac(db, uid, exp), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b) && !db.prepare('SELECT 1 FROM kg_bans WHERE user_id=?').get(String(uid));
};
exports.revoke = (db, uid) => { table(db); db.prepare('INSERT INTO kg_sessions VALUES(?,1) ON CONFLICT(user_id) DO UPDATE SET ver=kg_sessions.ver+1').run(String(uid)); };
exports.secretKey = secretKey;
