(function () {
  const THEME_KEY = 'seo-analyzer-theme';
  const nav = document.getElementById('nav');
  const historyList = document.getElementById('history-list');
  const clearBtn = document.getElementById('clear-history-btn');

  (function initTheme() {
    const html = document.documentElement;
    const saved = localStorage.getItem(THEME_KEY);
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    if (saved) html.dataset.theme = saved === 'light' ? 'light' : 'dark';
    else html.dataset.theme = prefersLight ? 'light' : 'dark';
  })();

  window.addEventListener('scroll', () => {
    if (window.scrollY > 20) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  });

  async function loadHistory() {
    try {
      const res = await fetch('/history');
      if (!res.ok) throw new Error('Failed to fetch history');
      const rows = await res.json();
      historyList.innerHTML = '';
      if (!rows.length) {
        historyList.innerHTML = '<p class="empty">No scans yet. Run your first audit.</p>';
        return;
      }

      rows.forEach((h) => {
        const el = document.createElement('div');
        el.className = 'h-item';
        el.innerHTML = `
          <div class="h-item__score" style="background:${h.score >= 80 ? 'var(--green)' : h.score >= 50 ? 'var(--yellow)' : 'var(--red)'}">${h.score}</div>
          <div class="h-item__info">
            <span class="h-item__url">${h.url}</span>
            <span class="h-item__date">${new Date(h.created_at).toLocaleString()}</span>
          </div>
          <a class="btn-outline btn-outline--sm" href="/analyzer?historyId=${h.id}">Open</a>
          <button class="btn-outline btn-outline--sm btn-danger h-item__del" aria-label="Delete">Delete</button>
        `;

        el.querySelector('.h-item__del').addEventListener('click', async () => {
          if (!confirm('Delete this history item?')) return;
          await fetch(`/history/${h.id}`, { method: 'DELETE' });
          loadHistory();
        });

        historyList.appendChild(el);
      });
    } catch (_err) {
      historyList.innerHTML = '<p class="empty">Unable to load history right now.</p>';
    }
  }

  clearBtn.addEventListener('click', async () => {
    if (!confirm('Clear all history?')) return;
    await fetch('/history', { method: 'DELETE' });
    loadHistory();
  });

  loadHistory();
})();
