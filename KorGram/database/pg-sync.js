// Единый рабочий слой доступа к PostgreSQL (синхронный драйвер libpq / PQexecParams).
// Предоставляет API, совместимый с используемым в проекте слоем БД:
//   db.prepare(sql).get(...params) / .all(...params) / .run(...params), db.exec(sql), db.transaction(fn)
// Все рабочие маршруты приложения используют только этот слой; SQLite не используется.

const PQ = require('libpq');

const INT_OIDS = new Set([20, 21, 23, 26]);           // int8, int2, int4, oid
const FLOAT_OIDS = new Set([700, 701, 1700]);         // float4, float8, numeric
const DATE_OIDS = new Set([1082, 1114, 1184]);        // date, timestamp, timestamptz
const JSON_OIDS = new Set([114, 3802]);               // json, jsonb
const OK_STATUS = new Set(['PGRES_TUPLES_OK', 'PGRES_COMMAND_OK', 'PGRES_EMPTY_QUERY']);

// Замена «?» на «$1, $2, ...» с учётом кавычек, комментариев и dollar-quoted строк.
function toPg(sql) {
  let out = '', i = 0, n = 0, len = sql.length;
  const quote = (ch) => {
    out += ch; i++;
    while (i < len) {
      if (sql[i] === '\\' && ch === "'") { out += sql[i] + sql[i + 1]; i += 2; continue; }
      if (sql[i] === ch) {
        if (sql[i + 1] === ch) { out += ch + ch; i += 2; continue; }
        out += ch; i++; return;
      }
      out += sql[i++];
    }
  };
  while (i < len) {
    const c = sql[i], next = sql[i + 1];
    if (c === "'" || c === '"') { quote(c); continue; }
    if (c === '-' && next === '-') {
      const end = sql.indexOf('\n', i);
      if (end < 0) { out += sql.slice(i); break; }
      out += sql.slice(i, end + 1); i = end + 1; continue;
    }
    if (c === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2);
      if (end < 0) { out += sql.slice(i); break; }
      out += sql.slice(i, end + 2); i = end + 2; continue;
    }
    if (c === '$' && /[A-Za-z_0-9]*\$/.test(sql.slice(i))) {
      const m = /^\$[A-Za-z_0-9]*\$/.exec(sql.slice(i));
      if (m) {
        const end = sql.indexOf(m[0], i + m[0].length);
        if (end >= 0) { out += sql.slice(i, end + m[0].length); i = end + m[0].length; continue; }
      }
    }
    if (c === '?') { out += '$' + (++n); i++; continue; }
    out += c; i++;
  }
  // INSERT OR IGNORE -> стандартный PostgreSQL ON CONFLICT DO NOTHING
  if (/^\s*INSERT\s+OR\s+IGNORE\b/i.test(out)) {
    out = out.replace(/^\s*INSERT\s+OR\s+IGNORE\b/i, 'INSERT');
    if (!/\bON\s+CONFLICT\b/i.test(out)) {
      out = out.trimEnd().replace(/;\s*$/, '').trimEnd() + ' ON CONFLICT DO NOTHING';
    }
  }
  return out;
}

function encodeParam(v) {
  if (v === undefined || v === null) return null;
  if (v instanceof Buffer) return '\\x' + v.toString('hex');
  if (typeof v === 'bigint') return String(v);
  if (typeof v === 'boolean') return v ? 't' : 'f';
  if (typeof v === 'number' || typeof v === 'string') return String(v);
  return JSON.stringify(v);
}

function decode(raw, oid, isNull) {
  if (isNull || raw === null) return null;
  if (INT_OIDS.has(oid) || FLOAT_OIDS.has(oid)) {
    const n = Number(raw);
    return Number.isFinite(n) && Number.isSafeInteger(n) ? n : (INT_OIDS.has(oid) ? raw : n);
  }
  if (oid === 16) return raw === 't' || raw === 'true';
  if (DATE_OIDS.has(oid)) {
    // Приводим к формату SQLite «YYYY-MM-DD HH24:MI:SS» в UTC для совместимости quorum-логики
    const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(raw);
    return m ? `${m[1]} ${m[2]}` : raw.slice(0, 10);
  }
  if (JSON_OIDS.has(oid)) { try { return JSON.parse(raw); } catch { return raw; } }
  if (oid === 17) return Buffer.from(String(raw).replace(/^\\x/, ''), 'hex');
  return raw;
}

class PgSyncConnection {
  constructor(connectionString) {
    if (!connectionString) throw new Error('Не задан DATABASE_URL (PostgreSQL обязателен)');
    this.connectionString = connectionString;
    this.pq = new PQ();
    this.pq.connectSync(connectionString);
    this.pq.exec("SET TIME ZONE 'UTC'; SET client_min_messages = warning");
    this.depth = 0;
    this.closed = false;
  }

  _exec(sql) {
    if (this.closed) throw new Error('PostgreSQL-соединение закрыто');
    this.pq.exec(sql);
    if (!OK_STATUS.has(this.pq.resultStatus())) {
      const e = new Error(this.pq.resultErrorMessage().trim());
      e.code = this.pq.resultErrorFields()?.sqlState;
      throw e;
    }
    return this.pq;
  }

  _params(sql, params) {
    const p = toPg(sql);
    const flat = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
    const expected = (p.match(/\$\d+/g) || []).reduce((m, x) => Math.max(m, Number(x.slice(1))), 0);
    if (expected !== flat.length) {
      throw new Error(`Несовпадение числа параметров SQL (${expected}) и аргументов (${flat.length}): ${sql.slice(0, 120)}`);
    }
    return { p, flat: flat.map(encodeParam) };
  }

  _read() {
    const pq = this.pq, out = [], n = pq.ntuples(), f = pq.nfields();
    const names = [], oids = [];
    for (let j = 0; j < f; j++) { names.push(pq.fname(j)); oids.push(pq.ftype(j)); }
    for (let i = 0; i < n; i++) {
      const row = {};
      for (let j = 0; j < f; j++) row[names[j]] = decode(pq.getvalue(i, j), oids[j], pq.getisnull(i, j));
      out.push(row);
    }
    return out;
  }

  prepare(sql) {
    const conn = this;
    return {
      all(...params) {
        const { p, flat } = conn._params(sql, params);
        conn.pq.execParams(p, flat);
        if (!OK_STATUS.has(conn.pq.resultStatus())) {
          const e = new Error(conn.pq.resultErrorMessage().trim());
          e.code = conn.pq.resultErrorFields()?.sqlState;
          throw e;
        }
        return conn._read();
      },
      get(...params) { return this.all(...params)[0]; },
      run(...params) {
        const { p, flat } = conn._params(sql, params);
        conn.pq.execParams(p, flat);
        if (!OK_STATUS.has(conn.pq.resultStatus())) {
          const e = new Error(conn.pq.resultErrorMessage().trim());
          e.code = conn.pq.resultErrorFields()?.sqlState;
          throw e;
        }
        const changes = Number(conn.pq.cmdTuples()) || 0;
        let lastInsertRowid;
        if (/^\s*INSERT\b/i.test(sql)) {
          // lastval() может не существовать у таблиц без identity; изолируем через SAVEPOINT,
          // чтобы ошибка не прервала внешнюю транзакцию PostgreSQL.
          const sp = conn.depth > 0;
          if (sp) conn.pq.exec('SAVEPOINT kg_lastval');
          conn.pq.exec('SELECT lastval()');
          if (conn.pq.resultStatus() === 'PGRES_TUPLES_OK' && conn.pq.ntuples()) {
            lastInsertRowid = Number(conn.pq.getvalue(0, 0));
            if (sp) conn.pq.exec('RELEASE SAVEPOINT kg_lastval');
          } else {
            if (sp) conn.pq.exec('ROLLBACK TO SAVEPOINT kg_lastval; RELEASE SAVEPOINT kg_lastval');
          }
        }
        return { changes, lastInsertRowid };
      },
    };
  }

  exec(sql) { return this._exec(sql); }

  // Транзакция с поддержкой вложенности через SAVEPOINT.
  transaction(fn) {
    const sp = `kg_sp_${this.depth}`;
    this._exec(this.depth ? `SAVEPOINT ${sp}` : 'BEGIN');
    this.depth++;
    try {
      const res = fn();
      this._exec(this.depth > 1 ? `RELEASE SAVEPOINT ${sp}` : 'COMMIT');
      this.depth--;
      return res;
    } catch (e) {
      this._exec(this.depth > 1 ? `ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}` : 'ROLLBACK');
      this.depth--;
      throw e;
    }
  }

  close() {
    if (!this.closed) { this.closed = true; this.pq.finish(); }
  }
}

let singleton = null;
function connect(connectionString = process.env.DATABASE_URL) {
  if (!singleton || singleton.closed) singleton = new PgSyncConnection(connectionString);
  return singleton;
}
function close() { if (singleton) { singleton.close(); singleton = null; } }

module.exports = { PgSyncConnection, connect, close, toPg, encodeParam, decode };
