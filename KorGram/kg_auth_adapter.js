// Provider-neutral boundary for future native KorGram authentication.
// This file deliberately does not implement or guess KorGram's wire protocol.
class AuthContractMissing extends Error {
  constructor() {
    super('Native KorGram authentication is not configured: official SDK/API auth contract is required');
    this.name = 'AuthContractMissing';
    this.code = 'KORGRAM_AUTH_CONTRACT_MISSING';
    this.requiredContract = [
      'official SDK/package and supported app platforms',
      'credential transport and login/callback flow',
      'issuer, audience, stable subject/user ID and signed claim format',
      'signature verification method (JWKS/public key or official verification endpoint)',
      'expiry/issued-at rules, clock-skew allowance and refresh behavior',
      'session identifier and revocation/logout verification',
      'trusted role/owner assignment rules and scopes',
      'sandbox/test credentials and rate-limit/retry policy',
    ];
  }
}

function createKorGramAuthAdapter(provider) {
  if (!provider || typeof provider.verifyCredential !== 'function' ||
      typeof provider.isSessionActive !== 'function') {
    throw new AuthContractMissing();
  }

  return Object.freeze({
    async authenticate({ credential, request, now = Date.now() } = {}) {
      if (typeof credential !== 'string' || !credential) return null;
      // The provider verifies signatures/issuer/audience. Never accept a user ID from request data.
      const principal = await provider.verifyCredential({ credential, request });
      if (!principal || typeof principal.subject !== 'string' || !principal.subject ||
          !Number.isSafeInteger(principal.expiresAt) || principal.expiresAt <= now ||
          typeof principal.sessionId !== 'string' || !principal.sessionId) return null;
      if (!(await provider.isSessionActive(principal.sessionId))) return null;
      return Object.freeze({
        userId: principal.subject,
        role: principal.role === 'owner' ? 'owner' : 'user',
        expiresAt: principal.expiresAt,
        sessionId: principal.sessionId,
      });
    },
  });
}

module.exports = { AuthContractMissing, createKorGramAuthAdapter };
