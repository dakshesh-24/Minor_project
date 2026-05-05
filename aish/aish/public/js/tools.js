(function () {
  const THEME_KEY = 'seo-analyzer-theme';
  const html = document.documentElement;
  const saved = localStorage.getItem(THEME_KEY);
  const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  html.dataset.theme = saved ? saved : (prefersLight ? 'light' : 'dark');

  const nav = document.getElementById('nav');
  const themeBtn = document.getElementById('theme-toggle');
  const form = document.getElementById('tool-form');
  const error = document.getElementById('tool-error');
  const result = document.getElementById('tool-result');
  const submitBtn = document.getElementById('tool-submit');
  const tool = document.body.dataset.tool;

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = html.dataset.theme === 'light' ? 'dark' : 'light';
      html.dataset.theme = next;
      localStorage.setItem(THEME_KEY, next);
    });
  }

  window.addEventListener('scroll', () => {
    if (!nav) return;
    if (window.scrollY > 20) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  });

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function chipList(items, emptyText) {
    if (!items || !items.length) return `<p class="empty">${emptyText}</p>`;
    return `<div class="mini-list">${items.map(item => `<span class="mini-chip">${escapeHtml(item)}</span>`).join('')}</div>`;
  }

  function stat(label, value, note) {
    return `<div class="tool-stat"><div class="tool-stat__label">${label}</div><div class="tool-stat__value">${escapeHtml(value)}</div>${note ? `<div class="tool-stat__note">${escapeHtml(note)}</div>` : ''}</div>`;
  }

  function renderSuggestions(suggestions) {
    if (!suggestions || !suggestions.length) return '<p class="empty">No major recommendations for this check.</p>';
    return `<ul class="checklist checklist--green">${suggestions.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
  }

  function renderPerformance(data) {
    result.innerHTML = `
      <div class="tool-grid">
        ${stat('Status', data.status, 'HTTP response')}
        ${stat('Response', `${data.responseTime}ms`, data.responseTime > 1500 ? 'Needs attention' : 'Healthy')}
        ${stat('HTML Size', `${data.pageSizeKB} KB`, 'Raw document')}
        ${stat('Text Ratio', `${data.textToHtmlRatio}%`, 'Content vs markup')}
      </div>
      <div class="grid-2col">
        <section class="panel">
          <h2 class="panel__title">Page Weight Signals</h2>
          <ul class="prop-list">
            <li><span>Script tags</span><span>${data.scriptTags}</span></li>
            <li><span>Stylesheets</span><span>${data.stylesheetLinks}</span></li>
            <li><span>Images</span><span>${data.images}</span></li>
            <li><span>Inline styles</span><span>${data.inlineStyles}</span></li>
          </ul>
        </section>
        <section class="panel">
          <h2 class="panel__title">Headers</h2>
          <ul class="prop-list">
            <li><span>Compression</span><span>${escapeHtml(data.compression || 'none')}</span></li>
            <li><span>Cache-Control</span><span>${escapeHtml(data.cacheControl || 'Missing')}</span></li>
            <li><span>Server</span><span>${escapeHtml(data.serverHeader || 'Hidden')}</span></li>
          </ul>
        </section>
      </div>
      <section class="panel"><h2 class="panel__title">Recommendations</h2>${renderSuggestions(data.suggestions)}</section>
    `;
  }

  function renderBrokenLinks(data) {
    const rows = data.links.map(link => `
      <tr>
        <td><span class="${link.ok ? 'status-ok' : 'status-bad'}">${link.status || link.error || 'Failed'}</span></td>
        <td>${escapeHtml(link.type)}</td>
        <td class="link-cell">${escapeHtml(link.url)}</td>
        <td>${escapeHtml(link.text || '-')}</td>
        <td>${link.responseTime}ms</td>
      </tr>
    `).join('');
    result.innerHTML = `
      <div class="tool-grid">
        ${stat('Discovered', data.totalDiscovered, 'Unique page links')}
        ${stat('Checked', data.checkedCount, 'Limited for speed')}
        ${stat('Broken', data.brokenCount, data.brokenCount ? 'Fix these first' : 'Clean')}
        ${stat('Redirects', data.redirectedCount, 'Working but changed')}
      </div>
      <section class="panel">
        <h2 class="panel__title">Link Results</h2>
        <p class="panel__desc">External services may reject automated HEAD/GET checks, so failed external links are worth confirming manually.</p>
        <div class="tbl-wrap">
          <table class="tbl tool-table">
            <thead><tr><th>Status</th><th>Type</th><th>URL</th><th>Anchor</th><th>Time</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5" class="empty">No crawlable links found.</td></tr>'}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderWhois(data) {
    result.innerHTML = `
      <div class="tool-grid">
        ${stat('Domain', data.domain, data.rdapAvailable ? 'RDAP found' : 'DNS only')}
        ${stat('Registrar', data.registrar || 'Unknown', '')}
        ${stat('Created', data.created ? new Date(data.created).toLocaleDateString() : 'Unknown', '')}
        ${stat('Expires', data.expires ? new Date(data.expires).toLocaleDateString() : 'Unknown', '')}
      </div>
      <div class="grid-2col">
        <section class="panel"><h2 class="panel__title">DNS Records</h2>
          <h3 class="panel__desc">A Records</h3>${chipList(data.aRecords, 'No A records found.')}
          <h3 class="panel__desc">Nameservers</h3>${chipList(data.nameservers, 'No nameservers found.')}
          <h3 class="panel__desc">MX Records</h3>${chipList((data.mxRecords || []).map(mx => `${mx.exchange} (${mx.priority})`), 'No MX records found.')}
        </section>
        <section class="panel"><h2 class="panel__title">Registration</h2>
          <ul class="prop-list">
            <li><span>Updated</span><span>${data.updated ? new Date(data.updated).toLocaleDateString() : 'Unknown'}</span></li>
            <li><span>Status count</span><span>${(data.status || []).length}</span></li>
            <li><span>Entities</span><span>${(data.entities || []).length}</span></li>
          </ul>
          <h3 class="panel__desc">Statuses</h3>${chipList(data.status, 'No RDAP statuses returned.')}
        </section>
      </div>
      <section class="panel"><h2 class="panel__title">TXT Records</h2>${chipList(data.txtRecords, 'No TXT records found.')}</section>
    `;
  }

  function renderKeywordDensity(data) {
    const rows = (data.topKeywords || []).map((kw, i) => `
      <tr><td>${i + 1}</td><td class="kw-word">${escapeHtml(kw.word)}</td><td>${kw.count}</td><td>${kw.density}</td><td><div class="kw-bar"><div class="kw-bar__fill" style="width:${kw.density}"></div></div></td></tr>
    `).join('');
    const ka = data.keywordAnalysis || {};
    const ca = data.contentAnalysis || {};
    result.innerHTML = `
      <div class="tool-grid">
        ${stat('Words', ca.wordCount || data.wordCount || 0, 'Body content')}
        ${stat('Readability', ca.readabilityLevel || 'N/A', `Grade ${ca.readabilityGrade ?? data.readabilityGrade ?? 'N/A'}`)}
        ${stat('Avg Sentence', ca.avgSentenceLength ? ca.avgSentenceLength + ' words' : 'N/A', 'Ideal: 15-20')}
        ${stat('Keyword Naturalness', ca.keywordNaturalness || 'N/A', 'No stuffing')}
        ${stat('Target', data.keyword || 'None', 'Optional keyword')}
        ${stat('Matches', data.keyword ? [ka.inTitle, ka.inH1, ka.inContent].filter(Boolean).length + '/3' : 'N/A', 'Title, H1, first 100 words')}
        ${stat('Density', ka.density || '0.0%', 'Keyword frequency')}
      </div>
      <section class="panel">
        <h2 class="panel__title">Paragraph Structure</h2>
        <ul class="prop-list">
          <li><span>Total Paragraphs</span><span>${ca.paragraphCount ?? 'N/A'}</span></li>
          <li><span>Long Paragraphs (&gt;150 words)</span><span style="color: ${ca.longParagraphs > 0 ? 'var(--red)' : 'var(--green)'};">${ca.longParagraphs ?? 'N/A'}</span></li>
          <li><span>Sentences</span><span>${ca.sentenceCount ?? 'N/A'}</span></li>
        </ul>
      </section>
      <section class="panel">
        <h2 class="panel__title">Keyword Density</h2>
        <div class="tbl-wrap">
          <table class="tbl">
            <thead><tr><th>#</th><th>Keyword</th><th>Count</th><th>Density</th><th>Distribution</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5" class="empty">No keywords extracted.</td></tr>'}</tbody>
          </table>
        </div>
      </section>
      <section class="panel"><h2 class="panel__title">Content Recommendations</h2>${renderSuggestions(data.suggestions)}</section>
    `;
  }

  function renderCrawlFiles(data) {
    const robotsGroups = (data.robots.groups || []).map(group => `
      <div class="tool-stat">
        <div class="tool-stat__label">User-agent</div>
        <div class="tool-stat__value">${escapeHtml(group.userAgents.join(', '))}</div>
        <div class="tool-stat__note">${group.allow.length} allow, ${group.disallow.length} disallow${group.crawlDelay ? `, delay ${escapeHtml(group.crawlDelay)}` : ''}</div>
      </div>
    `).join('');

    const sitemapRows = (data.sitemaps || []).map(sitemap => `
      <tr>
        <td><span class="${sitemap.ok ? 'status-ok' : 'status-bad'}">${sitemap.status || sitemap.error || 'Failed'}</span></td>
        <td class="link-cell">${escapeHtml(sitemap.url)}</td>
        <td>${escapeHtml(sitemap.parsed.type)}</td>
        <td>${sitemap.parsed.urlCount}</td>
        <td>${sitemap.parsed.sitemapCount}</td>
        <td>${Math.round((sitemap.bytes || 0) / 1024 * 10) / 10} KB</td>
      </tr>
    `).join('');

    const firstUrlEntries = (data.sitemaps || []).flatMap(sitemap => sitemap.parsed.urlEntries || []).slice(0, 30);
    const urlRows = firstUrlEntries.map(entry => `
      <tr>
        <td class="link-cell">${escapeHtml(entry.loc)}</td>
        <td>${escapeHtml(entry.lastmod || '-')}</td>
        <td>${escapeHtml(entry.changefreq || '-')}</td>
        <td>${escapeHtml(entry.priority || '-')}</td>
      </tr>
    `).join('');

    result.innerHTML = `
      <div class="tool-grid">
        ${stat('robots.txt', data.robots.ok ? 'Found' : 'Missing', `${data.robots.responseTime || 0}ms`)}
        ${stat('Rulesets', data.robots.groupCount, data.robots.blocksAll ? 'Blocks all crawlers' : 'Crawler groups')}
        ${stat('Sitemaps', (data.sitemaps || []).length, data.robots.sitemapUrls.length ? 'From robots.txt' : 'Default path')}
        ${stat('URLs Listed', data.totalUrls, `${data.totalNestedSitemaps} nested sitemaps`)}
      </div>
      <div class="grid-2col">
        <section class="panel">
          <h2 class="panel__title">robots.txt Summary</h2>
          <ul class="prop-list">
            <li><span>URL</span><span class="link-cell">${escapeHtml(data.robots.url)}</span></li>
            <li><span>Status</span><span>${data.robots.status || 'Failed'}</span></li>
            <li><span>Content Type</span><span>${escapeHtml(data.robots.contentType || 'Unknown')}</span></li>
            <li><span>Size</span><span>${Math.round((data.robots.bytes || 0) / 1024 * 10) / 10} KB</span></li>
          </ul>
          <h3 class="panel__desc">Sitemap Directives</h3>${chipList(data.robots.sitemapUrls, 'No Sitemap directives found. Checked /sitemap.xml instead.')}
        </section>
        <section class="panel">
          <h2 class="panel__title">Crawler Groups</h2>
          <div class="tool-grid" style="grid-template-columns:1fr">${robotsGroups || '<p class="empty">No user-agent groups found.</p>'}</div>
        </section>
      </div>
      <section class="panel">
        <h2 class="panel__title">Sitemap Files</h2>
        <div class="tbl-wrap">
          <table class="tbl tool-table">
            <thead><tr><th>Status</th><th>URL</th><th>Type</th><th>URLs</th><th>Nested</th><th>Size</th></tr></thead>
            <tbody>${sitemapRows || '<tr><td colspan="6" class="empty">No sitemap files checked.</td></tr>'}</tbody>
          </table>
        </div>
      </section>
      <section class="panel">
        <h2 class="panel__title">Sample Sitemap URLs</h2>
        <div class="tbl-wrap">
          <table class="tbl tool-table">
            <thead><tr><th>URL</th><th>Last Modified</th><th>Changefreq</th><th>Priority</th></tr></thead>
            <tbody>${urlRows || '<tr><td colspan="4" class="empty">No URL entries found in checked sitemap files.</td></tr>'}</tbody>
          </table>
        </div>
      </section>
      <section class="panel"><h2 class="panel__title">Warnings</h2>${data.warnings.length ? `<ul class="checklist checklist--red">${data.warnings.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '<p class="empty">No major robots.txt or sitemap.xml warnings detected.</p>'}</section>
    `;
  }

  const renderers = {
    performance: renderPerformance,
    links: renderBrokenLinks,
    whois: renderWhois,
    keywords: renderKeywordDensity,
    crawl: renderCrawlFiles
  };

  const endpoints = {
    performance: '/api/performance-metrics',
    links: '/api/broken-links',
    whois: '/api/whois-lookup',
    keywords: '/api/keyword-density',
    crawl: '/api/crawl-files'
  };

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(form).entries());
      error.hidden = true;
      result.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Running...';

      try {
        const response = await fetch(endpoints[tool], {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Request failed');
        renderers[tool](data);
        result.hidden = false;
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = submitBtn.dataset.label;
      }
    });
  }
})();
