# Native KorGram authentication — integration status

**Status: BLOCKED pending the official KorGram authentication contract.**

The current repository contains legacy Telegram identity/session paths. They are not native KorGram authentication and must not be presented as such. No official KorGram SDK/API authentication documentation or verifiable contract was found during this review. Search results for similarly named projects were unrelated Telegram libraries.

## Adapter boundary

`kg_auth_adapter.js` defines a provider-neutral boundary. A future official provider must expose:

- `verifyCredential({ credential, request })`: verify the credential cryptographically against the official issuer/audience and return a verified principal.
- `isSessionActive(sessionId)`: confirm that the authenticated session has not been revoked.

The adapter accepts identity only from that verified principal. It never reads a user ID or role from the request body, query string, or client-controlled headers. It enforces a verified expiry and normalizes roles to `owner` or `user`.

This is an internal adapter contract, **not** a claim about KorGram's actual protocol. The adapter is intentionally not wired into live routes until the official contract is supplied; wiring a guessed protocol would create a false security boundary.

## Exact information still required

1. Official KorGram developer documentation and SDK/package name/version for the target app.
2. Login flow and exact credential transport (header/cookie/callback).
3. Issuer, audience, stable subject/user ID, and signed token/claim format.
4. Official signature verification mechanism (JWKS/public key or verification endpoint).
5. Expiry, issued-at, clock-skew, refresh, logout, and revocation semantics.
6. Trusted role/owner assignment and scopes.
7. Sandbox/test credentials and documented rate limits/retry behavior.

Until then, do not enable public production login, do not trust client-supplied IDs, and do not deploy the app as a native KorGram-integrated service.
