(() => {
  const storageKey = 'dwatson-site-theme';
  const root = document.documentElement;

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
  }

  applyTheme(readTheme());

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.settings-button');
    const dialog = document.querySelector('#site-settings');
    if (!button || !dialog?.showModal) return;
    const theme = dialog.querySelector('form').elements.namedItem('theme');
    theme.value = readTheme();

    button.addEventListener('click', () => dialog.showModal());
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
