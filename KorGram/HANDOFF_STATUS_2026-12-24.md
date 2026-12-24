# KorGram handoff status — 2026-12-24

## Current state

- Repository: `aliyevaliyev121212-bot/DamonXcasino`
- Working branch: `korgram-integration-2026-12-24`
- Latest reviewed branch head: `931ec5bc5930fdddeab3cead723f6daa2fae6272`
- `main` was not modified. Continue all work on the dedicated branch.

## Completed

1. **PostgreSQL data access**
   - Replaced implicit sequence/last-insert-ID lookup with explicit `INSERT ... RETURNING` where generated IDs are needed.
   - Added PostgreSQL backup support using `pg_dump`, with credentials passed through libpq environment variables.
2. **Session and HTTP security**
   - Enforced canonical session expiry, token structure, signature length, bounded lifetime and clock skew, timing-safe signature comparison, revocation, and ban checks.
   - Added method validation and bounded request bodies to gifts/tournament endpoints.
   - Protected the legacy domain-switch endpoint with an owner session and removed its unauthenticated public button.
   - Made ngrok opt-in with `ENABLE_NGROK=1`.
3. **Legacy separation**
   - Telegram bot startup is opt-in with `ENABLE_TELEGRAM_BOT=1`.
   - Legacy coin-based systems and their APIs are disabled by default; optional legacy testing requires `ENABLE_LEGACY_COIN_GAMES=1`.
   - Deployment docs no longer present this as a Telegram Mini App.
4. **Native auth boundary**
   - Added `kg_auth_adapter.js` and `KORGRAM_AUTH_INTEGRATION.md`.
   - Adapter fails closed without a provider and accepts identity only from a verified principal.
   - It is deliberately not wired into live routes until the official KorGram contract is available.

## Verified CI at branch head 931ec5b

- PostgreSQL 16 test run [#40](https://github.com/aliyevaliyev121212-bot/DamonXcasino/actions/runs/51603102720): **33 passed, 0 failed**.
- JavaScript syntax validation [#26](https://github.com/aliyevaliyev121212-bot/DamonXcasino/actions/runs/51603102861): success.
- Handoff ZIP packaging [#35](https://github.com/aliyevaliyev121212-bot/DamonXcasino/actions/runs/51603102747): success.
- The real PostgreSQL test suite was run in GitHub Actions with PostgreSQL 16; it was not merely a SQLite substitute.

These checks do not prove native KorGram login, browser UI behavior, or production readiness.

## Deployment state

A separate free Render test service exists: `korgram-demo-test` (`https://korgram-demo-test.onrender.com`). Its Node 22 build succeeded, but the service is not healthy because `DATABASE_URL` is not configured. The Render test PostgreSQL instance exists and is available, but its connection string must be added securely as a Render secret. No database credential is committed here.

## Blocking work

1. **Official KorGram authentication contract is missing.** Required: official SDK/package, login/callback flow, credential transport, issuer/audience, signature/JWKS verification, stable subject ID, expiry/refresh/revocation behavior, trusted roles, and sandbox credentials.
2. UI and modules still contain Telegram-era assumptions and identifiers.
3. Legacy `user_coins` features remain in source and are gated off; they have not been migrated to a KorGram Stars ledger.
4. No full KorGram-native UI/login integration or authenticated end-to-end test exists.
5. Render deployment is blocked by missing `DATABASE_URL` and by the unfinished native auth contract.

## Next safe steps

1. Obtain official KorGram auth documentation or a verified SDK example; do not invent its protocol.
2. Implement the provider behind `kg_auth_adapter.js` and wire it to the HTTP routes.
3. Replace Telegram-era identity and migrate supported games, inventory, cases, upgrades, and tournaments to one server-side demo Stars ledger.
4. Add KorGram-native UI and authenticated end-to-end tests.
5. Only then perform a free test deployment. No real payments, TON, withdrawals, or external transfers.
