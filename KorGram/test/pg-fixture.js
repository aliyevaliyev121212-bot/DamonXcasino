// Изолированная схема реального PostgreSQL для тестов (вместо in-memory SQLite).
// Каждый тест получает собственную схему, которая удаляется после завершения.
const crypto = require('crypto');
const { PgSyncConnection } = require('../database/pg-sync');

function pgFixture(t, fixtureSql = '') {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Для тестов нужен DATABASE_URL (реальный PostgreSQL)');
  const schema = 'kg_test_' + crypto.randomBytes(6).toString('hex');
  const conn = new PgSyncConnection(url);
  conn.exec(`CREATE SCHEMA ${schema}; SET search_path TO ${schema}, public`);
  if (fixtureSql) conn.exec(fixtureSql);
  if (t && typeof t.after === 'function') {
    t.after(() => {
      try { conn.exec(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); } finally { conn.close(); }
    });
  }
  return conn;
}

module.exports = pgFixture;
