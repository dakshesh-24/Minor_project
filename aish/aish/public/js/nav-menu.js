(function () {
  const nav = document.querySelector('.nav');
  if (!nav) return;

  const links = nav.querySelector('.nav__links');
  if (!links) return;

  let button = nav.querySelector('.nav__hamburger');
  if (!button) {
    button = document.createElement('button');
    button.className = 'nav__hamburger';
    button.type = 'button';
    button.title = 'Menu';
    button.setAttribute('aria-label', 'Open menu');
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>';
    links.insertAdjacentElement('afterend', button);
  }

  if (button.dataset.navMenuBound === 'true') return;
  button.dataset.navMenuBound = 'true';

  function setOpen(open) {
    nav.classList.toggle('menu-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(!nav.classList.contains('menu-open'));
  });

  links.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));
  });

  async function syncAuthLink() {
    const existing = links.querySelector('[data-auth-link]');
    if (existing) existing.remove();

    const authLink = document.createElement('a');
    authLink.dataset.authLink = 'true';
    try {
      const response = await fetch('/api/auth/me');
      const data = await response.json();
      if (response.ok && data.user) {
        authLink.href = '/account';
        authLink.textContent = 'Account';
      } else {
        authLink.href = '/login';
        authLink.textContent = 'Login';
      }
    } catch {
      authLink.href = '/login';
      authLink.textContent = 'Login';
    }

    authLink.addEventListener('click', () => setOpen(false));
    links.appendChild(authLink);
  }

  document.addEventListener('click', (event) => {
    if (!nav.contains(event.target)) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });

  syncAuthLink();
})();
