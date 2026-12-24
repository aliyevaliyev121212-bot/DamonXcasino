# Перенос данных в PostgreSQL

**Важно:** само приложение пока работает только с SQLite. Этот шаг переносит данные, но не переключает backend. Не выключайте SQLite.

1. Создайте пустую базу PostgreSQL и задайте `DATABASE_URL` в переменных окружения.
2. Остановите backend и бота, сделайте копию `data/game.db` вместе с файлами `-wal` и `-shm`.
3. `npm install pg`
4. `node scripts/sqlite-to-postgres.js копия/game.db`
5. Скрипт выведет число строк по таблицам. Он сверяет их и суммы целых колонок; при расхождении или ошибке откатывает всё.
6. Резервная копия: `pg_dump -Fc "$DATABASE_URL" -f korgram.dump`
7. Восстановление в пустую базу: `pg_restore -d "$DATABASE_URL" --no-owner korgram.dump`

## Что осталось до переключения backend
- Перевести модули на асинхронный `pg` с пулом соединений.
- Переписать SQL: `INSERT OR REPLACE`, `date('now')`, `PRAGMA`, `rowid`, `BEGIN IMMEDIATE`.
- Заменить блокировки SQLite на `SELECT ... FOR UPDATE` и проверить параллельные операции.
