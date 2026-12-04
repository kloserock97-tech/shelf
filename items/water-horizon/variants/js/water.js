const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const goal = 2000;
const start = 900;

export function mountWaterHorizon(container) {
  container.innerHTML = `
    <article class="water">
      <section class="water--panel" aria-label="Hydration">
        <canvas tabindex="0" aria-label="Water surface. Drag or use the left and right arrows to tilt."></canvas>
        <header class="water--head"><h1>Water</h1><p role="status"></p></header>
        <div class="water--actions">
          <button type="button" data-add="150">+ 150 ml</button>
          <button type="button" data-add="250">+ 250 ml</button>
          <button type="button" class="water--motion" aria-pressed="false">Enable tilt</button>
        </div>
      </section>
      <section class="water--history">
        <h2>Today</h2><p role="status">No additions in this session</p>
        <button type="button" data-rock>Rock water</button>
        <button type="button" data-reset>Reset demo</button>
      </section>
    </article>`;

  const canvas = container.querySelector('canvas');
  const panel = canvas.parentElement;
  const motion = container.querySelector('.water--motion');
  const rock = container.querySelector('[data-rock]');
  const status = container.querySelector('.water--head p');
  const history = container.querySelector('.water--history p');
  const add = [...container.querySelectorAll('[data-add]')];

  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const surface = window.createWaterSurface(canvas, start / goal);
  const locale = new Intl.NumberFormat(document.documentElement.lang || 'en');
  let amount = start;
  let pointer, manualUntil = 0, manualTimer = 0, rockFrame = 0;
  let sensorTilt = 0, sensorForce = 0, sensorLight = 0, orientationTime = -Infinity;
  let enabled = false, visible = true, motionAttempt = 0;

  function updateAmount(next) {
    amount = clamp(next, 0, goal);
    surface.setFill(amount / goal);
    status.textContent = `${locale.format(amount)} of ${locale.format(goal)} ml · ${Math.round(100 * amount / goal)}%`;
    add.forEach(button => { button.disabled = amount >= goal; });
  }

  function restoreSensor() {
    surface.setMotion(enabled ? sensorTilt : 0, enabled ? sensorForce : 0, enabled ? sensorLight : 0);
  }

  function updateGravity(x, y, push = 0, incidence = 0) {
    if (![x, y, push].every(Number.isFinite)) return;
    const uprightness = clamp((Math.hypot(x, y) - .12) / .35, 0, 1);
    sensorTilt = clamp(-x / Math.max(.36, y), -1.65, 1.65) * uprightness;
    sensorForce = clamp(push, -1, 1);
    sensorLight = incidence;
    clearTimeout(motionAttempt);
    motion.textContent = 'Tilt on';
    if (pointer === undefined && performance.now() >= manualUntil) restoreSensor();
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
    updateGravity(...rotate(Math.cos(beta) * Math.sin(gamma), Math.sin(beta)), sensorForce, Math.cos(beta) * Math.cos(gamma));
  }

  function stopMotion() {
    clearTimeout(motionAttempt);
    removeEventListener('devicemotion', onMotion);
    removeEventListener('deviceorientation', onOrientation);
    enabled = false;
    sensorTilt = sensorForce = sensorLight = 0;
    orientationTime = -Infinity;
    motion.textContent = 'Enable tilt';
    motion.setAttribute('aria-pressed', 'false');
    restoreSensor();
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

  rock.addEventListener('click', () => {
    cancelAnimationFrame(rockFrame);
    clearTimeout(manualTimer);
    const startTime = performance.now();
    manualUntil = startTime + 2550;
    const rockWater = now => {
      const elapsed = (now - startTime) / 1000;
      if (elapsed >= 2.55) {
        restoreSensor();
        return;
      }
      const envelope = Math.min(1, elapsed * 4, (2.55 - elapsed) * 3);
      const input = .85 * envelope * Math.sin(elapsed * 5.0);
      surface.setMotion(input, 0, input * .66);
      rockFrame = requestAnimationFrame(rockWater);
    };
    rockFrame = requestAnimationFrame(rockWater);
  }, options);

  const drag = event => {
    const rect = canvas.getBoundingClientRect();
    const input = clamp((event.clientX - rect.left) / rect.width - .5, -.5, .5) * 2.6;
    surface.setMotion(input, 0, input * .55);
  };
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || media.matches) return;
    clearTimeout(manualTimer);
    cancelAnimationFrame(rockFrame);
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    drag(event);
  }, options);
  canvas.addEventListener('pointermove', event => { if (pointer === event.pointerId) drag(event); }, options);
  canvas.addEventListener('lostpointercapture', () => {
    pointer = undefined;
    manualUntil = 0;
    restoreSensor();
  }, options);
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key) || media.matches) return;
    event.preventDefault();
    cancelAnimationFrame(rockFrame);
    const input = event.key === 'Escape' ? 0 : event.key === 'ArrowLeft' ? .85 : -.85;
    manualUntil = performance.now() + 1400;
    surface.setMotion(input, 0, input * .55);
    clearTimeout(manualTimer);
    manualTimer = setTimeout(restoreSensor, 1400);
  }, options);

  const refreshVisibility = () => surface.setActive(visible && !document.hidden);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refreshVisibility();
  });
  visibility.observe(panel);
  document.addEventListener('visibilitychange', refreshVisibility, options);
  const reduce = () => {
    if (media.matches) {
      stopMotion();
      pointer = undefined;
      manualUntil = 0;
      clearTimeout(manualTimer);
      cancelAnimationFrame(rockFrame);
    }
    rock.disabled = media.matches;
    motion.disabled = media.matches;
    surface.setReduced(media.matches);
  };
  media.addEventListener('change', reduce, options);
  updateAmount(start);
  reduce();
  return () => {
    listeners.abort();
    visibility.disconnect();
    clearTimeout(motionAttempt);
    clearTimeout(manualTimer);
    cancelAnimationFrame(rockFrame);
    surface.destroy();
    container.replaceChildren();
  };
}
