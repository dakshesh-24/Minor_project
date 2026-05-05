const cheerio = require('cheerio');

function countSyllables(word) {
  word = word.toLowerCase().trim();
  if (word.length <= 3) return 1;
  word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
  word = word.replace(/^y/, '');
  const match = word.match(/[aeiouy]{1,2}/g);
  return match ? match.length : 1;
}

function normalizeDomain(input) {
  const raw = String(input || '').trim().replace(/^@/, '');
  if (!raw) return '';
  try {
    return new URL(raw.includes('://') ? raw : `https://${raw}`).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return raw.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').toLowerCase();
  }
}

function parseRobotsTxt(body) {
  const lines = String(body || '').split(/\r?\n/);
  const groups = [];
  const sitemapUrls = [];
  const warnings = [];
  let current = null;

  for (const rawLine of lines) {
    const withoutComment = rawLine.split('#')[0].trim();
    if (!withoutComment) continue;
    const idx = withoutComment.indexOf(':');
    if (idx === -1) continue;

    const key = withoutComment.slice(0, idx).trim().toLowerCase();
    const value = withoutComment.slice(idx + 1).trim();
    if (!value && key !== 'disallow') continue;

    if (key === 'user-agent') {
      if (current && !current.disallow.length && !current.allow.length && !current.crawlDelay) {
        current.userAgents.push(value);
      } else {
        current = { userAgents: [value], disallow: [], allow: [], crawlDelay: null };
        groups.push(current);
      }
    } else if (key === 'sitemap') {
      sitemapUrls.push(value);
    } else if (current && key === 'disallow') {
      current.disallow.push(value || '(empty)');
    } else if (current && key === 'allow') {
      current.allow.push(value);
    } else if (current && key === 'crawl-delay') {
      current.crawlDelay = value;
    }
  }

  const blocksAll = groups.some(group => group.userAgents.includes('*') && group.disallow.includes('/'));
  if (!sitemapUrls.length) warnings.push('No Sitemap directive found in robots.txt.');
  if (blocksAll) warnings.push('robots.txt contains "User-agent: *" with "Disallow: /", which blocks general crawlers.');
  if (!groups.length) warnings.push('No user-agent groups found.');

  return {
    groupCount: groups.length,
    sitemapUrls: [...new Set(sitemapUrls)],
    groups: groups.slice(0, 20),
    warnings,
    blocksAll
  };
}

function parseSitemapXml(body) {
  const $ = cheerio.load(String(body || ''), { xmlMode: true });
  const sitemapNodes = $('sitemap');
  const urlNodes = $('url');
  const sitemapEntries = [];
  const urlEntries = [];

  sitemapNodes.each((_, node) => {
    sitemapEntries.push({
      loc: $(node).find('loc').first().text().trim(),
      lastmod: $(node).find('lastmod').first().text().trim() || null
    });
  });

  urlNodes.each((_, node) => {
    urlEntries.push({
      loc: $(node).find('loc').first().text().trim(),
      lastmod: $(node).find('lastmod').first().text().trim() || null,
      changefreq: $(node).find('changefreq').first().text().trim() || null,
      priority: $(node).find('priority').first().text().trim() || null
    });
  });

  const type = sitemapEntries.length ? 'sitemapindex' : urlEntries.length ? 'urlset' : 'unknown';
  const warnings = [];
  if (type === 'unknown') warnings.push('Could not identify a valid sitemapindex or urlset.');
  if (urlEntries.some(entry => !entry.loc)) warnings.push('Some URL entries are missing loc values.');
  if (urlEntries.length >= 50000) warnings.push('Sitemap is at or above the 50,000 URL limit.');

  return {
    type,
    sitemapCount: sitemapEntries.length,
    urlCount: urlEntries.length,
    sitemapEntries: sitemapEntries.slice(0, 20),
    urlEntries: urlEntries.slice(0, 50),
    warnings
  };
}

module.exports = { countSyllables, normalizeDomain, parseRobotsTxt, parseSitemapXml };
