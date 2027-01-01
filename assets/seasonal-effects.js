(() => {
  const now = new Date();
  const day = (now.getMonth() + 1) * 100 + now.getDate();
  const override = new URLSearchParams(window.location.search).get('effect');
  const supported = ['snow', 'confetti', 'fireworks', 'petals', 'fireflies', 'leaves', 'none'];
  const preview = supported.includes(override);
  // All dates use the visitor's local calendar. New Year and July 4 take precedence over their seasonal effects.
  function scheduledEffect() {
    if (day === 1231 || day === 101) return 'confetti';
    if (day >= 1201 || day <= 106) return 'snow';
    if (day >= 320 && day <= 415) return 'petals';
    if (day === 704) return 'fireworks';
    if (day >= 621 && day <= 731) return 'fireflies';
    if (day >= 1001 && day <= 1130) return 'leaves';
    return 'none';
  }
  let canvas;
  let context;
  let activeSelection;
  let stop = () => {};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  function updateEffect() {
    const preference = document.documentElement.dataset.effectPreference;
    const saved = supported.includes(preference);
    const explicit = preview || saved;
    const effect = preview ? override : saved ? preference : scheduledEffect();
    const selection = explicit ? effect : 'default:' + effect;
    if (selection === activeSelection) return;
    stop();
    stop = () => {};
    activeSelection = selection;
    if (canvas) delete canvas.dataset.effect;
    if (effect === 'none') return;
    canvas ??= document.querySelector('.seasonal-effect');
    context ??= canvas?.getContext('2d');
    if (!context) return;
    canvas.dataset.effect = effect;
    stop = effect === 'snow' ? startSnowfall()
      : effect === 'fireworks' ? startFireworks() : startParticles(effect, explicit);
  }

  document.addEventListener('site-settings-change', updateEffect);
  updateEffect();

  function startSnowfall() {
    const maxDepth = 22;
    const bankSpacing = 16;
    let frame = 0;
    let previousTime = 0;
    let width = 0;
    let height = 0;
    let flakes = [];
    let bank = new Float32Array(0);
    let bankPath;
    let bankFill;

    function shapeBank() {
      const path = new Path2D();
      const spacing = width / (bank.length - 1);
      path.moveTo(0, height - bank[0]);
      for (let i = 1; i < bank.length - 1; i++) {
        const midpoint = height - (bank[i] + bank[i + 1]) / 2;
        path.quadraticCurveTo(i * spacing, height - bank[i], (i + .5) * spacing, midpoint);
      }
      path.lineTo(width, height - bank[bank.length - 1]);
      path.lineTo(width, height);
      path.lineTo(0, height);
      path.closePath();
      return path;
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const density = Math.min(devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.scale(density, density);
      const columns = Math.max(2, Math.ceil(width / bankSpacing) + 1);
      if (bank.length !== columns) bank = new Float32Array(columns);
      bankPath = shapeBank();
      bankFill = context.createLinearGradient(0, height - maxDepth, 0, height);
      bankFill.addColorStop(0, '#fff');
      bankFill.addColorStop(1, '#c8d4ec');
      const count = Math.min(150, Math.ceil(width * height / 6200));
      flakes = Array.from({ length: count }, () => {
        const depth = Math.random();
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          radius: .85 + depth * 2.15,
          fall: 15 + depth * 30,
          drift: 5 + depth * 6,
          opacity: .28 + depth * .5,
          phase: Math.random() * 2 * Math.PI,
        };
      });
    }

    function draw(time) {
      const elapsed = previousTime ? Math.min((time - previousTime) / 1000, .05) : 0;
      previousTime = time;
      context.clearRect(0, 0, width, height);
      let bankChanged = false;
      for (const flake of flakes) {
        flake.phase += elapsed * .8;
        flake.x += (4 + Math.sin(flake.phase) * flake.drift) * elapsed;
        flake.y += flake.fall * elapsed;
        if (flake.x > width + flake.radius) flake.x = -flake.radius;
        if (flake.x < -flake.radius) flake.x = width + flake.radius;
        const column = Math.max(0, Math.min(bank.length - 1, Math.round(flake.x * (bank.length - 1) / width)));
        if (flake.y + flake.radius >= height - bank[column]) {
          for (let i = Math.max(0, column - 1); i <= Math.min(bank.length - 1, column + 1); i++) {
            const depth = Math.min(maxDepth, bank[i] + flake.radius * (i === column ? .8 : .35));
            if (bank[i] < maxDepth) {
              bank[i] = depth;
              bankChanged = true;
            }
          }
          flake.y = -flake.radius;
          flake.x = Math.random() * width;
        }

        context.beginPath();
        context.arc(flake.x, flake.y, flake.radius, 0, 2 * Math.PI);
        context.fillStyle = '#fff';
        context.globalAlpha = flake.opacity * .65;
        context.strokeStyle = '#7989b6';
        context.lineWidth = .65;
        context.stroke();
        context.globalAlpha = flake.opacity;
        context.fill();
      }
      if (bankChanged) bankPath = shapeBank();
      if (bankPath) {
        context.globalAlpha = .85;
        context.fillStyle = bankFill;
        context.fill(bankPath);
      }
      frame = requestAnimationFrame(draw);
    }

    function sync() {
      if (!motion.matches && !document.hidden) {
        if (!frame) frame = requestAnimationFrame(draw);
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        previousTime = 0;
        context.clearRect(0, 0, width, height);
      }
    }

    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      observer.disconnect();
      canvas.width = canvas.width;
    };
  }

  function startFireworks() {
    const palette = ['#df3446', '#fff6e6', '#387beb'];
    const launchDuration = .65;
    const sparkDuration = 1.9;
    const duration = 5;
    const bursts = [
      { start: 0, x: .25, y: .30 },
      { start: .65, x: .72, y: .25 },
      { start: 1.3, x: .50, y: .44 },
      { start: 2, x: .32, y: .22 },
      { start: 2.4, x: .74, y: .40 },
    ].map((burst, index) => ({
      ...burst,
      sparks: Array.from({ length: 42 }, (_, i) => ({
        angle: (i + Math.random() * .7) / 42 * Math.PI * 2,
        speed: .12 + Math.random() * .12,
        color: index < 3 ? palette[index] : palette[i % palette.length],
      })),
    }));
    let frame = 0;
    let previousTime = 0;
    let elapsed = 0;
    let width = 0;
    let height = 0;
    let finished = false;

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const density = Math.min(devicePixelRatio || 1, 2);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.scale(density, density);
    }

    function draw(time) {
      const dt = previousTime ? Math.min((time - previousTime) / 1000, .05) : 0;
      previousTime = time;
      elapsed += dt;
      context.clearRect(0, 0, width, height);
      if (elapsed >= duration) {
        finished = true;
        frame = 0;
        return;
      }

      const scale = Math.min(width, height);
      context.save();
      context.lineCap = 'round';
      for (const burst of bursts) {
        const age = elapsed - burst.start;
        if (age < 0 || age >= launchDuration + sparkDuration) continue;
        const x = burst.x * width;
        const y = burst.y * height;
        if (age < launchDuration) {
          const progress = age / launchDuration;
          const rocketY = height * .96 + (y - height * .96) * (1 - (1 - progress) ** 2);
          const tail = Math.max(2, scale * .045 * (1 - progress));
          context.globalAlpha = .8;
          context.strokeStyle = '#be8b45';
          context.lineWidth = 1.5;
          context.beginPath();
          context.moveTo(x, rocketY);
          context.lineTo(x, rocketY + tail);
          context.stroke();
          context.fillStyle = '#d5a95d';
          context.beginPath();
          context.arc(x, rocketY, 2.4, 0, Math.PI * 2);
          context.fill();
          continue;
        }

        const t = age - launchDuration;
        const progress = t / sparkDuration;
        const opacity = Math.sin(Math.min(1, progress * 8) * Math.PI / 2) * (1 - progress) ** 1.4;
        const travel = (1 - Math.exp(-2 * t)) / 2;
        const previous = Math.max(0, t - .065);
        const tailTravel = (1 - Math.exp(-2 * previous)) / 2;
        for (const spark of burst.sparks) {
          const vx = Math.cos(spark.angle) * spark.speed * scale * 2;
          const vy = Math.sin(spark.angle) * spark.speed * scale * 2;
          context.beginPath();
          context.moveTo(x + vx * tailTravel, y + vy * tailTravel + scale * .035 * previous ** 2);
          context.lineTo(x + vx * travel, y + vy * travel + scale * .035 * t ** 2);
          // A narrow outline keeps pale sparks visible against light backgrounds.
          context.globalAlpha = opacity * .5;
          context.strokeStyle = '#52627b';
          context.lineWidth = 3;
          context.stroke();
          context.globalAlpha = opacity;
          context.strokeStyle = spark.color;
          context.lineWidth = 1.8;
          context.stroke();
        }
      }
      context.restore();
      frame = requestAnimationFrame(draw);
    }

    function sync() {
      if (!finished && !motion.matches && !document.hidden) {
        if (!frame) frame = requestAnimationFrame(draw);
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        previousTime = 0;
        context.clearRect(0, 0, width, height);
      }
    }

    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      observer.disconnect();
      canvas.width = canvas.width;
    };
  }

  function startParticles(effect, explicit) {
    const confetti = effect === 'confetti';
    const fireflies = effect === 'fireflies';
    const petals = effect === 'petals';
    const darkTheme = fireflies && !explicit ? matchMedia('(prefers-color-scheme: dark)') : null;
    const palette = confetti ? ['#2059b5', '#709ee7', '#e6b64b', '#f5d989', '#9cb6d5']
      : petals ? ['#f3aebf', '#f7cad5', '#db91ab', '#e7b3d0']
      : ['#c87331', '#e4ac42', '#a74932', '#bd852c', '#b06442'];
    const duration = 5;
    let frame = 0;
    let previousTime = 0;
    let elapsed = 0;
    let width = 0;
    let height = 0;
    let particles = [];
    let finished = false;

    function canAnimate() {
      const dark = !darkTheme || (document.documentElement.dataset.theme ?? (darkTheme.matches ? 'dark' : 'light')) === 'dark';
      return !finished && !motion.matches && !document.hidden && dark;
    }

    function createParticle() {
      const depth = Math.random();
      return {
        x: Math.random() * width,
        y: confetti ? -Math.random() * height * .65 : Math.random() * height,
        size: confetti ? 3 + depth * 4 : fireflies ? 1.5 + depth * 1.5 : 4 + depth * 6,
        speed: confetti ? 90 + depth * 130 : fireflies ? 5 + depth * 9 : 12 + depth * 26,
        phase: Math.random() * Math.PI * 2,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - .5) * 2,
        opacity: .35 + depth * .35,
        color: palette[Math.floor(Math.random() * palette.length)],
      };
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const density = Math.min(devicePixelRatio || 1, 2);
      const oldWidth = width;
      const oldHeight = height;
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.scale(density, density);
      if (finished || !width || !height) return;
      if (!particles.length) {
        const count = Math.min(confetti ? 80 : fireflies ? 30 : 45,
          Math.max(12, Math.ceil(width * height / (confetti ? 14000 : fireflies ? 34000 : 25000))));
        particles = Array.from({ length: count }, createParticle);
      } else if (oldWidth && oldHeight) {
        for (const p of particles) {
          p.x *= width / oldWidth;
          p.y *= height / oldHeight;
        }
      }
    }

    function draw(time) {
      const dt = previousTime ? Math.min((time - previousTime) / 1000, .05) : 0;
      previousTime = time;
      elapsed += dt;
      context.clearRect(0, 0, width, height);
      if (confetti && elapsed >= duration) {
        finished = true;
        frame = 0;
        particles = [];
        return;
      }

      for (const p of particles) {
        p.phase += dt * .6;
        p.rotation += dt * p.spin;
        p.x += (Math.sin(p.phase) * (confetti ? 26 : 12) + (fireflies ? 0 : 3)) * dt;
        p.y += (fireflies ? Math.cos(p.phase) * p.speed : p.speed) * dt;
        if (!confetti) {
          const margin = p.size * 5;
          if (p.x > width + margin) p.x = -margin;
          if (p.x < -margin) p.x = width + margin;
          if (p.y > height + margin) {
            p.y = -margin;
            p.x = Math.random() * width;
          }
          if (fireflies && p.y < -margin) p.y = height + margin;
        }

        context.save();
        context.translate(p.x, p.y);
        if (fireflies) {
          const glow = .45 + .35 * Math.sin(p.phase);
          const radius = p.size * 4;
          const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
          gradient.addColorStop(0, '#fff3a4');
          gradient.addColorStop(.2, 'rgba(248, 218, 94, .7)');
          gradient.addColorStop(1, 'rgba(248, 218, 94, 0)');
          context.globalAlpha = p.opacity * glow;
          context.fillStyle = gradient;
          context.beginPath();
          context.arc(0, 0, radius, 0, Math.PI * 2);
          context.fill();
        } else {
          context.rotate(p.rotation);
          context.globalAlpha = p.opacity * (confetti ? Math.min(1, duration - elapsed) : 1);
          context.fillStyle = p.color;
          const s = p.size;
          if (confetti) {
            context.scale(.35 + .65 * Math.abs(Math.sin(p.phase * 3)), 1);
            context.fillRect(-s / 2, -s, s, s * 2);
          } else if (petals) {
            context.beginPath();
            context.moveTo(0, s);
            context.bezierCurveTo(-s * .85, s * .3, -s * 1.05, -s * .8, -s * .15, -s * 1.15);
            context.bezierCurveTo(s * .8, -s * 1.35, s * 1.02, -s * .25, 0, s);
            context.fill();
            context.beginPath();
            context.moveTo(0, s * .8);
            context.quadraticCurveTo(-s * .2, 0, -s * .12, -s * .65);
            context.strokeStyle = 'rgba(255, 239, 248, .55)';
            context.lineWidth = .55;
            context.stroke();
          } else {
            context.beginPath();
            context.moveTo(0, -s * 1.4);
            context.bezierCurveTo(s * 1.25, -s * .2, s * .9, s * .7, 0, s * 1.4);
            context.bezierCurveTo(-s * .9, s * .7, -s * 1.25, -s * .2, 0, -s * 1.4);
            context.fill();
            context.beginPath();
            context.moveTo(0, -s);
            context.lineTo(0, s * 1.65);
            context.strokeStyle = '#70422b';
            context.lineWidth = .65;
            context.stroke();
          }
        }
        context.restore();
      }
      frame = requestAnimationFrame(draw);
    }

    function sync() {
      if (canAnimate()) {
        if (!frame) frame = requestAnimationFrame(draw);
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        previousTime = 0;
        context.clearRect(0, 0, width, height);
      }
    }

    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    let themeObserver;
    if (darkTheme) {
      darkTheme.addEventListener('change', sync);
      themeObserver = new MutationObserver(sync);
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      darkTheme?.removeEventListener('change', sync);
      themeObserver?.disconnect();
      observer.disconnect();
      canvas.width = canvas.width;
    };
  }
})();
