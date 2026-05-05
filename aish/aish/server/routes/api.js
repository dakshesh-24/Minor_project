const dns = require('dns').promises;
const axios = require('axios');
const cheerio = require('cheerio');
const puppeteer = require('puppeteer');

const { USER_AGENTS } = require('../config');
const { rateLimiter, requireApiAuth } = require('../middleware');
const { getDb, saveDB } = require('../db');
const { fetchHTML, checkUrlExists, checkLinkStatus, fetchTextFile } = require('../fetch');
const { analyzeHTML, extractKeywordDensity } = require('../analyzer');
const { normalizeDomain, parseRobotsTxt, parseSitemapXml } = require('../parsers');

function registerApiRoutes(app) {

  // ── Analyze ─────────────────────────────────────────────────────────────
  app.post('/analyze', requireApiAuth, rateLimiter, async (req, res) => {
    const { url, keyword } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required.' });
    try { new URL(url); } catch { return res.status(400).json({ error: 'Invalid URL format.' }); }

    try {
      const db = getDb();
      const t0 = Date.now();
      const { html, method, screenshot } = await fetchHTML(url);
      const responseTime = Date.now() - t0;

      const origin = new URL(url).origin;
      const [robotsOk, sitemapOk] = await Promise.all([
        checkUrlExists(`${origin}/robots.txt`),
        checkUrlExists(`${origin}/sitemap.xml`)
      ]);

      const result = analyzeHTML(html, url, keyword);
      result.responseTime = responseTime;
      result.fetchMethod = method;
      result.screenshot = screenshot || null;
      result.hasRobotsTxt = robotsOk;
      result.hasSitemap = sitemapOk;

      const fullResultJSON = JSON.stringify({ url, ...result });
      db.run(
        `INSERT INTO scans (url, score, title, meta_description, word_count, issues, full_result) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [url, result.score, result.title, result.metaDescription, result.wordCount, JSON.stringify(result.issues), fullResultJSON]
      );
      saveDB();

      const idRow = db.exec('SELECT last_insert_rowid() as id');
      return res.json({ id: idRow[0]?.values[0]?.[0] ?? null, url, ...result });
    } catch (err) {
      if (err.response) {
        const status = err.response.status;
        if (status === 403) return res.status(400).json({ error: 'This website blocks automated access (HTTP 403 Forbidden). The site uses bot-detection measures. Try a different URL, or a site that allows crawlers.' });
        if (status === 429) return res.status(400).json({ error: 'Rate limited by the target website (HTTP 429). Wait a moment and try again.' });
        return res.status(400).json({ error: `Could not fetch URL (HTTP ${status}): ${err.response.statusText}` });
      }
      if (err.code === 'ENOTFOUND') return res.status(400).json({ error: 'Domain not found. Please check the URL and try again.' });
      if (err.code === 'ECONNREFUSED') return res.status(400).json({ error: 'Connection refused by target server.' });
      if (err.code === 'ETIMEDOUT' || err.code === 'ECONNABORTED') return res.status(400).json({ error: 'Request timed out. The target website took too long to respond.' });
      return res.status(500).json({ error: err.message });
    }
  });

  // ── History ─────────────────────────────────────────────────────────────
  app.get('/history', requireApiAuth, (_req, res) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM scans ORDER BY created_at DESC LIMIT 50');
    const rows = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      try { row.issues = JSON.parse(row.issues); } catch {}
      try { row.full_result = JSON.parse(row.full_result); } catch { row.full_result = null; }
      rows.push(row);
    }
    stmt.free();
    return res.json(rows);
  });

  app.get('/history/:id', requireApiAuth, (req, res) => {
    const db = getDb();
    const stmt = db.prepare('SELECT * FROM scans WHERE id = ?');
    stmt.bind([Number(req.params.id)]);
    if (!stmt.step()) { stmt.free(); return res.status(404).json({ error: 'Scan not found.' }); }
    const row = stmt.getAsObject();
    stmt.free();
    try { row.issues = JSON.parse(row.issues); } catch {}
    try { row.full_result = JSON.parse(row.full_result); } catch { row.full_result = null; }
    return res.json(row);
  });

  app.delete('/history', requireApiAuth, (_req, res) => {
    const db = getDb();
    db.run('DELETE FROM scans');
    saveDB();
    return res.json({ ok: true });
  });

  app.delete('/history/:id', requireApiAuth, (req, res) => {
    const db = getDb();
    db.run('DELETE FROM scans WHERE id = ?', [Number(req.params.id)]);
    saveDB();
    return res.json({ ok: true });
  });

  // ── Performance Metrics ─────────────────────────────────────────────────
  app.post('/api/performance-metrics', requireApiAuth, rateLimiter, async (req, res) => {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required.' });
    try { new URL(url); } catch { return res.status(400).json({ error: 'Invalid URL format.' }); }

    const started = Date.now();
    try {
      const response = await axios.get(url, {
        timeout: 15000,
        headers: { 'User-Agent': USER_AGENTS[0], 'Accept': 'text/html,application/xhtml+xml' },
        maxRedirects: 5,
        validateStatus: (s) => s < 500
      });
      const html = String(response.data || '');
      const $ = cheerio.load(html);
      const pageSizeBytes = Buffer.byteLength(html, 'utf8');
      const text = $('body').text().replace(/\s+/g, ' ').trim();
      const textBytes = Buffer.byteLength(text, 'utf8');
      const responseTime = Date.now() - started;
      const compression = response.headers['content-encoding'] || 'none';
      const cacheControl = response.headers['cache-control'] || '';
      const scriptTags = $('script').length;
      const stylesheetLinks = $('link[rel="stylesheet"]').length;

      const suggestions = [];
      if (responseTime > 1500) suggestions.push('Server response is slow. Investigate hosting, caching, and backend query time.');
      if (pageSizeBytes > 1024 * 1024) suggestions.push('HTML payload is large. Reduce inline content, scripts, or repeated markup.');
      if (scriptTags > 20) suggestions.push('Many script tags found. Bundle or defer non-critical JavaScript.');
      if (stylesheetLinks > 8) suggestions.push('Many stylesheet files found. Consolidate critical CSS and remove unused CSS.');
      if (!cacheControl) suggestions.push('No Cache-Control header detected. Add caching rules for static assets.');
      if (compression === 'none') suggestions.push('No response compression detected. Enable gzip or Brotli where appropriate.');

      return res.json({
        url, status: response.status, responseTime,
        pageSizeKB: Number((pageSizeBytes / 1024).toFixed(1)),
        textToHtmlRatio: pageSizeBytes ? Number(((textBytes / pageSizeBytes) * 100).toFixed(2)) : 0,
        scriptTags, stylesheetLinks, images: $('img').length,
        inlineStyles: $('[style]').length, compression, cacheControl,
        serverHeader: response.headers.server || '', suggestions
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Unable to fetch performance metrics.' });
    }
  });

  // ── Broken Links ────────────────────────────────────────────────────────
  app.post('/api/broken-links', requireApiAuth, rateLimiter, async (req, res) => {
    const { url, limit = 60 } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required.' });
    try { new URL(url); } catch { return res.status(400).json({ error: 'Invalid URL format.' }); }

    try {
      const { html } = await fetchHTML(url);
      const $ = cheerio.load(html);
      const origin = new URL(url).origin;
      const seen = new Set();
      const links = [];

      $('a[href]').each((_, a) => {
        const href = ($(a).attr('href') || '').trim();
        if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
        try {
          const resolved = new URL(href, url).href;
          if (!seen.has(resolved)) {
            seen.add(resolved);
            links.push({ url: resolved, text: $(a).text().replace(/\s+/g, ' ').trim().slice(0, 100), type: new URL(resolved).origin === origin ? 'internal' : 'external' });
          }
        } catch { }
      });

      const capped = links.slice(0, Math.max(1, Math.min(Number(limit) || 60, 100)));
      const checked = await Promise.all(capped.map(async (link) => ({ ...link, ...(await checkLinkStatus(link.url)) })));

      return res.json({
        url, checkedCount: checked.length, totalDiscovered: links.length,
        brokenCount: checked.filter(link => !link.ok).length,
        redirectedCount: checked.filter(link => link.ok && link.finalUrl && link.finalUrl !== link.url).length,
        links: checked
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Unable to check links.' });
    }
  });

  // ── Whois Lookup ────────────────────────────────────────────────────────
  app.post('/api/whois-lookup', requireApiAuth, rateLimiter, async (req, res) => {
    const domain = normalizeDomain(req.body.domain || req.body.url);
    if (!domain) return res.status(400).json({ error: 'Domain is required.' });

    try {
      const [aRecords, mxRecords, nsRecords, txtRecords, rdapResponse] = await Promise.allSettled([
        dns.resolve4(domain),
        dns.resolveMx(domain),
        dns.resolveNs(domain),
        dns.resolveTxt(domain),
        axios.get(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { timeout: 12000, validateStatus: (s) => s < 500 })
      ]);

      const rdap = rdapResponse.status === 'fulfilled' && rdapResponse.value.status < 400 ? rdapResponse.value.data : null;
      const events = Array.isArray(rdap?.events) ? rdap.events : [];
      const getEvent = (name) => events.find(e => e.eventAction === name)?.eventDate || null;
      const entities = Array.isArray(rdap?.entities) ? rdap.entities.map(entity => ({
        roles: entity.roles || [],
        name: entity.vcardArray?.[1]?.find(row => row[0] === 'fn')?.[3] || ''
      })).filter(e => e.name || e.roles.length) : [];

      return res.json({
        domain,
        registrar: rdap?.registrarName || entities.find(e => e.roles.includes('registrar'))?.name || null,
        status: rdap?.status || [],
        created: getEvent('registration'),
        updated: getEvent('last changed'),
        expires: getEvent('expiration'),
        nameservers: nsRecords.status === 'fulfilled' ? nsRecords.value : [],
        aRecords: aRecords.status === 'fulfilled' ? aRecords.value : [],
        mxRecords: mxRecords.status === 'fulfilled' ? mxRecords.value : [],
        txtRecords: txtRecords.status === 'fulfilled' ? txtRecords.value.map(row => row.join('')) : [],
        entities, rdapAvailable: !!rdap
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Unable to look up domain.' });
    }
  });

  // ── Keyword Density ─────────────────────────────────────────────────────
  app.post('/api/keyword-density', requireApiAuth, rateLimiter, async (req, res) => {
    const { url, keyword } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required.' });
    try { new URL(url); } catch { return res.status(400).json({ error: 'Invalid URL format.' }); }

    try {
      const { html } = await fetchHTML(url);
      return res.json(extractKeywordDensity(html, url, keyword));
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Unable to analyze keyword density.' });
    }
  });

  // ── Crawl Files ─────────────────────────────────────────────────────────
  app.post('/api/crawl-files', requireApiAuth, rateLimiter, async (req, res) => {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'URL is required.' });

    let origin;
    try {
      origin = new URL(url.includes('://') ? url : `https://${url}`).origin;
    } catch {
      return res.status(400).json({ error: 'Invalid URL or domain format.' });
    }

    const robotsUrl = `${origin}/robots.txt`;
    const defaultSitemapUrl = `${origin}/sitemap.xml`;
    const robotsFetch = await fetchTextFile(robotsUrl);
    const robots = robotsFetch.ok ? parseRobotsTxt(robotsFetch.body) : {
      groupCount: 0, sitemapUrls: [], groups: [],
      warnings: [robotsFetch.error || `robots.txt returned HTTP ${robotsFetch.status || 'error'}.`],
      blocksAll: false
    };

    const sitemapTargets = robots.sitemapUrls.length ? robots.sitemapUrls : [defaultSitemapUrl];
    const sitemapFetches = await Promise.all(sitemapTargets.slice(0, 5).map(fetchTextFile));
    const sitemaps = sitemapFetches.map((fetchResult) => ({
      ...fetchResult, body: undefined,
      parsed: fetchResult.ok ? parseSitemapXml(fetchResult.body) : {
        type: 'missing', sitemapCount: 0, urlCount: 0, sitemapEntries: [], urlEntries: [],
        warnings: [fetchResult.error || `Sitemap returned HTTP ${fetchResult.status || 'error'}.`]
      }
    }));

    const totalUrls = sitemaps.reduce((sum, sitemap) => sum + (sitemap.parsed?.urlCount || 0), 0);
    const totalNestedSitemaps = sitemaps.reduce((sum, sitemap) => sum + (sitemap.parsed?.sitemapCount || 0), 0);
    const warnings = [...robots.warnings, ...sitemaps.flatMap(sitemap => sitemap.parsed?.warnings || [])];

    return res.json({
      origin,
      robots: { url: robotsUrl, status: robotsFetch.status, ok: robotsFetch.ok, contentType: robotsFetch.contentType, bytes: robotsFetch.bytes, responseTime: robotsFetch.responseTime, ...robots },
      sitemaps, totalUrls, totalNestedSitemaps, warnings: [...new Set(warnings)]
    });
  });

  // ── Image Proxy ─────────────────────────────────────────────────────────
  app.get('/proxy-image', rateLimiter, async (req, res) => {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: 'URL parameter required' });

    try {
      const parsed = new URL(url);
      const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept': 'image/*,*/*', 'Referer': parsed.origin, 'Origin': parsed.origin
      };
      const response = await axios.get(url, { headers, timeout: 10000, responseType: 'arraybuffer', maxRedirects: 5 });
      const contentType = response.headers['content-type'] || 'image/jpeg';
      res.set('Content-Type', contentType);
      res.set('Cache-Control', 'public, max-age=3600');
      return res.send(response.data);
    } catch (err) {
      return res.status(400).json({ error: 'Failed to fetch image' });
    }
  });

  // ── PDF Export ──────────────────────────────────────────────────────────
  app.post('/export-pdf', requireApiAuth, rateLimiter, async (req, res) => {
    const { data } = req.body;
    if (!data) return res.status(400).json({ error: 'Report data required' });

    let browser;
    try {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>SEO Report - ${data.url}</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; color: #111827; background: #f3f4f6; margin: 0; padding: 0; }
    * { box-sizing: border-box; }
    .report { width: 842px; margin: 0 auto; padding: 24px; background: #ffffff; }
    .hero { background: linear-gradient(135deg, #2563eb 0%, #0f766e 100%); color: #ffffff; border-radius: 24px; padding: 28px 32px; margin-bottom: 18px; position: relative; overflow: hidden; }
    .hero::after { content: '' ; position: absolute; top: 0; right: 0; width: 220px; height: 220px; background: rgba(255,255,255,0.1); border-radius: 50%; transform: translate(40px, -40px); }
    .hero h1 { margin: 0 0 10px; font-size: 32px; letter-spacing: -0.02em; }
    .hero p { margin: 0; color: rgba(255,255,255,0.88); font-size: 12px; }
    .hero-meta { display: flex; gap: 20px; margin-top: 20px; flex-wrap: wrap; }
    .hero-meta span { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; background: rgba(255,255,255,0.12); border-radius: 999px; padding: 8px 12px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin: 18px 0 24px; }
    .kpi-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 18px 16px; box-shadow: 0 12px 30px rgba(15, 23, 42, 0.06); }
    .kpi-label { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: .08em; margin-bottom: 8px; }
    .kpi-value { font-size: 28px; font-weight: 700; color: #111827; margin: 0; }
    .kpi-note { font-size: 11px; color: #6b7280; margin-top: 6px; }
    .section { padding: 18px 0; }
    .section-title { font-size: 13px; color: #0f766e; text-transform: uppercase; letter-spacing: .1em; margin: 0 0 14px; }
    .grid-two { display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px; }
    .panel { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 18px; padding: 18px; }
    .panel h2 { margin: 0 0 12px; font-size: 15px; color: #111827; }
    .metric { font-size: 12px; color: #475569; margin: 10px 0 0; display: flex; justify-content: space-between; align-items: center; }
    .metric strong { color: #111827; font-size: 13px; }
    .bar { background: #e2e8f0; border-radius: 999px; height: 10px; overflow: hidden; margin-top: 8px; }
    .bar-fill { height: 100%; background: #2563eb; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; color: #475569; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f8fafc; color: #111827; text-align: left; font-weight: 700; }
    .compact { font-size: 10px; }
    .list-panel { display: grid; gap: 12px; }
    .list-item { background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 14px; padding: 12px 14px; font-size: 11px; color: #334155; }
    .footer { font-size: 10px; color: #94a3b8; text-align: center; padding-top: 16px; border-top: 1px solid #e5e7eb; }
  </style>
</head>
<body>
  <div class="report">
    <section class="hero">
      <h1>SEO Performance Report</h1>
      <p>Professional website audit summary with technical, on-page and content insights.</p>
      <div class="hero-meta">
        <span><strong>URL:</strong> ${data.url}</span>
        <span><strong>Date:</strong> ${new Date().toLocaleDateString()}</span>
        <span><strong>Score:</strong> ${data.score}</span>
      </div>
    </section>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Overall Score</div><p class="kpi-value">${data.score}</p><div class="kpi-note">${data.score >= 80 ? 'Excellent' : data.score >= 50 ? 'Average' : 'Needs improvement'}</div></div>
      <div class="kpi-card"><div class="kpi-label">Word Count</div><p class="kpi-value">${data.wordCount}</p><div class="kpi-note">${data.wordCount >= 300 ? 'Good content length' : 'Add more copy'}</div></div>
      <div class="kpi-card"><div class="kpi-label">Issues Found</div><p class="kpi-value">${(data.issues || []).length}</p><div class="kpi-note">Fix the top issues first</div></div>
      <div class="kpi-card"><div class="kpi-label">Readability</div><p class="kpi-value">${data.readabilityGrade}</p><div class="kpi-note">Lower is easier to read</div></div>
    </div>

    <section class="section">
      <div class="grid-two">
        <div class="panel">
          <h2>Score Breakdown</h2>
          ${['Content','Title','Meta','Headings','Technical','Images'].map((label, idx) => {
            const score = [data.breakdown.content, data.breakdown.title, data.breakdown.metaDescription, data.breakdown.headings, data.breakdown.technical, data.breakdown.images][idx];
            const max = [20, 15, 15, 15, 15, 10][idx];
            return `<div class="metric"><span>${label}</span><strong>${score}/${max}</strong></div><div class="bar"><div class="bar-fill" style="width: ${(score/max)*100}%"></div></div>`;
          }).join('')}
        </div>
        <div class="panel">
          <h2>Technical Summary</h2>
          <table class="compact">
            <tr><th>Audit Item</th><th>Status</th></tr>
            <tr><td>HTTPS</td><td>${data.isHttps ? 'Pass' : 'Fail'}</td></tr>
            <tr><td>Viewport Tag</td><td>${data.hasViewport ? 'Pass' : 'Fail'}</td></tr>
            <tr><td>Canonical Tag</td><td>${data.hasCanonical ? 'Pass' : 'Fail'}</td></tr>
            <tr><td>Language Attr</td><td>${data.hasLang ? 'Pass' : 'Fail'}</td></tr>
            <tr><td>Robots Meta</td><td>${data.hasRobotsMeta ? 'Pass' : 'Fail'}</td></tr>
            <tr><td>Page Size</td><td>${data.pageSizeKB} KB</td></tr>
          </table>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="grid-two">
        <div class="panel list-panel">
          <h2>Top Issues</h2>
          ${(data.issues || []).slice(0, 5).map(issue => `<div class="list-item">${issue}</div>`).join('') || '<div class="list-item">No issues detected.</div>'}
        </div>
        <div class="panel list-panel">
          <h2>Top Recommendations</h2>
          ${(data.suggestions || []).slice(0, 5).map(sug => `<div class="list-item">${sug}</div>`).join('') || '<div class="list-item">No recommendations at this time.</div>'}
        </div>
      </div>
    </section>

    <div class="footer">Generated by SEO Website Analyzer • Professional one-page summary</div>
  </div>
</body>
</html>
      `;

      browser = await puppeteer.launch({ headless: 'new' });
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdfBuffer = await page.pdf({
        format: 'A4', printBackground: true, preferCSSPageSize: true,
        margin: { top: '18mm', bottom: '18mm', left: '18mm', right: '18mm' },
        pageRanges: '1'
      });
      await browser.close();

      res.set('Content-Type', 'application/pdf');
      res.set('Content-Disposition', `attachment; filename="seo-report-${Date.now()}.pdf"`);
      return res.send(Buffer.from(pdfBuffer));
    } catch (err) {
      if (browser) await browser.close();
      return res.status(500).json({ error: 'PDF generation failed: ' + err.message });
    }
  });
}

module.exports = registerApiRoutes;
