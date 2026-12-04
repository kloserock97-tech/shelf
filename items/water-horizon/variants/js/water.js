const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const segments = 48;
const step = 1 / 120;
const goal = 2000;
const start = 900;

class Surface {
  level = { value: start / goal, speed: 0 };
  tilt = { value: 0, speed: 0 };
  first = { value: 0, speed: 0 };
  second = { value: 0, speed: 0 };
  targetTilt = 0;
  targetFill = start / goal;
  force = 0;

  update(dt) {
    const spring = (state, target, frequency, damping, drive = 0) => {
      state.speed += ((target - state.value) * frequency ** 2 - 2 * damping * frequency * state.speed + drive) * dt;
      state.value += state.speed * dt;
    };
    spring(this.level, this.targetFill, 10, .84);
    spring(this.tilt, this.targetTilt, 10, .82);
    spring(this.first, 0, 12, .27, this.tilt.speed * 3 - this.force * 16);
    spring(this.second, 0, 19, .32, -this.tilt.speed * 1.6);
  }

  line(width, top, bottom, still) {
    const height = bottom - top;
    const fill = clamp(still ? this.targetFill : this.level.value, 0, 1);
    const shape = Array.from({ length: segments + 1 }, (_, i) => {
      const u = i / segments;
      return still ? 0 : (u - .5) * width * this.tilt.value
        + width * (this.first.value * Math.cos(Math.PI * u) + this.second.value * Math.cos(2 * Math.PI * u));
    });
    if (fill === 0 || fill === 1) return shape.map(() => fill ? top - 2 : bottom + 2);

    // Match the filled area after clipping the surface to the sides and bottom.
    let low = top - Math.max(...shape);
    let high = bottom - Math.min(...shape);
    for (let iteration = 0; iteration < 16; iteration++) {
      const y = (low + high) / 2;
      const depth = shape.reduce((sum, offset, i) =>
        sum + clamp(bottom - y - offset, 0, height) * (i === 0 || i === segments ? .5 : 1), 0);
      if (depth / segments > height * fill) low = y;
      else high = y;
    }
    return shape.map(offset => (low + high) / 2 + offset);
  }
}

export function mountWaterHorizon(container) {
  container.innerHTML = `
    <article class="water">
      <section class="water--panel" aria-label="Hydration">
        <canvas tabindex="0" aria-label="Water surface. Drag or use the left and right arrows to tilt."></canvas>
        <header class="water--head"><h1>Hydration</h1><p role="status"></p></header>
        <div class="water--actions">
          <button type="button" data-add="150">+ 150 ml</button>
          <button type="button" data-add="250">+ 250 ml</button>
          <button type="button" class="water--motion" aria-pressed="false">Enable tilt</button>
        </div>
      </section>
      <section class="water--history">
        <h2>Today</h2><p role="status">No additions in this session</p>
        <button type="button" data-reset>Reset demo</button>
      </section>
    </article>`;

  const canvas = container.querySelector('canvas');
  const panel = canvas.parentElement;
  const motion = container.querySelector('.water--motion');
  const status = container.querySelector('.water--head p');
  const history = container.querySelector('.water--history p');
  const add = [...container.querySelectorAll('[data-add]')];
  const ink = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const text = ink.getContext('2d');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const surface = new Surface();
  const locale = new Intl.NumberFormat(document.documentElement.lang || 'en');
  let amount = start;
  let width = 1, height = 1, scale = 1;
  let oldTime = 0, remainder = 0, frame = 0;
  let pointer, manualTilt = 0, sensorTilt = 0, sensorForce = 0, sensorTime = 0, orientationTime = -Infinity;
  let enabled = false, visible = true, manualUntil = 0, motionAttempt = 0;

  function updateAmount(next) {
    const previous = amount;
    amount = clamp(next, 0, goal);
    surface.targetFill = amount / goal;
    if (!media.matches) {
      const delta = (amount - previous) / goal;
      surface.first.speed += delta * 1.35;
      surface.second.speed -= delta * 1.0;
    }
    status.textContent = `${locale.format(amount)} of ${locale.format(goal)} ml · ${Math.round(100 * amount / goal)}%`;
    add.forEach(button => { button.disabled = amount >= goal; });
    if (media.matches) draw();
    else render();
  }

  function resize() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = ink.width = Math.round(width * scale);
    canvas.height = ink.height = Math.round(height * scale);
    draw();
  }

  function draw() {
    const top = height * .21;
    const bottom = height - 14;
    const line = surface.line(width, top, bottom, media.matches);
    const dx = width / segments;
    const fill = media.matches ? surface.targetFill : clamp(surface.level.value, 0, 1);
    const percent = `${Math.round(fill * 100)}%`;
    const fontSize = Math.min(96, width * .23);
    const labelY = clamp(line[Math.round(segments * .30)] + fontSize * .32, height * .42, height - 90);
    const wet = new Path2D();
    const edge = new Path2D();
    const trace = path => line.forEach((y, i) => i === 0 ? path.moveTo(0, y) : path.lineTo(i * dx, y));
    trace(wet);
    wet.lineTo(width, height + 2);
    wet.lineTo(0, height + 2);
    wet.closePath();
    trace(edge);

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const air = ctx.createLinearGradient(0, 0, width * .85, height);
    air.addColorStop(0, '#062a37');
    air.addColorStop(.59, '#104957');
    air.addColorStop(1, '#396b6a');
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, width, height);

    text.setTransform(scale, 0, 0, scale, 0, 0);
    text.clearRect(0, 0, width, height);
    text.font = `500 ${fontSize}px system-ui`;
    text.letterSpacing = '-0.07em';
    text.fillStyle = '#f2fffc';
    text.fillText(percent, 24, labelY);
    ctx.drawImage(ink, 0, 0, width, height);

    ctx.save();
    ctx.clip(wet);
    const depth = ctx.createLinearGradient(0, top, width * .35, height);
    depth.addColorStop(0, '#239995');
    depth.addColorStop(.55, '#18787f');
    depth.addColorStop(1, '#76b6ab');
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, width, height);

    // Draw the number through the same surface that defines the water mask.
    ctx.globalAlpha = .88;
    for (let i = 0; i < segments; i++) {
      const x = i * dx;
      if (x > 24 + fontSize * 2.4) break;
      const y = clamp(Math.min(line[i], line[i + 1]), 0, height);
      const bend = clamp((line[i + 1] - line[Math.max(0, i - 1)]) / dx, -2, 2);
      const reach = 28;
      for (let offset = 0; offset < reach; offset += 4) {
        const row = y + offset;
        if (row >= height) break;
        const band = Math.min(4, height - row, reach - offset);
        const falloff = (1 - offset / reach) ** 2;
        const shift = media.matches ? 0 : falloff * (bend * -5 + Math.sin(i * .39 + surface.second.value * 16) * 3);
        const sourceX = clamp(x + shift, 0, width - dx);
        ctx.drawImage(ink, sourceX * scale, row * scale, dx * scale, band * scale, x, row, dx, band);
      }
      const deep = Math.min(height, y + reach);
      if (deep < height) ctx.drawImage(ink, x * scale, deep * scale, dx * scale, (height - deep) * scale, x, deep, dx + .2, height - deep);
    }
    ctx.globalAlpha = 1;
    ctx.translate(0, 5);
    ctx.strokeStyle = '#80f8ed32';
    ctx.lineWidth = 9;
    ctx.stroke(edge);
    ctx.restore();
    if (fill > 0 && fill < 1) {
      ctx.strokeStyle = '#a5fff0aa';
      ctx.lineWidth = 1.1;
      ctx.stroke(edge);
    }
  }

  function render() {
    if (!frame && visible && !document.hidden && !media.matches) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || media.matches) return;
    remainder += oldTime ? Math.min(.05, (now - oldTime) / 1000) : step;
    oldTime = now;
    const fresh = enabled && now - sensorTime < 500;
    const manual = pointer !== undefined || now < manualUntil;
    surface.targetTilt = manual ? manualTilt : fresh ? sensorTilt : 0;
    surface.force = !manual && fresh ? sensorForce : 0;
    while (remainder >= step) {
      surface.update(step);
      remainder -= step;
    }
    draw();
    const active = [surface.level, surface.tilt, surface.first, surface.second].some(state => Math.abs(state.speed) > .001)
      || Math.abs(surface.level.value - surface.targetFill) > .0001
      || Math.abs(surface.tilt.value - surface.targetTilt) > .0001
      || Math.abs(surface.first.value) + Math.abs(surface.second.value) > .0001;
    if (fresh || manual || active) render();
    else oldTime = remainder = 0;
  }

  function updateGravity(x, y, push = 0) {
    if (![x, y, push].every(Number.isFinite)) return;
    const uprightness = clamp((Math.hypot(x, y) - .12) / .35, 0, 1);
    sensorTilt = clamp(-x / Math.max(.36, y), -1.65, 1.65) * uprightness;
    sensorForce = clamp(push, -1, 1);
    sensorTime = performance.now();
    clearTimeout(motionAttempt);
    motion.textContent = 'Tilt on';
    render();
  }

  function rotate(x, y) {
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
    return [x * Math.cos(angle) + y * Math.sin(angle), y * Math.cos(angle) - x * Math.sin(angle)];
  }

  function onMotion(event) {
    const raw = event.accelerationIncludingGravity;
    const linear = event.acceleration;
    if (![raw?.x, raw?.y, linear?.x, linear?.y].every(Number.isFinite)) return;
    const [x, y] = rotate((linear.x - raw.x) / 9.81, (raw.y - linear.y) / 9.81);
    const [push] = rotate(linear.x / 9.81, -linear.y / 9.81);
    sensorForce = clamp(push, -1, 1);
    if (performance.now() - orientationTime >= 300) updateGravity(x, y, push);
  }

  function onOrientation(event) {
    if (![event.beta, event.gamma].every(Number.isFinite)) return;
    orientationTime = performance.now();
    const beta = event.beta * Math.PI / 180;
    const gamma = event.gamma * Math.PI / 180;
    updateGravity(...rotate(Math.cos(beta) * Math.sin(gamma), Math.sin(beta)), sensorForce);
  }

  function stopMotion() {
    clearTimeout(motionAttempt);
    removeEventListener('devicemotion', onMotion);
    removeEventListener('deviceorientation', onOrientation);
    enabled = false;
    sensorTime = sensorForce = 0;
    orientationTime = -Infinity;
    motion.textContent = 'Enable tilt';
    motion.setAttribute('aria-pressed', 'false');
    render();
  }

  motion.addEventListener('click', async () => {
    if (enabled) return stopMotion();
    motion.disabled = true;
    const sources = [[window.DeviceMotionEvent, 'devicemotion', onMotion], [window.DeviceOrientationEvent, 'deviceorientation', onOrientation]];
    const allowed = await Promise.all(sources.map(async ([api]) => {
      try { return !!api && (!api.requestPermission || (await api.requestPermission()) === 'granted'); }
      catch { return false; }
    }));
    if (options.signal.aborted) return;
    sources.forEach(([, type, handler], index) => {
      if (allowed[index]) addEventListener(type, handler, options);
    });
    enabled = allowed.some(Boolean);
    motion.setAttribute('aria-pressed', String(enabled));
    motion.textContent = enabled ? 'Waiting for tilt…' : 'Drag to tilt';
    motion.disabled = media.matches;
    if (enabled) motionAttempt = setTimeout(() => {
      stopMotion();
      motion.textContent = 'Drag to tilt';
    }, 1600);
  }, options);

  add.forEach(button => button.addEventListener('click', () => {
    const previous = amount;
    updateAmount(amount + Number(button.dataset.add));
    history.textContent = `Last added · +${amount - previous} ml`;
  }, options));

  container.querySelector('[data-reset]').addEventListener('click', () => {
    updateAmount(start);
    history.textContent = 'No additions in this session';
  }, options);

  const drag = event => {
    manualTilt = clamp((event.clientX - canvas.getBoundingClientRect().left) / width - .5, -.5, .5) * 2.4;
    render();
  };
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || media.matches) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    drag(event);
  }, options);
  canvas.addEventListener('pointermove', event => { if (pointer === event.pointerId) drag(event); }, options);
  canvas.addEventListener('lostpointercapture', () => { pointer = undefined; render(); }, options);
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key) || media.matches) return;
    event.preventDefault();
    manualTilt = event.key === 'Escape' ? 0 : event.key === 'ArrowLeft' ? .85 : -.85;
    manualUntil = performance.now() + 1400;
    render();
  }, options);

  const observer = new ResizeObserver(resize);
  observer.observe(panel);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    oldTime = remainder = 0;
    render();
  });
  visibility.observe(panel);
  document.addEventListener('visibilitychange', () => { oldTime = remainder = 0; render(); }, options);
  const reduce = () => {
    if (media.matches) {
      stopMotion();
      cancelAnimationFrame(frame);
      frame = 0;
      pointer = undefined;
      manualUntil = 0;
      for (const state of [surface.level, surface.tilt, surface.first, surface.second]) state.value = state.speed = 0;
      surface.level.value = surface.targetFill;
      oldTime = remainder = 0;
    }
    motion.disabled = media.matches;
    draw();
    render();
  };
  media.addEventListener('change', reduce, options);
  updateAmount(start);
  resize();
  reduce();
  return () => {
    listeners.abort();
    observer.disconnect();
    visibility.disconnect();
    clearTimeout(motionAttempt);
    cancelAnimationFrame(frame);
    container.replaceChildren();
  };
}
