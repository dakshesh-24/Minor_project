const express = require('express');
const path = require('path');

const { PORT } = require('./server/config');
const { initDB, initUsersDB } = require('./server/db');

// ── Express App ─────────────────────────────────────────────────────────────
const app = express();

app.use(express.json());
app.use('/styles', express.static(path.join(__dirname, 'public', 'styles')));
app.use('/js', express.static(path.join(__dirname, 'public', 'js')));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// ── Routes ──────────────────────────────────────────────────────────────────
require('./server/routes/pages')(app);
require('./server/routes/auth')(app);
require('./server/routes/api')(app);

// ── Start ───────────────────────────────────────────────────────────────────
(async () => {
  await initDB();
  await initUsersDB();
})().then(() => {
  app.listen(PORT, () => { console.log(`\n  Website is live at  http://localhost:${PORT}\n`); });
}).catch((err) => {
  console.error('Failed to init DB:', err);
  process.exit(1);
});
