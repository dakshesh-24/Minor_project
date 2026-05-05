# SEO Website Analyzer

A full-stack SEO audit tool built with **Node.js**, **Express**, **Cheerio**, and **Puppeteer**. Enter any URL and get an instant 100-point SEO score with 12+ professional checks, keyword density analysis, AI insights, and exportable PDF reports.

---

## Features

| Tool | Description |
|------|-------------|
| **SEO Analyzer** | Full on-page audit — title, meta, headings, images, links, technical, content, readability |
| **Performance Metrics** | Response time, page size, compression, caching headers, script/stylesheet counts |
| **Broken Links** | Crawl up to 100 links and detect broken, redirected, or timed-out responses |
| **Whois Lookup** | RDAP registration data + A, NS, MX, TXT DNS records |
| **Keyword Density** | Top keyword extraction, target keyword placement checks, readability grade |
| **Robots & Sitemap** | Analyze robots.txt rules, sitemap directives, URL counts, and crawl warnings |
| **Scan History** | Persistent SQLite scan archive with full report recall |
| **PDF Export** | One-page professional audit summary via Puppeteer |
| **Competitor Compare** | Side-by-side SEO score comparison of two URLs |

### Additional Highlights

- **Puppeteer fallback** — automatically switches to a headless browser if the target site blocks standard requests
- **Page screenshots** — captured during Puppeteer crawls for visual preview
- **Dark/light themes** — system-aware with manual toggle
- **Auth system** — signup, login, and session management with hashed passwords and JWT-like tokens
- **Rate limiting** — 10 requests per minute per IP

---

## Tech Stack

- **Runtime:** Node.js
- **Server:** Express
- **HTML Parser:** Cheerio
- **Headless Browser:** Puppeteer
- **Database:** SQLite via sql.js (pure JS, no native deps)
- **Auth:** scrypt password hashing + HMAC-SHA256 signed tokens
- **Frontend:** Vanilla HTML/CSS/JS with Inter font

---

## Project Structure

```
seo-website-analyzer/
├── server.js                 # Entry point (30 lines)
├── package.json
├── .gitignore
│
├── server/                   # Backend modules
│   ├── config.js             # Port, secrets, constants
│   ├── db.js                 # SQLite init & persistence
│   ├── auth.js               # Tokens, passwords, cookies, user lookups
│   ├── middleware.js          # Rate limiter + auth guards
│   ├── fetch.js              # HTTP fetch + Puppeteer fallback
│   ├── parsers.js            # Robots.txt, sitemap, domain utils
│   ├── analyzer.js           # SEO analysis engine (12+ checks)
│   └── routes/
│       ├── pages.js           # HTML page serving (public + protected)
│       ├── auth.js            # /api/auth/* endpoints
│       └── api.js             # Tool APIs, history, PDF export
│
├── public/                   # Frontend assets
│   ├── pages/                # HTML pages
│   │   ├── landing.html       # Public landing page
│   │   ├── login.html         # Public login
│   │   ├── signup.html        # Public signup
│   │   ├── support.html       # Public FAQ & support
│   │   ├── index.html         # Analyzer dashboard (auth required)
│   │   ├── performance.html   # Performance tool (auth required)
│   │   ├── broken-links.html  # Broken links tool (auth required)
│   │   ├── whois.html         # Whois lookup (auth required)
│   │   ├── keyword-density.html # Keyword density (auth required)
│   │   ├── crawl-files.html   # Robots/sitemap (auth required)
│   │   ├── history.html       # Scan history (auth required)
│   │   └── account.html       # User account (auth required)
│   ├── styles/
│   │   └── style.css          # Global stylesheet
│   └── js/
│       ├── script.js          # Main analyzer UI logic
│       ├── tools.js           # Tool page form handlers
│       ├── auth.js            # Login/signup form logic
│       ├── auth-guard.js      # Client-side auth redirect
│       ├── nav-menu.js        # Navigation sync
│       └── history.js         # History page logic
│
└── database/                 # SQLite files (auto-created, gitignored)
    ├── seo.db
    └── users.db
```

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later

### Install

```bash
git clone <repo-url>
cd seo-website-analyzer
npm install
```

### Run

```bash
npm start
```

Open **http://localhost:3000** in your browser.

### Environment Variables (optional)

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `AUTH_SECRET` | `seo-analyzer-dev-secret-change-me` | HMAC signing secret (change in production) |
| `DB_PATH` | `./database/seo.db` | Scan history database path |
| `USERS_DB_PATH` | `./database/users.db` | Users database path |

---

## Authentication

All tool pages and API endpoints require authentication. Public pages:

- `/` — Landing page
- `/login` — Login
- `/signup` — Signup
- `/support` — FAQ & support

After login, users are redirected back to the page they were trying to access.

---

## API Endpoints

### Public
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/signup` | Create account |
| `POST` | `/api/auth/login` | Log in |
| `POST` | `/api/auth/logout` | Log out |
| `GET` | `/api/auth/me` | Current user |

### Protected (require auth)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/analyze` | Run full SEO audit |
| `GET` | `/history` | List saved scans |
| `GET` | `/history/:id` | Get single scan |
| `DELETE` | `/history` | Clear all scans |
| `DELETE` | `/history/:id` | Delete single scan |
| `POST` | `/api/performance-metrics` | Performance check |
| `POST` | `/api/broken-links` | Broken link scan |
| `POST` | `/api/whois-lookup` | Domain WHOIS/DNS |
| `POST` | `/api/keyword-density` | Keyword analysis |
| `POST` | `/api/crawl-files` | Robots & sitemap |
| `POST` | `/export-pdf` | Generate PDF report |

---

## License

MIT
