const { authUser } = require('./auth');

// ── Rate Limiter ────────────────────────────────────────────────────────────
const rateLimitMap = new Map();

function rateLimiter(req, res, next) {
  const ip = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxReqs = 10;

  if (!rateLimitMap.has(ip)) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + windowMs });
  } else {
    const data = rateLimitMap.get(ip);
    if (now > data.resetTime) {
      data.count = 1;
      data.resetTime = now + windowMs;
    } else {
      data.count++;
      if (data.count > maxReqs) {
        return res.status(429).json({ error: 'Too many requests. Please slow down and try again in a minute.' });
      }
    }
  }
  next();
}

// Clean up map every 5 mins
setInterval(() => {
  const now = Date.now();
  for (const [ip, data] of rateLimitMap.entries()) {
    if (now > data.resetTime) rateLimitMap.delete(ip);
  }
}, 5 * 60 * 1000);

// ── Auth Guards ─────────────────────────────────────────────────────────────
function requirePageAuth(req, res, next) {
  const user = authUser(req);
  if (!user) {
    const returnTo = encodeURIComponent(req.originalUrl);
    return res.redirect(`/login?redirect=${returnTo}`);
  }
  next();
}

function requireApiAuth(req, res, next) {
  const user = authUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required. Please log in.' });
  next();
}

module.exports = { rateLimiter, requirePageAuth, requireApiAuth };
