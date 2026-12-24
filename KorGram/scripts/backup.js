// node scripts/backup.js [файл] — копия базы без остановки сервера
const fs = require('fs'), path = require('path');
const out = process.argv[2] || path.join(__dirname, '..', 'backups', `db-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`);
fs.mkdirSync(path.dirname(out), { recursive: true });
require('../database').db.prepare('VACUUM INTO ?').run(out);
console.log(out);
process.exit(0);
