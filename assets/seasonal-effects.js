(() => {
  const now = new Date();
  const day = (now.getMonth() + 1) * 100 + now.getDate();
  const override = new URLSearchParams(window.location.search).get('effect');
  const supported = ['confetti', 'petals', 'fireflies', 'fireworks', 'birthday', 'leaves', 'halloween', 'thanksgiving', 'snow', 'rain', 'none'];
  const preview = supported.includes(override);
  // Holiday dates use the visitor's local calendar and take precedence over seasonal ranges.
  function scheduledEffect() {
    if (day === 1231 || day === 101) return 'confetti';
    if (day >= 1201 || day <= 106) return 'snow';
    if (day >= 320 && day <= 415) return 'petals';
    if (day === 704) return 'fireworks';
    if (day >= 621 && day <= 731) return 'fireflies';
    if (day === 828) return 'birthday';
    if (day === 1031) return 'halloween';
    if (day >= 1122 && day <= 1128 && now.getDay() === 4) return 'thanksgiving';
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
    const effect = preview ? override : saved ? preference : document.documentElement.dataset.defaultEffect || scheduledEffect();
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
      : effect === 'fireworks' ? startFireworks()
      : ['birthday', 'halloween', 'thanksgiving'].includes(effect) ? startHoliday(effect)
      : startParticles(effect, explicit);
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

  function startHoliday(effect) {
    const birthday = effect === 'birthday';
    const halloween = effect === 'halloween';
    const duration = 5;
    const kinds = birthday ? ['balloon', 'confetti', 'confetti']
      : halloween ? ['jack', 'bat'] : ['pumpkin', 'acorn', 'maple'];
    const balloonColors = ['#2059b5', '#709ee7', '#f2c04f', '#e97794', '#75c4b1'];
    const particles = Array.from({ length: birthday ? 45 : 24 }, (_, index) => ({
      kind: kinds[index % kinds.length],
      x: Math.random(),
      y: Math.random(),
      size: .75 + Math.random() * .5,
      phase: Math.random() * Math.PI * 2,
      speed: .75 + Math.random() * .5,
      color: balloonColors[index % balloonColors.length],
      confettiColor: index % 2 ? '#fff' : '#2059b5',
    }));
    let frame = 0;
    let previousTime = 0;
    let elapsed = 0;
    let width = 0;
    let height = 0;
    let finished = false;

    // Shapes use unit coordinates, scaled per particle; outlines keep silhouettes
    // and pale confetti legible without a background or flashing.
    function ellipse(x, y, rx, ry, color, outline, rotation = 0) {
      context.beginPath();
      context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
      if (outline) {
        context.strokeStyle = outline;
        context.stroke();
      }
    }

    function polygon(points, color, outline) {
      context.beginPath();
      context.moveTo(...points[0]);
      for (const point of points.slice(1)) context.lineTo(...point);
      context.closePath();
      context.fillStyle = color;
      context.fill();
      if (outline) {
        context.strokeStyle = outline;
        context.stroke();
      }
    }

    function line(points, color) {
      context.beginPath();
      context.moveTo(...points[0]);
      for (const point of points.slice(1)) context.lineTo(...point);
      context.strokeStyle = color;
      context.stroke();
    }

    function pumpkin(jack) {
      line([[0, -.65], [.1, -1.05], [.35, -1.05]], '#517344');
      ellipse(-.5, 0, .55, .72, '#c95d20', '#80411e');
      ellipse(.5, 0, .55, .72, '#c95d20', '#80411e');
      ellipse(0, 0, .62, .77, '#f28c28', '#a45120');
      if (jack) {
        polygon([[-.65, -.12], [-.37, -.49], [-.15, -.12]], '#4b2921');
        polygon([[.15, -.12], [.37, -.49], [.65, -.12]], '#4b2921');
        polygon([[-.65, .13], [-.35, .4], [.35, .4], [.65, .13], [.18, .26], [0, .14], [-.18, .26]], '#4b2921');
      }
    }

    function bat(flap) {
      polygon([[-1.5, -.5 - flap], [-.7, -.62], [-.34, -.11], [-.22, -.62], [0, -.36],
        [.22, -.62], [.34, -.11], [.7, -.62], [1.5, -.5 - flap], [1.2, .35],
        [.73, .11], [.45, .62], [0, .40], [-.45, .62], [-.73, .11], [-1.2, .35]],
      '#303645', '#8892a9');
    }

    function acorn() {
      ellipse(0, .17, .61, .85, '#b77b3f', '#74482a');
      ellipse(0, -.28, .76, .43, '#81502c', '#5f391f');
      line([[0, -.65], [.17, -.95]], '#644021');
      line([[-.43, -.33], [-.2, -.48], [.04, -.33], [.27, -.48], [.48, -.33]], '#ae8150');
    }

    function maple() {
      polygon([[0, -1], [.15, -.48], [.52, -.7], [.43, -.15], [.96, -.3], [.63, .1],
        [.83, .35], [.19, .47], [.1, .8], [-.1, .8], [-.19, .47], [-.83, .35],
        [-.63, .1], [-.96, -.3], [-.43, -.15], [-.52, -.7], [-.15, -.48]],
      '#e5aa35', '#a96b25');
      line([[0, -.72], [0, .95]], '#ac6d28');
    }

    function balloon(color) {
      line([[0, .75], [.12, 1.2], [-.08, 1.7], [.09, 2.15]], '#697b92');
      ellipse(0, -.1, .75, 1, color, '#62748a');
      polygon([[-.15, .87], [.15, .87], [.24, 1.05], [-.24, 1.05]], color, '#62748a');
      ellipse(-.28, -.48, .10, .27, '#ffffff', null, .35);
    }

    function confetti(color) {
      polygon([[-.45, -.8], [.45, -.8], [.45, .8], [-.45, .8]], color, '#62748a');
    }

    function turkey() {
      // One unhurried crossing every 30 seconds, facing the direction of travel.
      const crossing = elapsed % 30;
      if (crossing >= 9 || width < 60 || height < 60) return;
      const x = -36 + (width + 72) * crossing / 9;
      context.save();
      context.translate(x, height - 25);
      context.scale(15, 15);
      context.globalAlpha = .8;
      context.lineWidth = .075;
      for (let i = 0; i < 7; i++) {
        const angle = -Math.PI + i * Math.PI / 6;
        ellipse(-.5 + Math.cos(angle) * .74, Math.sin(angle) * .74 - .16,
          .24, .62, ['#a95028', '#be7335', '#e1a544'][i % 3], '#74482a', angle + Math.PI / 2);
      }
      ellipse(.08, .05, .72, .51, '#744b32', '#503322');
      ellipse(.58, -.55, .23, .48, '#9d6a42', '#69452e', .15);
      ellipse(.73, -.89, .25, .24, '#b55d48', '#74482a');
      polygon([[.92, -.93], [1.23, -.82], [.92, -.74]], '#e9af36');
      ellipse(.83, -.94, .045, .045, '#31271f');
      ellipse(.79, -.65, .11, .21, '#b74636');
      const stride = Math.sin(elapsed * 8) * .23;
      line([[-.18, .44], [-.18 + stride, .88], [.04 + stride, .88]], '#a86b2d');
      line([[.30, .44], [.30 - stride, .88], [.52 - stride, .88]], '#a86b2d');
      context.restore();
    }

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
      if (birthday && elapsed >= duration) {
        finished = true;
        frame = 0;
        return;
      }

      const scale = Math.min(1, width / 500) * .35 + .65;
      for (const p of particles) {
        const sway = Math.sin(elapsed * .9 + p.phase);
        const horizontal = p.kind === 'bat';
        const rising = p.kind === 'balloon';
        const speed = p.speed * (horizontal ? .055 : .045);
        const x = horizontal ? ((p.x + elapsed * speed) % 1) * (width + 80) - 40
          : p.x * width + sway * 14;
        const y = birthday
          ? (rising ? .6 + p.y * .6 - elapsed * .25 * p.speed : p.y * .8 + elapsed * .21 * p.speed) * height
          : horizontal ? p.y * height + sway * 12
            : ((p.y + elapsed * speed) % 1) * (height + 64) - 32;

        const size = scale * p.size * (rising ? 15 : p.kind === 'confetti' ? 4 : 10);
        context.save();
        context.translate(x, y);
        context.scale(size, size);
        context.rotate(horizontal || rising ? sway * .13 : sway * .35);
        context.lineWidth = .095;
        context.lineJoin = 'round';
        context.globalAlpha = (birthday ? Math.min(1, duration - elapsed) : 1) * .72;

        switch (p.kind) {
          case 'balloon': balloon(p.color); break;
          case 'confetti': confetti(p.confettiColor); break;
          case 'jack': pumpkin(true); break;
          case 'pumpkin': pumpkin(false); break;
          case 'bat': bat(Math.sin(elapsed * 5 + p.phase) * .24); break;
          case 'acorn': acorn(); break;
          case 'maple': maple(); break;
        }
        context.restore();
      }
      if (effect === 'thanksgiving') turkey();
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
    const rain = effect === 'rain';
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

    // Each drop becomes a small expanding ripple before recycling at the top.
    // Batch the streaks and rings in one path, without allocating per frame.
    function drawRain(dt) {
      context.beginPath();
      context.strokeStyle = 'rgba(88, 148, 193, .55)';
      context.lineWidth = 1.2;
      for (const drop of particles) {
        const ground = height - drop.offset;
        drop.y += drop.speed * dt;
        if (drop.y < ground) {
          context.moveTo(drop.x + 1, drop.y - drop.speed * .035);
          context.lineTo(drop.x, drop.y);
          continue;
        }
        const progress = (drop.y - ground) / (drop.speed * .24);
        if (progress >= 1) {
          drop.y = 0;
          drop.x = Math.random() * width;
          continue;
        }
        const radius = 1 + 5 * progress;
        context.moveTo(drop.x + radius, ground);
        context.ellipse(drop.x, ground, radius, radius * .28, 0, 0, Math.PI * 2);
      }
      context.stroke();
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
      if (rain) {
        const count = Math.min(96, Math.max(16, Math.ceil(width * height / 13500)));
        particles = Array.from({ length: count }, () => ({
          x: Math.random() * width, y: Math.random() * height,
          speed: 185 + Math.random() * 105, offset: 3 + Math.random() * 14,
        }));
      } else if (!particles.length) {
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

      if (rain) {
        drawRain(dt);
        frame = requestAnimationFrame(draw);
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
