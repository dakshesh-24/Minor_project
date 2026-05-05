const fs = require('fs');
const initSqlJs = require('sql.js');
const { DB_DIR, DB_PATH, USERS_DB_PATH } = require('./config');

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

let db;
let usersDb;
let SQLRuntime;

async function initDB() {
  const SQL = SQLRuntime || await initSqlJs();
  SQLRuntime = SQL;
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }
  db.run(`
    CREATE TABLE IF NOT EXISTS scans (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      url           TEXT    NOT NULL,
      score         INTEGER NOT NULL,
      title         TEXT,
      meta_description TEXT,
      word_count    INTEGER,
      issues        TEXT,
      full_result   TEXT,
      created_at    TEXT DEFAULT (datetime('now'))
    )
  `);

  try { db.run('ALTER TABLE scans ADD COLUMN full_result TEXT'); } catch { }
  saveDB();
}

async function initUsersDB() {
  const SQL = SQLRuntime || await initSqlJs();
  SQLRuntime = SQL;
  if (fs.existsSync(USERS_DB_PATH)) {
    const buf = fs.readFileSync(USERS_DB_PATH);
    usersDb = new SQL.Database(buf);
  } else {
    usersDb = new SQL.Database();
  }

  usersDb.run(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      email         TEXT    NOT NULL UNIQUE,
      password_hash TEXT    NOT NULL,
      salt          TEXT    NOT NULL,
      created_at    TEXT DEFAULT (datetime('now'))
    )
  `);
  saveUsersDB();
}

function saveDB() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function saveUsersDB() {
  const data = usersDb.export();
  fs.writeFileSync(USERS_DB_PATH, Buffer.from(data));
}

function getDb() { return db; }
function getUsersDb() { return usersDb; }

module.exports = { initDB, initUsersDB, saveDB, saveUsersDB, getDb, getUsersDb };
