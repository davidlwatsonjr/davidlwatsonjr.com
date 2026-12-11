(() => {
  const storageKey = 'dwatson-site-theme';
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

  function lockPageScroll() {
    const root = document.documentElement;
    const body = document.body;
    const x = window.scrollX;
    const y = window.scrollY;
    const overflow = root.style.overflow;
    const previous = { position: body.style.position, top: body.style.top, width: body.style.width };

    root.style.overflow = 'hidden';
    Object.assign(body.style, { position: 'fixed', top: `-${y}px`, width: '100%' });

    return () => {
      Object.assign(body.style, previous);
      root.style.overflow = overflow;
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
    };
  }

  function readTheme() {
    try {
      const theme = localStorage.getItem(storageKey);
      if (theme === 'light' || theme === 'dark') return theme;
    } catch {
      // Use the system setting when storage is unavailable.
    }
    return 'system';
  }

  function applyTheme(theme) {
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;

    const effectiveTheme = root.dataset.theme ?? (systemTheme.matches ? 'dark' : 'light');
    if (themeColor) themeColor.content = themeColor.dataset[effectiveTheme];
  }

  applyTheme(readTheme());
  systemTheme.addEventListener('change', () => {
    if (!root.dataset.theme) applyTheme('system');
  });

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.settings-button');
    const dialog = document.querySelector('#site-settings');
    if (!button || !dialog?.showModal) return;
    const theme = dialog.querySelector('form').elements.namedItem('theme');
    theme.value = readTheme();

    let unlock;
    button.addEventListener('click', () => {
      unlock = lockPageScroll();
      dialog.showModal();
    });
    dialog.addEventListener('close', () => {
      unlock?.();
      unlock = undefined;
    });
    dialog.addEventListener('change', () => {
      applyTheme(theme.value);
      try {
        localStorage.setItem(storageKey, theme.value);
      } catch {
        // Keep the selection for the current page.
      }
    });
    window.addEventListener('storage', (event) => {
      if (event.key === storageKey || event.key === null) {
        theme.value = readTheme();
        applyTheme(theme.value);
      }
    });

    button.hidden = false;
  });
})();
