const crypto = require('crypto');
const { AUTH_SECRET } = require('./config');
const { getUsersDb } = require('./db');

function parseCookies(req) {
  return String(req.headers.cookie || '').split(';').reduce((cookies, part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return cookies;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
    return cookies;
  }, {});
}

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

function signPayload(payload) {
  return crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
}

function createAuthToken(user) {
  const payload = base64url(JSON.stringify({
    id: user.id,
    email: user.email,
    exp: Date.now() + (7 * 24 * 60 * 60 * 1000)
  }));
  return `${payload}.${signPayload(payload)}`;
}

function verifyAuthToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  const expected = signPayload(payload);
  const sigBuf = Buffer.from(signature || '');
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.id || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, storedHash) {
  const candidate = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHash, 'hex');
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
}

function getUserByEmail(email) {
  const usersDb = getUsersDb();
  const stmt = usersDb.prepare('SELECT id, name, email, password_hash, salt, created_at FROM users WHERE lower(email) = lower(?)');
  stmt.bind([email]);
  const user = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return user;
}

function getUserById(id) {
  const usersDb = getUsersDb();
  const stmt = usersDb.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?');
  stmt.bind([Number(id)]);
  const user = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return user;
}

function authUser(req) {
  const token = parseCookies(req).auth_token;
  const session = verifyAuthToken(token);
  return session ? getUserById(session.id) : null;
}

function setAuthCookie(res, token) {
  res.setHeader('Set-Cookie', `auth_token=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}`);
}

function clearAuthCookie(res) {
  res.setHeader('Set-Cookie', 'auth_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
}

module.exports = {
  parseCookies, createAuthToken, verifyAuthToken,
  hashPassword, verifyPassword,
  getUserByEmail, getUserById, authUser,
  setAuthCookie, clearAuthCookie
};
