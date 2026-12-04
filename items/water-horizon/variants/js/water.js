const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const goal = 2000;
const start = 900;

export function mountWaterHorizon(container) {
  container.innerHTML = `
    <article class="water">
      <section class="water--panel" aria-label="Hydration">
        <canvas tabindex="0" aria-label="Water surface. Tap or pull near the water at either wall. Drag in the center or use the arrow keys to tilt."></canvas>
        <header class="water--head"><h1>Water</h1><p role="status">today: <strong></strong> of 2,000 <span class="unit">ml</span></p></header>
        <div class="water--actions">
          <button type="button" data-add="150" aria-label="+ 150 ml"><span class="plus" aria-hidden="true">+</span>150 ml</button>
          <button type="button" data-add="250" aria-label="+ 250 ml"><span class="plus" aria-hidden="true">+</span>250 ml</button>
          <button type="button" data-custom>Custom</button>
        </div>
      </section>
      <section class="water--history">
        <h2>Today</h2><p role="status">No additions in this session</p>
        <p class="water--hint">Touch the waterline at either wall and pull.</p>
        <button type="button" class="water--motion" aria-pressed="false">Enable tilt</button>
        <button type="button" data-camera aria-pressed="false" title="Use the camera to measure laptop tilt locally">Camera tilt</button>
        <button type="button" data-rock>Rock water</button>
        <button type="button" data-reset>Reset demo</button>
      </section>
      <dialog aria-label="Custom amount"><form method="dialog">
        <label>Amount in ml<input type="number" min="1" max="2000" step="1" required></label>
        <button type="submit">Add water</button> <button type="button" data-cancel>Cancel</button>
      </form></dialog>
    </article>`;

  const canvas = container.querySelector('canvas');
  const panel = canvas.parentElement;
  const motion = container.querySelector('.water--motion');
  const rock = container.querySelector('[data-rock]');
  const status = container.querySelector('.water--head strong');
  const history = container.querySelector('.water--history p');
  const add = [...container.querySelectorAll('[data-add]')];

  const custom = container.querySelector('[data-custom]');
  const dialog = container.querySelector('dialog');
  const input = dialog.querySelector('input');
  const hint = container.querySelector('.water--hint');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const surface = window.createWaterSurface(canvas, start / goal);
  const locale = new Intl.NumberFormat(document.documentElement.lang || 'en');
  let amount = start;
  let manualUntil = 0, manualTimer = 0, rockFrame = 0;
  let sensorTilt = 0, sensorForce = 0, sensorLight = 0, orientationTime = -Infinity;
  const desktopInput = matchMedia('(pointer: fine)');
  let gravitySensor, neutralX, lastMotionTime = -Infinity;
  const camera = container.querySelector('[data-camera]');
  camera.hidden = !navigator.mediaDevices?.getUserMedia;
  let cameraSession;
  const defaultHint = hint.textContent;
  let enabled = false, visible = true, motionAttempt = 0;

  function updateAmount(next) {
    amount = clamp(next, 0, goal);
    surface.setFill(amount / goal);
    status.textContent = locale.format(amount);
    custom.disabled = amount >= goal;
    add.forEach(button => { button.disabled = amount >= goal; });
  }

  // Keep the optical image inside the measured gap even at full volume or text zoom.
  const header = container.querySelector('.water--head');
  const actions = container.querySelector('.water--actions');
  const layout = new ResizeObserver(() => {
    surface.setLabelBounds(header.offsetTop + header.offsetHeight + 12, actions.offsetTop - 8);
  });
  [header, actions, panel].forEach(element => layout.observe(element));

  function restoreSensor() {
    surface.setMotion(enabled || cameraSession ? sensorTilt : 0, enabled ? sensorForce : 0, enabled ? sensorLight : 0);
  }

  function updateGravity(x, y, push = 0, incidence = 0) {
    if (![x, y, push].every(Number.isFinite)) return;
    const uprightness = clamp((Math.hypot(x, y) - .12) / .35, 0, 1);
    // Laptop sensors usually sit in the base, nearly parallel to the desk.
    // Calibrate its roll against gravity instead of suppressing flat readings.
    if (desktopInput.matches) {
      neutralX ??= x;
      sensorTilt = clamp((neutralX - x) * 2.9, -1.65, 1.65);
    } else sensorTilt = clamp(-x / Math.max(.36, y), -1.65, 1.65) * uprightness;
    sensorForce = clamp(push, -1, 1);
    sensorLight = incidence;
    clearTimeout(motionAttempt);
    if (motion.textContent !== 'Tilt on') {
      motion.textContent = 'Tilt on';
      hint.textContent = 'Tilt your device left or right to move the water.';
    }
    if (performance.now() >= manualUntil) restoreSensor();
  }

  function rotate(x, y) {
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
    return [x * Math.cos(angle) + y * Math.sin(angle), y * Math.cos(angle) - x * Math.sin(angle)];
  }

  function onMotion(event) {
    const raw = event.accelerationIncludingGravity;
    const linear = event.acceleration;
    if (![raw?.x, raw?.y].every(Number.isFinite)) return;
    lastMotionTime = performance.now();
    const ax = Number.isFinite(linear?.x) ? linear.x : 0;
    const ay = Number.isFinite(linear?.y) ? linear.y : 0;
    const [x, y] = rotate((ax - raw.x) / 9.81, (raw.y - ay) / 9.81);
    const [push] = rotate(ax / 9.81, -ay / 9.81);
    sensorForce = clamp(push, -1, 1);
    if (lastMotionTime - orientationTime >= 300) updateGravity(x, y, push, (raw.z || 0) / 9.81);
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
    gravitySensor?.stop();
    gravitySensor = undefined;
    neutralX = undefined;
    hint.textContent = defaultHint;
    lastMotionTime = -Infinity;
    enabled = false;
    sensorTilt = sensorForce = sensorLight = 0;
    orientationTime = -Infinity;
    motion.textContent = 'Enable tilt';
    motion.setAttribute('aria-pressed', 'false');
    restoreSensor();
  }

  function stopCamera() {
    cameraSession?.abort();
    cameraSession = undefined;
    camera.textContent = 'Camera tilt';
    camera.setAttribute('aria-pressed','false');
    hint.textContent = defaultHint;
    sensorTilt = 0;
    restoreSensor();
  }
  camera.addEventListener('click', async () => {
    if (cameraSession) return stopCamera();
    stopMotion();
    const session = new AbortController();
    cameraSession = session;
    camera.textContent = 'Stop camera';
    camera.setAttribute('aria-pressed','true');
    hint.textContent = 'Keep the laptop level and allow camera access to calibrate.';
    try {
      const {startCameraRoll} = await import('./camera-roll.js');
      if (session.signal.aborted) return;
      await startCameraRoll(value => {
        sensorTilt = clamp(value,-1.65,1.65);
        if (performance.now() >= manualUntil) restoreSensor();
      }, state => {
        if (state === 'ended') return stopCamera();
        const message = state === 'tracking' ? 'Tilt the laptop left or right. Camera processing stays on this device.'
          : 'Keep a textured, still background in view. Return the laptop to its starting angle to recover tracking.';
        if (hint.textContent !== message) hint.textContent = message;
      }, session.signal);
    } catch {
      if (session.signal.aborted) return;
      stopCamera();
      hint.textContent = 'Camera unavailable. Drag the water or use the arrow keys.';
    }
  }, options);
  motion.addEventListener('click', async () => {
    if (cameraSession) stopCamera();
    if (enabled) return stopMotion();
    motion.disabled = true;
    const sources = [[window.DeviceMotionEvent, 'devicemotion', onMotion], [window.DeviceOrientationEvent, 'deviceorientation', onOrientation]];
    const allowed = await Promise.all(sources.map(async ([api]) => {
      try { return !!api && (!api.requestPermission || (await api.requestPermission()) === 'granted'); }
      catch { return false; }
    }));
    if (options.signal.aborted || media.matches || cameraSession) { motion.disabled = media.matches; return; }
    sources.forEach(([, type, handler], index) => {
      if (allowed[index]) addEventListener(type, handler, options);
    });
    // Some laptop browsers expose gravity through Generic Sensor only.
    try {
      if (window.GravitySensor || window.Accelerometer) {
        const Sensor = window.GravitySensor || window.Accelerometer;
        const sensor = new Sensor({ frequency: 30 });
        sensor.onreading = () => {
          if (sensor !== gravitySensor || ![sensor.x, sensor.y, sensor.z].every(Number.isFinite)) return;
          if (performance.now() - Math.max(orientationTime, lastMotionTime) < 500) return;
          updateGravity(...rotate(-sensor.x / 9.81, sensor.y / 9.81), 0, sensor.z / 9.81);
        };
        sensor.onerror = () => { sensor.stop(); };
        sensor.start();
        gravitySensor = sensor;
      }
    } catch { /* Other permitted sources can still supply tilt. */ }
    enabled = allowed.some(Boolean) || !!gravitySensor;
    motion.setAttribute('aria-pressed', String(enabled));
    motion.textContent = enabled ? 'Waiting for tilt…' : 'Retry sensor';
    motion.disabled = media.matches;
    const noReadings = camera.hidden ? 'No tilt readings. Drag the water or use the arrow keys.' : 'No tilt readings from this browser. Use Camera tilt or drag the water.';
    if (!enabled) hint.textContent = noReadings;
    if (enabled) motionAttempt = setTimeout(() => {
      stopMotion();
      motion.textContent = 'Retry sensor';
      hint.textContent = noReadings;
    }, 3500);
  }, options);

  function addWater(value) {
    const previous = amount;
    updateAmount(amount + value);
    history.textContent = `Last added · +${amount - previous} ml`;
  }
  add.forEach(button => button.addEventListener('click', () => addWater(Number(button.dataset.add)), options));
  custom.addEventListener('click', () => {
    input.max = String(goal - amount);
    input.value = '';
    dialog.showModal();
  }, options);
  dialog.querySelector('form').addEventListener('submit', () => addWater(input.valueAsNumber), options);
  dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close(), options);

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

  surface.onInteract(() => {
    clearTimeout(manualTimer);
    cancelAnimationFrame(rockFrame);
    manualUntil = 0;
    restoreSensor();
  });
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

  const refreshVisibility = () => {
    surface.setActive(visible && !document.hidden);
    if (document.hidden && cameraSession) stopCamera();
  };
  window.addEventListener('pagehide', () => { if (cameraSession) stopCamera(); }, options);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refreshVisibility();
  });
  visibility.observe(panel);
  document.addEventListener('visibilitychange', refreshVisibility, options);
  const reduce = () => {
    if (media.matches) {
      stopCamera();
      stopMotion();
      manualUntil = 0;
      clearTimeout(manualTimer);
      cancelAnimationFrame(rockFrame);
    }
    camera.disabled = media.matches;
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
    layout.disconnect();
    stopCamera();
    stopMotion();
    clearTimeout(motionAttempt);
    clearTimeout(manualTimer);
    cancelAnimationFrame(rockFrame);
    surface.destroy();
    container.replaceChildren();
  };
}
