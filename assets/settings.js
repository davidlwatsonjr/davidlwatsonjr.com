(() => {
  const keys = {
    theme: 'dwatson-site-theme',
    effect: 'dwatson-site-effect',
    timeout: 'dwatson-site-screensaver-timeout',
    legacyTimeout: 'dwatson-site-screensaver',
  };
  const themes = ['system', 'light', 'dark'];
  const effects = ['default', 'confetti', 'petals', 'fireflies', 'fireworks', 'birthday', 'leaves', 'halloween', 'thanksgiving', 'snow', 'rain', 'none'];
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  const preview = new URLSearchParams(window.location.search).get('effect');

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, String(value)); } catch {
      // Preferences still apply for this visit.
    }
  }

  function validTimeout(value) {
    return Number.isInteger(value) && value >= 0 && value <= 1440;
  }

  function readTimeout() {
    const stored = read(keys.timeout);
    if (stored !== null) {
      return /^\d+$/.test(stored) && validTimeout(Number(stored)) ? Number(stored) : 3;
    }
    const legacy = read(keys.legacyTimeout);
    const timeout = legacy === 'off' ? 0 : 3;
    if (legacy === 'off' || legacy === 'on') save(keys.timeout, timeout);
    return timeout;
  }

  function readChoice(key, choices) {
    const value = read(key);
    return choices.includes(value) ? value : choices[0];
  }

  let theme = readChoice(keys.theme, themes);
  let effect = readChoice(keys.effect, effects);
  let timeout = readTimeout();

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

  function applyTheme() {
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
    const effectiveTheme = root.dataset.theme ?? (systemTheme.matches ? 'dark' : 'light');
    if (themeColor) themeColor.content = themeColor.dataset[effectiveTheme];
  }

  function applyPreferences() {
    applyTheme();
    root.dataset.effectPreference = effect;
    root.dataset.screensaverTimeout = String(timeout);
    document.dispatchEvent(new Event('site-settings-change'));
  }

  applyPreferences();
  systemTheme.addEventListener('change', applyTheme);

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.settings-button');
    const dialog = document.querySelector('#site-settings');
    if (!button || !dialog?.showModal) return;
    const form = dialog.querySelector('form');
    const themeField = form.elements.namedItem('theme');
    const effectField = form.elements.namedItem('effect');
    const timeoutField = form.elements.namedItem('screensaverTimeout');
    const overrideHelp = document.getElementById('effect-override');
    if (overrideHelp) overrideHelp.hidden = !effects.slice(1).includes(preview);

    function syncFields() {
      themeField.value = theme;
      if (effectField) effectField.value = effect;
      if (timeoutField) timeoutField.value = String(timeout);
    }

    function updateTimeout() {
      if (!timeoutField) return;
      const value = timeoutField.valueAsNumber;
      if (!validTimeout(value)) {
        timeoutField.reportValidity();
        return;
      }
      if (value !== timeout) {
        timeout = value;
        save(keys.timeout, timeout);
        applyPreferences();
      }
      timeoutField.value = String(timeout);
    }

    syncFields();
    let unlock;
    let releaseBack;
    let backdropPress = false;
    function outside(event) {
      const rect = dialog.getBoundingClientRect();
      return event.target === dialog &&
        (event.clientX < rect.left || event.clientX > rect.right ||
         event.clientY < rect.top || event.clientY > rect.bottom);
    }
    dialog.querySelector('.settings-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('pointerdown', event => { backdropPress = event.button === 0 && outside(event); });
    dialog.addEventListener('pointercancel', () => { backdropPress = false; });
    dialog.addEventListener('click', event => {
      if (backdropPress && outside(event)) dialog.close();
      backdropPress = false;
    });
    button.addEventListener('click', () => {
      if (dialog.open) return;
      syncFields();
      unlock = lockPageScroll();
      dialog.showModal();
      releaseBack = window.siteModalHistory?.register(() => dialog.close(), () => dialog.open);
    });
    dialog.addEventListener('close', () => {
      releaseBack?.();
      releaseBack = undefined;
      backdropPress = false;
      unlock?.();
      unlock = undefined;
      syncFields();
    });
    themeField.addEventListener('change', () => {
      if (!themes.includes(themeField.value)) return;
      theme = themeField.value;
      save(keys.theme, theme);
      applyPreferences();
    });
    effectField?.addEventListener('change', () => {
      if (!effects.includes(effectField.value)) return;
      effect = effectField.value;
      save(keys.effect, effect);
      applyPreferences();
    });
    timeoutField?.addEventListener('change', updateTimeout);
    form.addEventListener('submit', updateTimeout);
    window.addEventListener('storage', (event) => {
      if (event.key === keys.theme || event.key === null) theme = readChoice(keys.theme, themes);
      if (event.key === keys.effect || event.key === null) effect = readChoice(keys.effect, effects);
      if ([keys.timeout, keys.legacyTimeout, null].includes(event.key)) timeout = readTimeout();
      if (event.key === null || Object.values(keys).includes(event.key)) {
        syncFields();
        applyPreferences();
      }
    });

    button.hidden = false;
  });
})();
