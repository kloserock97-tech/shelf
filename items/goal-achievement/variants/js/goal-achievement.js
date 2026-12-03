import { createMedalRenderer } from './medal-renderer.js';

const walkingIcon = '<svg viewBox="0 0 32 36" fill="none" aria-hidden="true"><circle cx="19.6" cy="5.3" r="4.4" fill="currentColor"/><path d="M6.3 18.1c3.3-5.1 7.2-7.1 10.2-6.8 1.9.2 2.6 1.8 4 3.7 1.7 2.2 3.8 3.1 6 3.7M16.5 11.8l-3 10 7.1 4.4L24 34M12.7 24.8 8.4 34" stroke="currentColor" stroke-width="4.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const shareIcon = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 12V2m-3 3 3-3 3 3M6.5 8H5a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-1.5" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const closeIcon = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m6 6 8 8m0-8-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const fallback = new URL('./medal.webp', import.meta.url).href;
const fullTurn = Math.PI * 2;
const startingYaw = 0.12;
const particles = [
  [8, 17, 3, 7, -54, 0.75], [31, 13, 4, 8, -29, 0.72], [47, 18, 2, 3, 31, 0.4],
  [60, 15, 4, 7, 23, 0.83], [82, 23, 3, 6, -37, 0.64], [93, 17, 3, 6, 60, 0.55],
  [15, 30, 3, 4, 42, 0.35], [84, 32, 4, 7, 24, 0.58], [8, 42, 3, 4, 8, 0.37],
  [93, 43, 4, 8, 89, 0.8], [10, 56, 4, 7, 37, 0.71], [76, 47, 2, 3, 34, 0.37],
  [87, 59, 3, 6, -24, 0.65], [8, 65, 4, 7, 61, 0.5], [65, 66, 3, 7, 12, 0.5],
  [23, 75, 2, 3, 24, 0.28], [78, 72, 3, 4, -22, 0.41], [41, 81, 2, 3, -39, 0.28],
].map(([x, y, w, h, turn, alpha], i) =>
  `<i style="--x:${x}%;--y:${y}%;--w:${w};--h:${h};--turn:${turn}deg;--alpha:${alpha};--phase:-${i * 0.39}s"></i>`).join('');

export function mountGoalAchievement(root, { showGoal = false } = {}) {
  root.classList.add('goal-achievement');
  root.innerHTML = `
    <section class="ga-goal" aria-label="Цель">
      <header class="ga-goal-header">
        <p class="ga-nav-title">Цель</p>
        <div class="ga-walk">${walkingIcon}</div>
        <h1>Увеличить физическую<br>активность</h1>
        <div class="ga-progress" role="progressbar" aria-label="Прогресс цели" aria-valuemin="0" aria-valuemax="100" aria-valuenow="70"><span></span></div>
        <p class="ga-progress-label" aria-hidden="true">Прогресс · 70%</p>
      </header>
      <div class="ga-next">
        <h2>Что дальше</h2>
        <p>Вы выполнили шаги цели. Посмотрите награду за выполнение.</p>
        <button class="ga-chip ga-replay" type="button">Завершить цель</button>
      </div>
      <div class="ga-step">
        <h2>Шаги <span>6</span></h2>
        <div class="ga-step-row">${walkingIcon}<span>Пройти 6000–7000 шагов в день</span><span class="ga-check" aria-label="Выполнено">✓</span></div>
      </div>
    </section>
    <section class="ga-success" aria-label="Цель достигнута" inert hidden>
      <div class="ga-wash" aria-hidden="true"></div>
      <div class="ga-wave" aria-hidden="true"></div>
      <div class="ga-edge" aria-hidden="true"></div>
      <div class="ga-particles" aria-hidden="true">${particles}</div>
      <header class="ga-actions">
        <button class="ga-chip ga-share" type="button">Поделиться ${shareIcon}</button>
        <button class="ga-chip ga-close" type="button" aria-label="Закрыть">${closeIcon}</button>
      </header>
      <h1 class="ga-title">Цель<br><span>достигнута</span></h1>
      <div class="ga-medal" role="img" aria-label="Изумрудная медаль за физическую активность">
        <img src="${fallback}" alt="" draggable="false">
        <canvas aria-hidden="true"></canvas>
      </div>
      <p class="ga-message">Поздравляем! Вы успешно завершили<br>цель по увеличению физической<br>активности</p>
      <button class="ga-ok" type="button">Хорошо</button>
      <p class="ga-status" role="status"></p>
    </section>`;

  const goal = root.querySelector('.ga-goal');
  const success = root.querySelector('.ga-success');
  const progress = root.querySelector('.ga-progress');
  const progressLabel = root.querySelector('.ga-progress-label');
  const replay = root.querySelector('.ga-replay');
  const share = root.querySelector('.ga-share');
  const close = root.querySelector('.ga-close');
  const ok = root.querySelector('.ga-ok');
  const status = root.querySelector('.ga-status');
  const medal = root.querySelector('.ga-medal');
  const canvas = medal.querySelector('canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const { signal } = events;
  let state = 'goal';
  let renderer = null;
  let visible = true;
  let animation = 0;
  let previousFrame = 0;
  let introStarted = 0;
  let progressStarted = 0;
  let lastProgress;
  let pointer = null;
  let yaw = startingYaw;
  let pitch = 0;
  let velocity = 0;
  let moveFocus = false;

  function useRenderer() {
    try {
      renderer = createMedalRenderer(canvas);
    } catch (error) {
      console.error('Goal Achievement medal:', error);
    }
    medal.classList.toggle('ga-medal--live', Boolean(renderer));
    medal.tabIndex = renderer ? 0 : -1;
    if (renderer) {
      medal.setAttribute('aria-description', 'Поверните медаль свайпом или клавишами со стрелками.');
      resize();
    } else {
      medal.removeAttribute('aria-description');
    }
  }

  function resize() {
    if (!renderer || !medal.clientWidth) return;
    renderer.resize(medal.clientWidth, medal.clientHeight);
    draw(performance.now());
  }

  function setProgress(value) {
    if (value === lastProgress) return;
    lastProgress = value;
    progress.style.setProperty('--progress', `${value}%`);
    progress.setAttribute('aria-valuenow', String(value));
    progressLabel.textContent = value === 100 ? 'Цель достигнута · 100%' : `Прогресс · ${value}%`;
  }

  function present({ animate, focus }) {
    state = animate ? 'reveal' : 'success';
    root.dataset.screen = state;
    moveFocus = focus;
    introStarted = performance.now();
    yaw = animate ? 0 : startingYaw;
    pitch = velocity = 0;
    status.textContent = '';
    success.hidden = false;
    goal.inert = true;
    success.inert = animate;
    if (!animate && focus) close.focus({ preventScroll: true });
    resize();
    requestFrame();
  }

  function dismiss() {
    state = root.dataset.screen = 'goal';
    success.hidden = success.inert = true;
    goal.inert = false;
    replay.disabled = false;
    pointer = null;
    setProgress(70);
    replay.focus({ preventScroll: true });
  }

  function complete() {
    if (state !== 'goal') return;
    if (reduced.matches) {
      setProgress(100);
      present({ animate: false, focus: true });
      return;
    }
    state = root.dataset.screen = 'progress';
    replay.disabled = true;
    progressStarted = performance.now();
    requestFrame();
  }

  function draw(now) {
    if (!renderer || (state !== 'success' && state !== 'reveal')) return;
    const drift = !reduced.matches && !pointer && state === 'success';
    renderer.draw(yaw + (drift ? 0.075 * Math.sin((now - introStarted) / 960) : 0),
      pitch + (drift ? 0.038 * Math.sin((now - introStarted) / 1440) : 0));
  }

  function tick(now) {
    animation = 0;
    const elapsed = Math.min(34, now - (previousFrame || now));
    previousFrame = now;
    if (state === 'progress') {
      const t = Math.min(1, (now - progressStarted) / 2340);
      setProgress(Math.round(70 + 30 * t * t * (3 - 2 * t)));
      if (now - progressStarted >= 2750) present({ animate: true, focus: true });
    }
    if (state === 'reveal') {
      const t = Math.min(1, (now - introStarted) / 1320);
      yaw = startingYaw * t;
      if (t === 1) {
        state = root.dataset.screen = 'success';
        success.inert = false;
        if (moveFocus) close.focus({ preventScroll: true });
      }
    }
    if (!pointer && Math.abs(velocity) > 0.00004) {
      yaw = (yaw + velocity * elapsed) % fullTurn;
      velocity *= Math.exp(-elapsed / 145);
    }
    draw(now);
    if (state === 'progress' || state === 'reveal' || (state === 'success' && renderer && !reduced.matches)) {
      requestFrame();
    }
  }

  function requestFrame() {
    if (!animation && visible && !document.hidden) animation = requestAnimationFrame(tick);
  }

  function stopFrame() {
    cancelAnimationFrame(animation);
    animation = previousFrame = 0;
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(medal);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestFrame();
    else stopFrame();
  });
  visibilityObserver.observe(root);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFrame();
    else requestFrame();
  }, { signal });

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer = null;
    pointer = null;
    velocity = 0;
    medal.classList.remove('ga-medal--live');
    medal.classList.remove('ga-medal--dragging');
    medal.removeAttribute('aria-description');
    medal.tabIndex = -1;
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => {
    useRenderer();
    requestFrame();
  }, { signal });
  medal.addEventListener('pointerdown', (event) => {
    if (!renderer || pointer || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    velocity = 0;
    medal.setPointerCapture(pointer.id);
    medal.classList.add('ga-medal--dragging');
    requestFrame();
  }, { signal });
  medal.addEventListener('pointermove', (event) => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const rotation = dx * fullTurn / Math.max(170, medal.clientWidth * 0.93);
    yaw = (yaw + rotation) % fullTurn;
    pitch = Math.max(-0.38, Math.min(0.38, pitch + dy * 0.006));
    velocity = Math.max(-0.015, Math.min(0.015, rotation / Math.max(8, event.timeStamp - pointer.time)));
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    requestFrame();
  }, { signal });
  function endDrag(event) {
    if (pointer?.id !== event.pointerId) return;
    if (reduced.matches || event.type !== 'pointerup' || event.timeStamp - pointer.time > 75) velocity = 0;
    pointer = null;
    medal.classList.remove('ga-medal--dragging');
    requestFrame();
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    medal.addEventListener(name, endDrag, { signal });
  }
  medal.addEventListener('keydown', (event) => {
    if (!renderer || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(event.key)) return;
    event.preventDefault();
    velocity = 0;
    if (event.key === 'Home') {
      yaw = startingYaw;
      pitch = 0;
    }
    if (event.key === 'ArrowLeft') yaw -= Math.PI / 8;
    if (event.key === 'ArrowRight') yaw += Math.PI / 8;
    if (event.key === 'ArrowUp') pitch = Math.max(-0.38, pitch - 0.12);
    if (event.key === 'ArrowDown') pitch = Math.min(0.38, pitch + 0.12);
    requestFrame();
  }, { signal });

  reduced.addEventListener('change', () => {
    velocity = 0;
    if (reduced.matches && (state === 'progress' || state === 'reveal')) {
      setProgress(100);
      present({ animate: false, focus: true });
    }
    requestFrame();
  }, { signal });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state === 'success') dismiss();
  }, { signal });
  replay.addEventListener('click', complete, { signal });
  close.addEventListener('click', dismiss, { signal });
  ok.addEventListener('click', dismiss, { signal });
  share.addEventListener('click', async () => {
    const payload = { title: 'Цель достигнута', text: 'Цель по физической активности выполнена!', url: location.href };
    try {
      if (navigator.canShare?.(payload)) {
        await navigator.share(payload);
        return;
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(payload.url);
      status.textContent = 'Ссылка скопирована';
    } catch {
      status.textContent = 'Скопируйте ссылку из адресной строки';
    }
  }, { signal });

  useRenderer();
  if (showGoal) {
    root.dataset.screen = 'goal';
    setProgress(70);
  } else {
    setProgress(100);
    present({ animate: !reduced.matches, focus: false });
  }

  return function unmount() {
    stopFrame();
    events.abort();
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
    renderer?.dispose();
    root.replaceChildren();
    root.classList.remove('goal-achievement');
    delete root.dataset.screen;
  };
}
