// node scripts/backup.js [файл.dump] — PostgreSQL custom-format backup via pg_dump
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Не задан DATABASE_URL');
  process.exitCode = 1;
} else {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new Error('Unsupported database URL scheme');
    if (!parsed.hostname || !parsed.pathname.slice(1)) throw new Error('DATABASE_URL must include host and database name');
  } catch {
    console.error('DATABASE_URL должен быть корректным PostgreSQL URL');
    process.exitCode = 1;
  }

  if (parsed) {
    const out = process.argv[2] || path.join(__dirname, '..', 'backups', `db-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
    fs.mkdirSync(path.dirname(out), { recursive: true });

    // Pass credentials through libpq environment variables, not command-line arguments.
    const env = { ...process.env,
      PGHOST: parsed.hostname,
      PGPORT: parsed.port || '5432',
      PGUSER: decodeURIComponent(parsed.username),
      PGPASSWORD: decodeURIComponent(parsed.password),
      PGDATABASE: decodeURIComponent(parsed.pathname.slice(1)),
    };
    const sslmode = parsed.searchParams.get('sslmode');
    if (sslmode) env.PGSSLMODE = sslmode;
    const sslrootcert = parsed.searchParams.get('sslrootcert');
    if (sslrootcert) env.PGSSLROOTCERT = sslrootcert;

    const result = spawnSync('pg_dump', ['--format=custom', '--no-owner', '--no-acl', '--file', out], {
      env, stdio: 'inherit',
    });
    if (result.error || result.status !== 0) {
      try { fs.rmSync(out, { force: true }); } catch {}
      console.error(result.error ? `Не удалось запустить pg_dump: ${result.error.message}` : `pg_dump завершился с кодом ${result.status}`);
      process.exitCode = 1;
    } else {
      const stat = fs.statSync(out);
      if (!stat.size) {
        fs.rmSync(out, { force: true });
        console.error('pg_dump создал пустой файл');
        process.exitCode = 1;
      } else {
        console.log(`Резервная копия создана: ${out} (${stat.size} bytes)`);
      }
    }
  }
}
