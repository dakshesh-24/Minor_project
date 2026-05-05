(function () {
  const form = document.getElementById('auth-form');
  const error = document.getElementById('auth-error');
  const submit = document.getElementById('auth-submit');
  const accountPanel = document.getElementById('account-panel');
  const logoutBtn = document.getElementById('logout-btn');
  const mode = document.body.dataset.authMode;

  function getRedirectTarget() {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) return redirect;
    return '/analyzer';
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function showError(message) {
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
  }

  async function requestAuth(endpoint, payload) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Authentication failed.');
    return data;
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.hidden = true;
      submit.disabled = true;
      submit.textContent = mode === 'signup' ? 'Creating account...' : 'Signing in...';

      try {
        const payload = Object.fromEntries(new FormData(form).entries());
        await requestAuth(mode === 'signup' ? '/api/auth/signup' : '/api/auth/login', payload);
        window.location.href = getRedirectTarget();
      } catch (err) {
        showError(err.message);
      } finally {
        submit.disabled = false;
        submit.textContent = submit.dataset.label;
      }
    });
  }

  async function loadAccount() {
    if (!accountPanel) return;
    try {
      const response = await fetch('/api/auth/me');
      const data = await response.json();
      if (!response.ok || !data.user) {
        window.location.href = '/login';
        return;
      }

      accountPanel.innerHTML = `
        <div class="tool-grid">
          <div class="tool-stat"><div class="tool-stat__label">Name</div><div class="tool-stat__value">${escapeHtml(data.user.name)}</div></div>
          <div class="tool-stat"><div class="tool-stat__label">Email</div><div class="tool-stat__value">${escapeHtml(data.user.email)}</div></div>
          <div class="tool-stat"><div class="tool-stat__label">Member Since</div><div class="tool-stat__value">${new Date(data.user.created_at).toLocaleDateString()}</div></div>
          <div class="tool-stat"><div class="tool-stat__label">Auth</div><div class="tool-stat__value">Active</div></div>
        </div>
      `;
    } catch {
      window.location.href = '/login';
    }
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      logoutBtn.disabled = true;
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    });
  }

  loadAccount();
})();
