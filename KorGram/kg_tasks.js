// Награды заданий, изменённые владельцем, поверх control/tasks.json
const list = (cfg) => ['socialTasks', 'gamesTasks', 'casinoTasks'].flatMap((c) => Object.values(cfg?.[c] || {}));
const apply = (cfg, db) => {
  try {
    db ||= require('./database').db;
    for (const t of list(cfg)) { const o = db.prepare('SELECT value FROM kg_settings WHERE key=?').get(`task:${t.taskId}`); if (o) t.coins = o.value; }
  } catch {}
  return cfg;
};
module.exports = { list, apply, read: () => require('./control/tasks.json') };
