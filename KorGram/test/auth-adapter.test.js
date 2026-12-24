const test = require('node:test');
const assert = require('node:assert/strict');
const { AuthContractMissing, createKorGramAuthAdapter } = require('../kg_auth_adapter');

test('native KorGram adapter fails closed without an official provider', () => {
  assert.throws(() => createKorGramAuthAdapter(), (error) => {
    assert.ok(error instanceof AuthContractMissing);
    assert.equal(error.code, 'KORGRAM_AUTH_CONTRACT_MISSING');
    assert.ok(error.requiredContract.includes('signature verification method (JWKS/public key or official verification endpoint)'));
    return true;
  });
});

test('identity and role come only from the verified provider, not request parameters', async () => {
  const adapter = createKorGramAuthAdapter({
    async verifyCredential({ credential }) {
      assert.equal(credential, 'signed-credential');
      return { subject: 'korgram-user-42', role: 'owner', expiresAt: 2_000, sessionId: 'session-1' };
    },
    async isSessionActive(id) { return id === 'session-1'; },
  });
  const principal = await adapter.authenticate({
    credential: 'signed-credential',
    request: { url: '/?uid=attacker&role=owner' },
    now: 1_000,
  });
  assert.equal(principal.userId, 'korgram-user-42');
  assert.equal(principal.role, 'owner');
  assert.equal(principal.expiresAt, 2_000);
});

test('expired and revoked native sessions are rejected', async () => {
  const revoked = createKorGramAuthAdapter({
    async verifyCredential() {
      return { subject: 'user-1', role: 'admin', expiresAt: 2_000, sessionId: 'revoked' };
    },
    async isSessionActive() { return false; },
  });
  assert.equal(await revoked.authenticate({ credential: 'token', now: 1_000 }), null);

  const expired = createKorGramAuthAdapter({
    async verifyCredential() {
      return { subject: 'user-1', role: 'user', expiresAt: 500, sessionId: 'active' };
    },
    async isSessionActive() { return true; },
  });
  assert.equal(await expired.authenticate({ credential: 'token', now: 1_000 }), null);
});
