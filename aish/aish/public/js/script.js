(function () {
  const THEME_KEY = 'seo-analyzer-theme';

  // Splash Screen
  (function initSplash() {
    const splash = document.getElementById('splash');
    const bar = document.getElementById('splash-bar');
    const st = document.getElementById('splash-status');
    const msgs = ['Booting analysis engine...', 'Connecting to database...', 'Loading AI models...', 'Ready.'];
    let step = 0;
    const interval = setInterval(() => {
      step++;
      bar.style.width = `${(step / msgs.length) * 100}%`;
      st.textContent = msgs[step - 1];
      if (step >= msgs.length) {
        clearInterval(interval);
        setTimeout(() => splash.classList.add('done'), 400);
      }
    }, 400);
  })();

  // Theme Toggler
  (function initTheme() {
    const html = document.documentElement;
    const btn = document.getElementById('theme-toggle');
    const sun = btn.querySelector('.icon-sun');
    const moon = btn.querySelector('.icon-moon');
    const saved = localStorage.getItem(THEME_KEY);
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;

    function applyTheme(theme) {
      if (theme === 'light') {
        html.dataset.theme = 'light';
        sun.hidden = true;
        moon.hidden = false;
      } else {
        delete html.dataset.theme;
        sun.hidden = false;
        moon.hidden = true;
      }
    }

    // Initial state
    if (saved) applyTheme(saved);
    else applyTheme(prefersLight ? 'light' : 'dark');

    btn.addEventListener('click', () => {
      const isLight = html.dataset.theme === 'light';
      const newTheme = isLight ? 'dark' : 'light';
      applyTheme(newTheme);
      localStorage.setItem(THEME_KEY, newTheme);
    });
  })();

  // Mobile Menu
  const nav = document.getElementById('nav');
  const navHamburger = document.getElementById('nav-hamburger');
  if (navHamburger && navHamburger.dataset.navMenuBound !== 'true') {
    navHamburger.dataset.navMenuBound = 'true';
    navHamburger.addEventListener('click', () => nav.classList.toggle('menu-open'));
  }
  document.querySelectorAll('.nav__links a').forEach(a => {
    a.addEventListener('click', () => nav.classList.remove('menu-open'));
  });

  document.addEventListener('scroll', () => {
    if (window.scrollY > 20) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  });

  // Particles BG
  (function initParticles() {
    const canvas = document.getElementById('particle-canvas');
    const ctx = canvas.getContext('2d');
    let width, height, particles;

    function resize() {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resize);
    resize();

    class Particle {
      constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.4;
        this.vy = (Math.random() - 0.5) * 0.4;
        this.r = Math.random() * 1.5;
        this.a = Math.random() * 0.4;
      }
      update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;
      }
      draw() {
        const isLight = document.documentElement.dataset.theme === 'light';
        ctx.fillStyle = isLight ? `rgba(14, 165, 233, ${this.a})` : `rgba(0, 212, 170, ${this.a})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    particles = Array.from({ length: 60 }, () => new Particle());
    function animate() {
      ctx.clearRect(0, 0, width, height);
      particles.forEach(p => { p.update(); p.draw(); });
      requestAnimationFrame(animate);
    }
    animate();
  })();

  // DOM Refs
  const form = document.getElementById('analyze-form');
  const urlInput = document.getElementById('url-input');
  const keywordInput = document.getElementById('keyword-input');
  const btn = document.getElementById('analyze-btn');
  const btnLabel = document.getElementById('btn-label');
  const btnSpinner = document.getElementById('btn-spinner');
  const btnRingFill = document.getElementById('btn-ring-fill');
  const errorMsg = document.getElementById('error-msg');
  const resultsSec = document.getElementById('results-section');
  
  // Stats
  const ringFill = document.getElementById('ring-fill');
  const ringNum = document.getElementById('ring-num');
  const scoreGrade = document.getElementById('score-grade');
  const scoreUrl = document.getElementById('score-url');
  const scoreDate = document.getElementById('score-date');
  const scoreRt = document.getElementById('score-rt');
  
  const kwBody = document.getElementById('kw-body');
  const issueList = document.getElementById('issue-list');
  const issueCount = document.getElementById('issue-count');
  const sugList = document.getElementById('suggestion-list');
  const sugCount = document.getElementById('suggestion-count');
  const dbBars = document.getElementById('breakdown-bars');

  // New Panels
  const diagTech = document.getElementById('diag-tech');
  const diagContent = document.getElementById('diag-content');
  const hdTree = document.getElementById('headings-tree');
  const schemaView = document.getElementById('schema-view');

  const aiPanel = document.getElementById('ai-panel');
  const aiBody = document.getElementById('ai-body');
  const histList = document.getElementById('history-list');
  const clearHistoryBtn = document.getElementById('clear-history-btn');

  // Competitor form
  const compareForm = document.getElementById('compare-form');
  const compBtn = document.getElementById('compare-btn');
  const compUrlA = document.getElementById('compare-url-a');
  const compUrlB = document.getElementById('compare-url-b');
  const compRes = document.getElementById('compare-result');

  let currentBlobUrl = null;
  let lastAnalysisData = null;

  function setLoading(loading, el = btn, lbl = btnLabel, spin = btnSpinner) {
    if (loading) {
      el.disabled = true;
      if (lbl) lbl.hidden = true;
      if (spin) spin.hidden = false;
      errorMsg.hidden = true;
      if (el === btn && btnRingFill) btnRingFill.style.strokeDashoffset = '0';
    } else {
      el.disabled = false;
      if (lbl) lbl.hidden = false;
      if (spin) spin.hidden = true;
      if (el === btn && btnRingFill) btnRingFill.style.strokeDashoffset = '125.66';
    }
  }

  // Analyze Submit
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = urlInput.value.trim();
    const keyword = keywordInput.value.trim();
    if (!url) return;
    setLoading(true);
    resultsSec.hidden = true;

    try {
      const res = await fetch('/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, keyword: keyword || null })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Server error');
      
      lastAnalysisData = data;
      render(data);
      resultsSec.hidden = false;
      resultsSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      generateAI(data);
      loadHistory();
      
      // Blob for download
      if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      currentBlobUrl = URL.createObjectURL(blob);
      
    } catch (err) {
      errorMsg.textContent = err.message;
      errorMsg.hidden = false;
    } finally {
      setLoading(false);
    }
  });

  // Render Engine
  function render(d) {
    // Top Score
    const pct = d.score / 100;
    const len = 326.7;
    ringFill.style.strokeDashoffset = len - (len * pct);
    const gThemeLight = document.documentElement.dataset.theme === 'light';
    const accentC = gThemeLight ? '#0ea5e9' : '#00d4aa';
    if (d.score >= 80) { ringFill.style.stroke = accentC; scoreGrade.textContent = 'Excellent'; scoreGrade.style.color = accentC; }
    else if (d.score >= 50) { ringFill.style.stroke = '#fbbf24'; scoreGrade.textContent = 'Average'; scoreGrade.style.color = '#fbbf24'; }
    else { ringFill.style.stroke = '#f87171'; scoreGrade.textContent = 'Poor'; scoreGrade.style.color = '#f87171'; }

    let curr = 0;
    const anm = setInterval(() => {
      curr += 3;
      if (curr >= d.score) { ringNum.textContent = d.score; clearInterval(anm); }
      else ringNum.textContent = curr;
    }, 20);

    scoreUrl.textContent = d.url;
    scoreDate.textContent = 'Analyzed ' + new Date().toLocaleString();
    scoreRt.textContent = `Response Time: ${d.responseTime || 0}ms`;

    // Quick Stats Cards
    document.getElementById('qs-title').textContent = d.title ? `${d.title.length} chars` : 'Missing';
    document.getElementById('qs-meta').textContent = d.metaDescription ? `${d.metaDescription.length} chars` : 'Missing';
    document.getElementById('qs-words').textContent = d.wordCount || 0;
    document.getElementById('qs-headings').textContent = d.h1Count === 1 ? '1 H1 (OK)' : `${d.h1Count} H1s`;
    const imgTotal = d.totalImages || 0; const imgMiss = d.missingAltImages || 0;
    document.getElementById('qs-images').textContent = imgTotal ? `${imgTotal - imgMiss} / ${imgTotal} ok` : '0 imgs';
    document.getElementById('qs-links').textContent = `${d.internalLinks} in, ${d.externalLinks} out`;
    
    // Tech + Read
    let tCount = 0;
    if (d.hasCanonical) tCount++; if (d.hasRobotsMeta) tCount++; if (d.hasViewport) tCount++;
    if (d.isHttps) tCount++; if (d.hasLang) tCount++;
    document.getElementById('qs-tech').textContent = `${tCount}/5 pass`;
    document.getElementById('qs-read').textContent = `Grade ${d.readabilityGrade || '?'}`;

    const uiPreview = document.getElementById('preview-panel');
    const uiScreenshot = document.getElementById('page-screenshot');
    if (d.screenshot) {
      uiScreenshot.src = d.screenshot;
      uiPreview.hidden = false;
    } else {
      uiPreview.hidden = true;
    }

    // Breakdown
    const b = d.breakdown;
    const cats = [
      { t: 'Content', pts: b.content, max: 20 },
      { t: 'Title', pts: b.title, max: 15 },
      { t: 'Meta', pts: b.metaDescription, max: 15 },
      { t: 'Headings', pts: b.headings, max: 15 },
      { t: 'Technical', pts: b.technical, max: 15 },
      { t: 'Images', pts: b.images, max: 10 },
      { t: 'Links', pts: b.links, max: 10 }
    ];
    if (b.keyword && b.keyword > 0) {
      cats.push({ t: 'Keyword', pts: b.keyword, max: 15 });
    }
    dbBars.innerHTML = '';
    cats.forEach(c => {
      const pc = (c.pts / c.max) * 100;
      let col = accentC;
      if (pc < 50) col = '#f87171'; else if (pc < 80) col = '#fbbf24';
      dbBars.innerHTML += `
        <div class="bar-row">
          <span class="bar-row__label">${c.t}</span>
          <div class="bar-row__track"><div class="bar-row__fill" style="width:${pc}%;background:${col}"></div></div>
          <span class="bar-row__pts">${c.pts}/${c.max}</span>
        </div>`;
    });

    // Technical Grid
    const ico = ok => ok ? '<svg fill="none" stroke="var(--green)" stroke-width="2.5" viewBox="0 0 24 24" width="16"><polyline points="20 6 9 17 4 12"/></svg>' : '<svg fill="none" stroke="var(--red)" stroke-width="2.5" viewBox="0 0 24 24" width="16"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    diagTech.innerHTML = `
      <li><span>HTTPS / SSL Valid</span> <span>${ico(d.isHttps)} ${d.isHttps?'Yes':'No'}</span></li>
      <li><span>Viewport Meta</span> <span>${ico(d.hasViewport)} ${d.hasViewport?'Found':'Missing'}</span></li>
      <li><span>Language Attr (${d.langAttr||'none'})</span> <span>${ico(d.hasLang)} ${d.hasLang?'Found':'Missing'}</span></li>
      <li><span>Canonical Tag</span> <span>${ico(d.hasCanonical)} ${d.hasCanonical?'Found':'Missing'}</span></li>
      <li><span>Robots Meta</span> <span>${ico(d.hasRobotsMeta)} ${d.hasRobotsMeta?'Found':'Missing'}</span></li>
      <li><span>robots.txt</span> <span>${ico(d.hasRobotsTxt)} ${d.hasRobotsTxt?'Found':'Not found/Error'}</span></li>
      <li><span>sitemap.xml</span> <span>${ico(d.hasSitemap)} ${d.hasSitemap?'Found':'Not found/Error'}</span></li>
      <li><span>Favicon setup</span> <span>${ico(d.hasFavicon)} ${d.hasFavicon?'Found':'Missing'}</span></li>
      <li><span>Fetch Method</span> <span><span class="pill pill--sm">${d.fetchMethod || 'axios'}</span></span></li>
    `;

    document.getElementById('diag-code').innerHTML = `
      <li><span>Text-to-HTML Ratio</span> <span>${d.textToHtmlRatio || 0}% <em>(Target: >10%)</em></span></li>
      <li><span>Inline Styles</span> <span>${d.inlineStyles || 0} found</span></li>
      <li><span>Deprecated Tags</span> <span>${(d.foundDeprecated||[]).length} found</span></li>
    `;

    // Content Grid
    diagContent.innerHTML = `
      <li><span>Total Words</span> <span>${d.wordCount}</span></li>
      <li><span>Flesch-Kincaid Grade</span> <span>${d.readabilityGrade}</span></li>
      <li><span>Sentence Count</span> <span>${d.sentencesCount || 0}</span></li>
      <li><span>Syllable Count</span> <span>${d.syllablesCount || 0}</span></li>
      <li><span>Est. Page Size</span> <span>${d.pageSizeKB || 0} KB</span></li>
      <li><span>URL Structure Clean</span> <span>${ico(d.urlClean)} ${d.urlClean?'Clean':'Warnings'}</span></li>
    `;

    const sLinks = d.socialLinksOut || [];
    let sLinksHtml = '';
    if (sLinks.length > 0) {
      sLinks.forEach(l => { sLinksHtml += `<li><span style="font-size: 0.85rem; word-break: break-all;">${l}</span></li>`; });
    } else {
      sLinksHtml = '<li><span class="empty">No social media links detected on page.</span></li>';
    }
    document.getElementById('diag-social-links').innerHTML = sLinksHtml;


    // Headings Tree
    if (d.headingsTree && d.headingsTree.length > 0) {
      hdTree.innerHTML = d.headingsTree.map(h => `
        <div class="ht-line ht-${h.level}">
          <span>H${h.level}</span> ${h.text || '<em>(Empty)</em>'}
        </div>
      `).join('');
    } else {
      hdTree.innerHTML = '<div class="empty">No headings found on page.</div>';
    }

    // Schema
    if (d.jsonLd && d.jsonLd.length > 0) {
      schemaView.textContent = JSON.stringify(d.jsonLd[0], null, 2);
    } else {
      schemaView.innerHTML = '<div class="empty">No JSON-LD / schema.org data detected.</div>';
    }

    // Content Quality Card
    const contentQualityPanel = document.getElementById('content-quality-panel');
    if (contentQualityPanel) contentQualityPanel.innerHTML = '<h2 class="panel__title">Content Quality</h2><p class="panel__desc">Analyze sentence structure, paragraph sizes, and keyword naturalness.</p>';
    if (d.contentAnalysis && contentQualityPanel) {
      const ca = d.contentAnalysis;
      const contentQualityHTML = `
        <div class="content-analysis-card" style="background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 1.5rem; margin-bottom: 1.5rem;">
          <h3 style="margin: 0 0 1rem 0; font-size: 1.1rem; color: var(--text);">Content Structure & Naturalness</h3>
          <div class="tool-grid">
            <div class="tool-stat"><div class="tool-stat__label">Word Count</div><div class="tool-stat__value">${ca.wordCount}</div><div class="tool-stat__note">Aim for 300+</div></div>
            <div class="tool-stat"><div class="tool-stat__label">Avg Sentence</div><div class="tool-stat__value">${ca.avgSentenceLength} words</div><div class="tool-stat__note">Ideal: 15-20</div></div>
            <div class="tool-stat"><div class="tool-stat__label">Readability</div><div class="tool-stat__value">${ca.readabilityLevel}</div><div class="tool-stat__note">Grade ${ca.readabilityGrade}</div></div>
            <div class="tool-stat"><div class="tool-stat__label">Keyword Naturalness</div><div class="tool-stat__value" style="color: ${ca.keywordNaturalness === 'Natural' ? 'var(--green)' : ca.keywordNaturalness === 'Moderate' ? '#ff9f1c' : 'var(--red)'};"><strong>${ca.keywordNaturalness}</strong></div><div class="tool-stat__note">No stuffing</div></div>
          </div>
          <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-top: 1rem;">
            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid var(--border); text-align: center;"><span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${ca.paragraphCount}</span><span style="font-size: 0.85rem; color: var(--text2);">Paragraphs</span></div>
            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid ${ca.longParagraphs > 0 ? 'var(--red)' : 'var(--border)'}; text-align: center;"><span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${ca.longParagraphs}</span><span style="font-size: 0.85rem; color: var(--text2);\">Long Paragraphs</span></div>\n            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid var(--border); text-align: center;"><span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${ca.sentenceCount}</span><span style="font-size: 0.85rem; color: var(--text2);\">Sentences</span></div>
          </div>
        </div>
      `;
      if (contentQualityPanel) contentQualityPanel.insertAdjacentHTML('beforeend', contentQualityHTML);
    }

    // Keyword Analysis Card
    const kwordPanel = document.getElementById('keywords-panel');
    if (d.keywordAnalysis && d.keywordAnalysis.keyword) {
      const ka = d.keywordAnalysis;
      const tScore = (ka.inTitle ? '✓' : '✗') + ' Title';
      const h1Score = (ka.inH1 ? '✓' : '✗') + ' H1';
      const contentScore = (ka.inContent ? '✓' : '✗') + ' Content';
      const allFound = ka.inTitle && ka.inH1 && ka.inContent;
      
      const keywordResultHTML = `
        <div class="keyword-analysis-card" style="background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 1.5rem; margin-bottom: 1.5rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
            <h3 style="margin: 0; font-size: 1.1rem; color: var(--text);">Target Keyword: <strong>${ka.keyword}</strong></h3>
            <span class="pill ${allFound ? 'pill--green' : 'pill--orange'}" style="display: inline-flex; align-items: center; gap: 0.3rem;">
              ${allFound ? '✓ Fully Optimized' : '⚠ Needs Work'}
            </span>
          </div>
          <div class="keyword-checks" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-top: 1rem;">
            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid ${ka.inTitle ? 'var(--green)' : 'var(--red)'}; text-align: center;">
              <span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${tScore}</span>
              <span style="font-size: 0.85rem; color: var(--text2);">Page Title</span>
            </div>
            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid ${ka.inH1 ? 'var(--green)' : 'var(--red)'}; text-align: center;">
              <span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${h1Score}</span>
              <span style="font-size: 0.85rem; color: var(--text2);">H1 Heading</span>
            </div>
            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid ${ka.inContent ? 'var(--green)' : 'var(--red)'}; text-align: center;">
              <span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${contentScore}</span>
              <span style="font-size: 0.85rem; color: var(--text2);">First 100 words</span>
            </div>
          </div>
          <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; margin-top: 1rem;">
            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid var(--border); text-align: center;">
              <span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${ka.density || '0.0%'}</span>
              <span style="font-size: 0.85rem; color: var(--text2);">Keyword Density</span>
            </div>
            <div style="padding: 1rem; background: var(--bg); border-radius: 8px; border-left: 3px solid var(--border); text-align: center;">
              <span style="font-weight: 600; display: block; margin-bottom: 0.3rem;">${ka.frequency ?? 0}</span>
              <span style="font-size: 0.85rem; color: var(--text2);">Occurrences</span>
            </div>
          </div>
        </div>
      `;
      kwordPanel.insertAdjacentHTML('afterbegin', keywordResultHTML);
    }

    // Keywords
    kwBody.innerHTML = '';
    if (d.topKeywords && d.topKeywords.length > 0) {
      d.topKeywords.forEach((k, i) => {
        kwBody.innerHTML += `
          <tr>
            <td>${i+1}</td>
            <td class="kw-word">${k.word}</td>
            <td>${k.count}</td>
            <td>${k.density}</td>
            <td><div class="kw-bar"><div class="kw-bar__fill" style="width:${k.density}"></div></div></td>
          </tr>
        `;
      });
    } else kwBody.innerHTML = '<tr><td colspan="5" class="empty">No keywords extracted.</td></tr>';

    // Issues & Sugs
    issueCount.textContent = (d.issues||[]).length;
    issueList.innerHTML = (d.issues||[]).length ? d.issues.map(i => `<li>${i}</li>`).join('') : '<li>No major issues found.</li>';

    sugCount.textContent = (d.suggestions||[]).length;
    sugList.innerHTML = (d.suggestions||[]).length ? d.suggestions.map(s => `<li>${s}</li>`).join('') : '<li>Your SEO is fully optimized!</li>';
  }

  // Typewriter effect 
  function typeWriter(txt, el, speed = 8) {
    el.innerHTML = '<div class="ai-cursor"></div>';
    let i = 0;
    const write = () => {
      if (i < txt.length) {
        const span = document.createElement('span');
        span.textContent = txt.charAt(i);
        el.insertBefore(span, el.lastChild);
        i++;
        setTimeout(write, speed);
      }
    };
    write();
  }

  function generateAI(d) {
    aiPanel.hidden = false;
    aiBody.innerHTML = '<div class="ai-cursor"></div>';

    let txt = `I've analyzed ${d.url}. `;
    if (d.score >= 80) txt += "Excellent technical foundation. ";
    else if (d.score >= 50) txt += "Your site has potential but requires significant on-page optimizations. ";
    else txt += "Critical SEO issues detected. Immediate action is recommended. ";

    if (d.keywordAnalysis && d.keywordAnalysis.keyword) {
      const ka = d.keywordAnalysis;
      const count = [ka.inTitle, ka.inH1, ka.inContent].filter(Boolean).length;
      txt += `Target keyword "${ka.keyword}" found in ${count}/3 critical locations. `;
      if (count < 3) txt += "Optimize the missing locations to strengthen keyword relevance. ";
    }

    if (d.issues.length) txt += `The biggest blocker is: "${d.issues[0]}". `;

    if (d.readabilityGrade !== undefined) {
      txt += `Your content readability grade is ${d.readabilityGrade}, with ${d.wordCount} total words. `;
      if (d.wordCount < 300) txt += "Expanding the content length will improve organic keyword ranking. ";
    }

    if (!d.isHttps || !d.hasLang) {
      txt += "Found some core technical flaws: ensure HTTPS is forced and the HTML lang attribute is set for proper localization. ";
    }

    txt += "Focus on the recommendation checklist below to improve crawler indexing and user experience.";
    
    setTimeout(() => typeWriter(txt, aiBody), 400);
  }

  // Exports
  document.getElementById('export-btn').addEventListener('click', () => {
    if (!currentBlobUrl) return;
    const a = document.createElement('a');
    a.href = currentBlobUrl;
    a.download = 'seo-report.json';
    a.click();
  });
  document.getElementById('print-btn').addEventListener('click', async () => {
    if (!lastAnalysisData) {
      alert('Run an analysis before downloading a PDF report.');
      return;
    }
    const data = lastAnalysisData;

    // Try to export as PDF
    try {
      const response = await fetch('/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data })
      });

      if (response.ok) {
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('application/pdf')) throw new Error('Invalid PDF response');
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `seo-report-${Date.now()}.pdf`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => window.URL.revokeObjectURL(url), 5000);
        document.body.removeChild(a);
      } else {
        // Fall back to print dialog
        window.print();
      }
    } catch (err) {
      // Fall back to print dialog if PDF generation fails
      window.print();
    }
  });

  // Compare
  compareForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ua = compUrlA.value.trim();
    const ub = compUrlB.value.trim();
    if (!ua || !ub) return;
    setLoading(true, compBtn, compBtn, null);
    
    try {
      const [respA, respB] = await Promise.all([
        fetch('/analyze', {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({url:ua})}),
        fetch('/analyze', {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({url:ub})})
      ]);
      const [r1, r2] = await Promise.all([respA.json(), respB.json()]);
      if (!respA.ok) throw new Error(r1.error || 'Failed to analyze URL A');
      if (!respB.ok) throw new Error(r2.error || 'Failed to analyze URL B');

      const is1W = r1.score > r2.score;
      const is2W = r2.score > r1.score;
      const tied = r1.score === r2.score;
      const winnerLabel = tied ? 'Tie' : is1W ? 'URL A wins' : 'URL B wins';

      compRes.innerHTML = `
        <div class="compare-summary"><strong>${winnerLabel}</strong> — ${r1.score} vs ${r2.score}</div>
        <div class="compare-cards fade-up">
          <div class="panel compare-card ${is1W ? 'compare-winner' : ''}">
            <div class="compare-card__score" style="color:${is1W?'var(--accent)': tied ? 'var(--text2)' : 'var(--text)'}">${r1.score}</div>
            <div class="compare-card__url">${r1.url}</div>
            <div class="compare-card__stats">
              <div class="compare-card__stat"><span>Words</span><span>${r1.wordCount||0}</span></div>
              <div class="compare-card__stat"><span>Issues</span><span>${(r1.issues||[]).length}</span></div>
              <div class="compare-card__stat"><span>Title</span><span>${r1.title ? 'Yes' : 'No'}</span></div>
              <div class="compare-card__stat"><span>Meta</span><span>${r1.metaDescription ? 'Yes' : 'No'}</span></div>
              <div class="compare-card__stat"><span>OG Image</span><span>${(r1.social && (r1.social.ogImage || r1.social.twImage)) ? 'Found' : 'Missing'}</span></div>
            </div>
            ${is1W ? '<div class="pill pill--green" style="margin-top:1rem;display:inline-flex;align-items:center;gap:.35rem">Winner</div>' : ''}
          </div>
          
          <div class="compare-divider">
            <span class="compare-divider__vs">VS</span>
            <span class="compare-divider__diff">${Math.abs(r1.score - r2.score)} pts diff</span>
          </div>

          <div class="panel compare-card ${is2W ? 'compare-winner' : ''}">
            <div class="compare-card__score" style="color:${is2W?'var(--accent)': tied ? 'var(--text2)' : 'var(--text)'}">${r2.score}</div>
            <div class="compare-card__url">${r2.url}</div>
            <div class="compare-card__stats">
              <div class="compare-card__stat"><span>Words</span><span>${r2.wordCount||0}</span></div>
              <div class="compare-card__stat"><span>Issues</span><span>${(r2.issues||[]).length}</span></div>
              <div class="compare-card__stat"><span>Title</span><span>${r2.title ? 'Yes' : 'No'}</span></div>
              <div class="compare-card__stat"><span>Meta</span><span>${r2.metaDescription ? 'Yes' : 'No'}</span></div>
              <div class="compare-card__stat"><span>OG Image</span><span>${(r2.social && (r2.social.ogImage || r2.social.twImage)) ? 'Found' : 'Missing'}</span></div>
            </div>
            ${is2W ? '<div class="pill pill--green" style="margin-top:1rem;display:inline-flex;align-items:center;gap:.35rem">Winner</div>' : ''}
          </div>
        </div>
      `;
      compRes.hidden = false;
    } catch (err) {
      alert('Error comparing: ' + err.message);
    } finally {
      setLoading(false, compBtn, compBtn, null);
      loadHistory();
    }
  });

  // History
  async function loadHistory() {
    try {
      if (!histList) return;
      const res = await fetch('/history');
      const data = await res.json();
      histList.innerHTML = '';
      if (!data.length) { histList.innerHTML = '<p class="empty">No scans yet. Run your first audit.</p>'; return; }
      
      data.forEach(h => {
        const el = document.createElement('div');
        el.className = 'h-item';
        el.innerHTML = `
          <div class="h-item__score" style="background:${h.score >= 80 ? 'var(--green)' : h.score >= 50 ? 'var(--yellow)' : 'var(--red)'}">${h.score}</div>
          <div class="h-item__info">
            <span class="h-item__url">${h.url}</span>
            <span class="h-item__date">${new Date(h.created_at).toLocaleString()}</span>
          </div>
          <button class="btn-outline btn-outline--sm btn-danger h-item__del" aria-label="Delete">Delete</button>
        `;
        
        // click row to restore
        el.addEventListener('click', (ev) => {
          if (ev.target.classList.contains('h-item__del')) return;
          if (h.full_result) {
            lastAnalysisData = h.full_result;
            render(h.full_result);
            resultsSec.hidden = false;
            resultsSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
            generateAI(h.full_result);
          } else alert('Legacy scan without full result JSON.');
        });
        
        el.querySelector('.h-item__del').addEventListener('click', async () => {
          if (confirm('Delete this history item?')) {
            await fetch(`/history/${h.id}`, { method: 'DELETE' });
            loadHistory();
          }
        });

        histList.appendChild(el);
      });
    } catch (ignored) {}
  }
  
  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', async () => {
      if (confirm('Clear all history?')) {
        await fetch('/history', { method: 'DELETE' });
        loadHistory();
      }
    });
  }

  // Clear keyword input when URL changes
  urlInput.addEventListener('change', () => {
    keywordInput.focus();
  });

  // Scroll top FAB
  const scrollTopBn = document.getElementById('scroll-top');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 400) scrollTopBn.classList.add('visible');
    else scrollTopBn.classList.remove('visible');
  });
  scrollTopBn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  async function restoreFromHistoryQuery() {
    const historyId = new URLSearchParams(window.location.search).get('historyId');
    if (!historyId) return;
    try {
      const res = await fetch(`/history/${encodeURIComponent(historyId)}`);
      const row = await res.json();
      if (!res.ok) throw new Error(row.error || 'Failed to load history record');
      if (!row.full_result) throw new Error('This history item has no detailed report data');

      lastAnalysisData = row.full_result;
      render(row.full_result);
      resultsSec.hidden = false;
      resultsSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      generateAI(row.full_result);
    } catch (err) {
      errorMsg.textContent = err.message;
      errorMsg.hidden = false;
    }
  }

  // Init
  loadHistory();
  restoreFromHistoryQuery();

})();
