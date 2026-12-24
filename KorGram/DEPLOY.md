# Deployment — KorGram port

<badge>НЕ ГОТОВ К ПУБЛИЧНОМУ ДЕПЛОЮ</badge>

Этот каталог пока содержит legacy StoryVibe/Telegram-модули и незавершённую адаптацию под KorGram. **Не подключай публичный домен и не выкатывай приложение реальным пользователям.** Native KorGram authentication ещё не реализована: официальный SDK/API контракт не найден. См. [KORGRAM_AUTH_INTEGRATION.md](./KORGRAM_AUTH_INTEGRATION.md).

## Текущий технический режим

- Runtime: Node.js 22.5+.
- Database: PostgreSQL; используется `DATABASE_URL`. SQLite/DB_PATH не являются целевой конфигурацией этого порта.
- Секрет сессий: `SESSION_SECRET` (случайная строка не короче 32 символов).
- Владелец: `OWNER_ID` (стабильный ID владельца, заданный сервером).
- Telegram bot: выключен по умолчанию. `ENABLE_TELEGRAM_BOT=1` включает только legacy-совместимость; это не KorGram auth.
- Legacy coin-игры и их API выключены по умолчанию. `ENABLE_LEGACY_COIN_GAMES=1` разрешает их только для изолированного тестирования; эти coins не являются KorGram Stars.
- Публичный ngrok выключен по умолчанию. `ENABLE_NGROK=1` — только явное временное включение, не production deployment.
- Реальные платежи, TON, выводы и внешние переводы не включать.

## Проверки перед любым будущим тестовым запуском

Из каталога `KorGram/`:

```bash
npm ci
npm test
```

Тесты запускаются на реальном PostgreSQL в GitHub Actions. Перед локальным запуском нужны `DATABASE_URL`, `SESSION_SECRET` и `OWNER_ID`. Не публикуй connection string или секреты в GitHub.

## Резервная копия PostgreSQL

```bash
node scripts/backup.js
```

Скрипт использует установленный системный `pg_dump` и `DATABASE_URL`, создаёт custom-format dump с расширением `.dump`. Для восстановления используется совместимая версия `pg_restore`; перед восстановлением проверь целевую базу и сделай отдельную копию.

## Что блокирует публичный запуск

1. Получить официальный KorGram SDK/API auth contract и подключить его через `kg_auth_adapter.js`.
2. Заменить legacy Telegram ID / user model на подтверждённую KorGram identity.
3. Перевести все доступные игры, торговлю, турниры и инвентарь с legacy `user_coins` на единый серверный ledger KorGram Stars.
4. Закрыть оставшиеся legacy endpoints и проверить RBAC, идемпотентность, rate limits, session expiry/revocation и все денежные операции.
5. Выполнить end-to-end smoke tests на тестовой KorGram-среде.
6. Только после этого отдельно согласовать бесплатный тестовый deployment; production и реальные платежи сейчас не разрешены.
