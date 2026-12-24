# KorGram handoff status — 2026-12-24

## Current state

- Repository: `aliyevaliyev121212-bot/DamonXcasino`
- Working branch: `korgram-integration-2026-12-24`
- Latest reviewed branch head: `962253ce64623c679001dd4eb973e0c879df7fc4`
- `main` was not modified by this implementation work.

## Completed in this pass

1. **PostgreSQL generated IDs**
   - Removed implicit sequence/last-insert-ID lookup from `database/pg-sync.js`.
   - Updated admin request creation and trading-position creation to use `INSERT ... RETURNING`.
   - Added a source guard preventing new application dependencies on legacy last-insert-ID behavior.
2. **PostgreSQL backups**
   - Replaced SQLite `VACUUM INTO` backup logic with `pg_dump` custom-format backups.
   - Credentials are passed through libpq environment variables rather than printed or placed in command arguments.
3. **Session hardening**
   - Enforced canonical millisecond expiry format, exact token structure, 64-character hex signatures, a 24-hour maximum lifetime plus 60 seconds of clock skew, timing-safe signature comparison, revocation, and ban checks.
4. **HTTP/security**
   - Added method validation and bounded request bodies to gifts/tournament endpoints.
   - Protected the legacy domain-switch endpoint with an owner session and removed its unauthenticated public button.
   - Made ngrok opt-in with `ENABLE_NGROK=1`.
5. **KorGram / legacy separation**
   - Telegram bot startup is opt-in with `ENABLE_TELEGRAM_BOT=1`; it is not loaded by default.
   - The gifts HTTP API is initialized in bot-disabled mode.
   - Legacy coin-based systems and their APIs are disabled by default; optional legacy testing requires `ENABLE_LEGACY_COIN_GAMES=1`.
   - Updated package metadata and deployment documentation to stop presenting the target as a Telegram Mini App.
6. **Native auth boundary**
   - Added `kg_auth_adapter.js` and `KORGRAM_AUTH_INTEGRATION.md`.
   - Adapter fails closed without a provider, takes identity only from a verified principal, and checks expiry and session revocation.
   - It is deliberately **not wired into live routes** until the official KorGram contract is available.

## Verified CI

- PostgreSQL test run: [51601842361](https://github.com/aliyevaliyev121212-bot/DamonXcasino/actions/runs/51601842361) — **33 passed, 0 failed**.
- JavaScript syntax validation: [51601842359](https://github.com/aliyevaliyev121212-bot/DamonXcasino/actions/runs/51601842359) — success; checks all JavaScript files.
- Handoff package: [51601842434](https://github.com/aliyevaliyev121212-bot/DamonXcasino/actions/runs/51601842434) — success.
- Artifact: `KorGram-handoff-2026-12-24` (about 4.23 MB; available in the package workflow run's Artifacts section).

These are CI checks against PostgreSQL 16 and syntax checks. They are not a native KorGram end-to-end test and do not mean the application is production-ready.

## Blocking work

1. **Official KorGram authentication contract is missing.** Need the official SDK/package, login/callback flow, credential format, issuer/audience, signature/JWKS verification, subject/user ID, expiry/refresh/revocation behavior, trusted roles, and sandbox credentials.
2. The existing UI and several modules still carry Telegram-era assumptions and identifiers.
3. Legacy `user_coins` features remain in the source. They are gated off; they have not yet been migrated to the KorGram Stars ledger.
4. No full KorGram-native UI/login integration or end-to-end test has been completed.
5. No deployment was performed. The Neon database remains intentionally empty until the final schema/auth contract is agreed.

## Next safe steps

1. Obtain the official KorGram auth documentation or SDK example; do not invent its protocol.
2. Implement the provider behind `kg_auth_adapter.js` and wire it to the HTTP routes.
3. Replace Telegram-era user identity and migrate all supported game, inventory, case, upgrade, and tournament operations to one server-side KorGram Stars ledger.
4. Add KorGram-native UI and run authenticated end-to-end tests.
5. Only then review a free test deployment. No real payments, TON, withdrawals, or external transfers.
