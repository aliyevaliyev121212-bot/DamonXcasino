const test = require('node:test');
const assert = require('node:assert/strict');
const pgFixture = require('./pg-fixture');
const session = require('../kg_session');

test('session: canonical token, UID binding, max TTL, revoke and ban', (t) => {
  const db = pgFixture(t);
  const previous = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'korgram-test-session-secret';
  t.after(() => {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  });

  const now = 1_800_000_000_000;
  const token = session.sign(db, '1001', now);
  assert.equal(session.verify(db, '1001', token, now), true);
  assert.equal(session.verify(db, '1002', token, now), false);
  assert.equal(session.verify(db, '1001', token + '.extra', now), false);
  assert.equal(session.verify(db, '1001', 'not-a-token', now), false);

  const farFuture = session.sign(db, '1001', now + 2 * 24 * 60 * 60 * 1000);
  assert.equal(session.verify(db, '1001', farFuture, now), false);

  session.revoke(db, '1001');
  assert.equal(session.verify(db, '1001', token, now), false);

  const fresh = session.sign(db, '1001', now);
  db.prepare('INSERT INTO kg_bans(user_id) VALUES(?)').run('1001');
  assert.equal(session.verify(db, '1001', fresh, now), false);
});
