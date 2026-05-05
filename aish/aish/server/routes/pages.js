const path = require('path');
const { requirePageAuth } = require('../middleware');

const PAGES_DIR = path.join(__dirname, '..', '..', 'public', 'pages');

function registerPageRoutes(app) {
  // ── Public pages ────────────────────────────────────────────────────────
  app.get('/', (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'landing.html'));
  });

  app.get('/login', (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'login.html'));
  });

  app.get('/signup', (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'signup.html'));
  });

  app.get('/support', (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'support.html'));
  });

  // ── Protected pages (require login) ─────────────────────────────────────
  app.get('/analyzer', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'index.html'));
  });

  app.get('/history-page', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'history.html'));
  });

  app.get('/performance-metrics', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'performance.html'));
  });

  app.get('/broken-links', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'broken-links.html'));
  });

  app.get('/whois-lookup', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'whois.html'));
  });

  app.get('/keyword-density', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'keyword-density.html'));
  });

  app.get('/crawl-files', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'crawl-files.html'));
  });

  app.get('/account', requirePageAuth, (_req, res) => {
    return res.sendFile(path.join(PAGES_DIR, 'account.html'));
  });
}

module.exports = registerPageRoutes;
