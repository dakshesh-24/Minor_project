# SEO Website Analyzer - AI System Context

You are assisting with the development of the "SEO Website Analyzer" project. Below is the comprehensive architectural and technical context you need to understand the codebase.

## 1. Project Overview
A lightweight, full-stack web application that performs comprehensive SEO audits on websites. It analyzes on-page factors, technical SEO, performance metrics, broken links, keyword density, and generates exportable PDF reports. 

## 2. Tech Stack & Key Libraries
- **Backend Environment:** Node.js
- **Web Framework:** Express.js
- **HTML Parsing:** Cheerio (used extensively for analyzing DOM elements, extracting tags, etc.)
- **Headless Browser:** Puppeteer (used as a fallback for scraping sites that block standard requests, and for generating PDF reports)
- **HTTP Client:** Axios
- **Database:** `sql.js` (SQLite compiled to WebAssembly/pure JS. Chosen specifically to avoid native C++ compilation dependencies like `sqlite3`).
- **Frontend:** Vanilla HTML, CSS, and plain JavaScript. No frontend frameworks (React/Vue) are used.

## 3. Directory Structure
The codebase was recently refactored from a monolithic `server.js` into a clean, modular structure:

```
seo-website-analyzer/
├── server.js                 # Minimal entry point (30 lines)
├── server/                   # Backend logic
│   ├── config.js             # Environment variables and constants
│   ├── db.js                 # sql.js database initialization and persistence
│   ├── auth.js               # Cookie parsing, JWT creation/verification, password hashing
│   ├── middleware.js         # Rate limiting and Authentication guards
│   ├── fetch.js              # Fetching logic (Axios + Puppeteer fallback)
│   ├── parsers.js            # Robots.txt, sitemap.xml, and domain parsers
│   ├── analyzer.js           # Core SEO analysis engine logic
│   └── routes/
│       ├── pages.js          # Express routes serving HTML files
│       ├── auth.js           # Login, signup, logout API endpoints
│       └── api.js            # All tool endpoints (analyze, history, whois, etc.)
├── public/                   # Static frontend assets
│   ├── pages/                # 12 distinct HTML files (landing, login, index, etc.)
│   ├── styles/               # style.css (Vanilla CSS)
│   └── js/                   # Client-side scripts (auth, tools, script, nav-menu)
└── database/                 # Local directory for SQLite files (seo.db, users.db)
```

## 4. Critical Implementation Details

### A. Authentication System
- **Mechanism:** Custom JWT-like implementation using `crypto.createHmac`. Tokens are stored in an `HttpOnly`, `SameSite=Lax` cookie named `auth_token`.
- **Password Hashing:** Uses `crypto.scryptSync` with a generated salt.
- **Protection Levels:** 
  - `requirePageAuth` middleware protects HTML routes. If unauthenticated, it redirects to `/login?redirect=[originalUrl]`.
  - `requireApiAuth` middleware protects API routes. Returns `401 Unauthorized` JSON.
  - `auth-guard.js` is a client-side belt-and-suspenders script included on protected pages.

### B. Database Architecture (`sql.js`)
- The app uses two separate database files: `seo.db` (for scan history) and `users.db` (for auth).
- Because `sql.js` holds the database in memory, custom `saveDB()` and `saveUsersDB()` functions are called after every write operation to flush the in-memory buffer to disk via `fs.writeFileSync`.

### C. Web Scraping & Fetching (`server/fetch.js`)
- **Primary Method:** `axios` using a rotation of standard User-Agents.
- **Fallback Method:** If a site blocks the request (e.g., returns 403 or times out), the app automatically falls back to `Puppeteer` to bypass basic bot-protection. Puppeteer is configured to intercept and abort requests for images/CSS/fonts to speed up HTML extraction.

### D. Security & Rate Limiting
- An in-memory rate limiter (`server/middleware.js`) restricts users/IPs to 10 requests per minute to prevent abuse of the scraping endpoints.

### E. Frontend Philosophy
- The frontend is heavily reliant on DOM manipulation via `public/js/tools.js` and `public/js/script.js`.
- It uses a custom theme-toggle system (dark/light mode) mapped to `data-theme` on the `<html>` tag.
- Visuals emphasize modern, glassmorphism UI elements, gradients, and subtle animations.

## 5. Content Quality & Keyword Analysis Engine

### A. Advanced Content Quality Metrics (`server/analyzer.js`)
The analyzer now provides comprehensive content quality evaluation beyond simple word count:

**Sentence & Paragraph Analysis:**
- `avgSentenceLength`: Calculated as `wordCount / sentencesCount` (ideal: 15-20 words)
- `longParagraphCount`: Detects paragraphs exceeding 150 words and flags them for readability improvement
- `readabilityLevel`: Classified as "Easy" (≤8), "Medium" (8-12), "Hard" (12-14), or "Very Hard" (>14) based on Flesch-Kincaid grade
- `paragraphCount`: Total number of paragraphs detected

**Keyword Naturalness Detection:**
- Analyzes top keyword density to flag keyword stuffing
- `keywordNaturalness`: "Natural" (≤3%), "Moderate" (3-5%), or "Suspicious" (>5%)
- Generates actionable suggestions when keywords appear too frequently

### B. Keyword Relevance Engine Improvements
**Target Keyword Checks** (`keywordAnalysis` object):
- `inTitle`: Keyword present in page title (+5 points)
- `inH1`: Keyword present in H1 heading (+5 points)
- `inContent`: Keyword present in first 100 words (+5 points) — this ensures early content relevance
- `frequency`: Total occurrences of the keyword in body text
- `density`: Keyword frequency as percentage (e.g., "1.8%")

**Output Structure:**
```javascript
contentAnalysis: {
  wordCount: 850,
  sentenceCount: 45,
  avgSentenceLength: 18.9,
  readabilityGrade: 10.5,
  readabilityLevel: "Medium",
  paragraphCount: 12,
  longParagraphs: 2,
  keywordNaturalness: "Natural",
  topKeywords: [{word: "seo", count: 12, density: "1.41%"}, ...]
}

keywordAnalysis: {
  keyword: "football",
  inTitle: true,
  inH1: false,
  inContent: true,
  density: "1.8%",
  frequency: 12
}
```

### C. Scoring Breakdown
Content quality scoring now includes:
- Word count adequacy (300+ words recommended)
- Sentence structure (avg length 15-20 is optimal)
- Paragraph organization (breaking long paragraphs improves readability)
- Keyword placement in critical areas (title, H1, first 100 words)
- Keyword naturalness (detecting over-optimization)

## 6. How to Help
When generating code or suggesting modifications:
1. Respect the modular directory structure. Do not place route logic inside `analyzer.js`, etc.
2. Maintain the Vanilla JS frontend approach. Do not introduce React/Vue patterns.
3. Remember that DB writes must be followed by `saveDB()` or `saveUsersDB()`.
4. Ensure new tool pages follow the existing auth-gating pattern (adding the route to `pages.js`, including `auth-guard.js` on the HTML file).
