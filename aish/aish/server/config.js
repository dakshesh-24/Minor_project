const path = require('path');

const PORT = process.env.PORT || 3000;
const AUTH_SECRET = process.env.AUTH_SECRET || 'seo-analyzer-dev-secret-change-me';

const DB_DIR = path.join(__dirname, '..', 'database');
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'seo.db');
const USERS_DB_PATH = process.env.USERS_DB_PATH || path.join(DB_DIR, 'users.db');

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64; rv:126.0) Gecko/20100101 Firefox/126.0',
];

module.exports = { PORT, AUTH_SECRET, DB_DIR, DB_PATH, USERS_DB_PATH, USER_AGENTS };
