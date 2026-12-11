(() => {
  const screensaver = document.querySelector('#idle-screensaver');
  const setting = document.querySelector('#screensaver-enabled');
  if (!screensaver?.showModal || !setting) return;

  const image = screensaver.querySelector('img');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'dwatson-site-screensaver';
  const idleDelay = 3 * 60 * 1000;
  let lastActivity = Date.now();
  let timer;
  let frame;
  let startedAt;
  let suppressClick = false;

  function readEnabled() {
    try {
      return localStorage.getItem(storageKey) !== 'off';
    } catch {
      return true;
    }
  }

  function bounce(distance, limit) {
    if (limit <= 0) return 0;
    const traveled = distance % (2 * limit);
    return Math.min(traveled, 2 * limit - traveled);
  }

  function render(time) {
    startedAt ??= time;
    const elapsed = (time - startedAt) / 1000;
    const maxX = Math.max(0, screensaver.clientWidth - image.offsetWidth);
    const maxY = Math.max(0, screensaver.clientHeight - image.offsetHeight);
    const x = reducedMotion.matches ? maxX / 2 : bounce(maxX / 2 + elapsed * 73, maxX);
    const y = reducedMotion.matches ? maxY / 2 : bounce(maxY / 2 + elapsed * 59, maxY);
    image.style.transform = `translate(${x}px, ${y}px)`;
    if (!reducedMotion.matches) frame = requestAnimationFrame(render);
  }

  function restartAnimation() {
    cancelAnimationFrame(frame);
    startedAt = undefined;
    if (screensaver.open) render(performance.now());
  }

  function checkIdle() {
    clearTimeout(timer);
    if (!setting.checked || screensaver.open) return;

    const remaining = idleDelay - (Date.now() - lastActivity);
    if (remaining > 0) {
      timer = setTimeout(checkIdle, remaining);
      return;
    }

    // A modal enters the top layer above any settings dialog already open.
    screensaver.showModal();
    restartAnimation();
  }

  function recordActivity() {
    lastActivity = Date.now();
    if (screensaver.open) {
      cancelAnimationFrame(frame);
      screensaver.close();
    }
    checkIdle();
  }

  function handleActivity(event) {
    if (!event.isTrusted) return;

    if (event.type === 'pointerdown' || event.type === 'keydown') {
      suppressClick = false;
    }
    if (event.type === 'click' && suppressClick) {
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (screensaver.open) {
      suppressClick = event.type === 'pointerdown';
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    }
    recordActivity();
  }

  setting.checked = readEnabled();
  setting.addEventListener('change', () => {
    try {
      localStorage.setItem(storageKey, setting.checked ? 'on' : 'off');
    } catch {
      // The checkbox still works for this visit.
    }
    recordActivity();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) {
      setting.checked = readEnabled();
      if (setting.checked) checkIdle();
      else recordActivity();
    }
  });
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'click']) {
    window.addEventListener(type, handleActivity, { capture: true, passive: false });
  }
  screensaver.addEventListener('cancel', (event) => {
    event.preventDefault();
    recordActivity();
  });
  reducedMotion.addEventListener('change', restartAnimation);
  window.addEventListener('resize', restartAnimation);
  window.addEventListener('pageshow', checkIdle);
  document.addEventListener('visibilitychange', checkIdle);

  checkIdle();
})();
