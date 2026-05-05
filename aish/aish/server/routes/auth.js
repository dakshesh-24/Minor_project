const { rateLimiter } = require('../middleware');
const { getUsersDb } = require('../db');
const { saveUsersDB } = require('../db');
const {
  hashPassword, verifyPassword,
  getUserByEmail, authUser,
  createAuthToken, setAuthCookie, clearAuthCookie
} = require('../auth');

function registerAuthRoutes(app) {
  app.post('/api/auth/signup', rateLimiter, (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!name || !email || !password) return res.status(400).json({ error: 'Name, email, and password are required.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    if (getUserByEmail(email)) return res.status(409).json({ error: 'An account with this email already exists.' });

    try {
      const { salt, hash } = hashPassword(password);
      const usersDb = getUsersDb();
      usersDb.run('INSERT INTO users (name, email, password_hash, salt) VALUES (?, ?, ?, ?)', [name, email, hash, salt]);
      saveUsersDB();

      const user = getUserByEmail(email);
      setAuthCookie(res, createAuthToken(user));
      return res.json({ user: { id: user.id, name: user.name, email: user.email, created_at: user.created_at } });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Signup failed.' });
    }
  });

  app.post('/api/auth/login', rateLimiter, (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

    const user = getUserByEmail(email);
    if (!user || !verifyPassword(password, user.salt, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    setAuthCookie(res, createAuthToken(user));
    return res.json({ user: { id: user.id, name: user.name, email: user.email, created_at: user.created_at } });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearAuthCookie(res);
    return res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = authUser(req);
    if (!user) return res.status(401).json({ user: null });
    return res.json({ user });
  });
}

module.exports = registerAuthRoutes;
