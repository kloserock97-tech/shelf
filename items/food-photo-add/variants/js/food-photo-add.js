const WIDTH = 592;
const HEIGHT = 1280;
const DURATION = 7.6;
const COMMIT = 5.64;
const INK = '#10121a';
const MUTED = '#777b84';
const MACROS = [
  { label: 'Белки', final: 4, goal: 129, color: '#6251e3' },
  { label: 'Жиры', final: 8, goal: 86, color: '#9850e9' },
  { label: 'Углеводы', final: 8, goal: 321, color: '#f57e61' }
];
const CELL = WIDTH / 3;
const TILE = CELL - 2;
const PICKED_Y = 538;
const ICON = { x: 45, y: 625, size: 70 };
const PLATE = { x: 48, y: 37, w: 431, h: 451 };
const ASSETS = new URL('./assets/', import.meta.url);
const ease = x => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = x => Math.min(1, Math.max(0, x));
const phase = (time, from, to) => clamp((time - from) / (to - from));
const center = (x, y, size) => [x - size / 2, y - size / 2, size, size];

function layer(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  return [canvas, canvas.getContext('2d', { willReadFrequently: false })];
}

function panel(ctx, x, y, w, h, radius, color) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function label(ctx, text, x, y, size, weight = 400, color = INK, align = 'left') {
  ctx.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

async function loadImage(name) {
  const image = new Image();
  image.src = new URL(name, ASSETS);
  await image.decode();
  return image;
}

function makeBackdrop(meals) {
  const [canvas, ctx] = layer(WIDTH, HEIGHT);
  ctx.drawImage(meals, 0, 0, WIDTH, HEIGHT);
  const left = ctx.getImageData(7, 318, 1, 438).data;
  const right = ctx.getImageData(584, 318, 1, 438).data;
  for (let y = 0; y < 438; y++) {
    const i = y * 4;
    const gradient = ctx.createLinearGradient(0, 0, WIDTH, 0);
    gradient.addColorStop(0, `rgb(${left[i]}, ${left[i + 1]}, ${left[i + 2]})`);
    gradient.addColorStop(1, `rgb(${right[i]}, ${right[i + 1]}, ${right[i + 2]})`);
    ctx.globalAlpha = 1 - phase(y + 318, 736, 756);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, y + 318, WIDTH, 1);
  }
  ctx.globalAlpha = 1;
  return canvas;
}

function makePlate(salad) {
  const [canvas, ctx] = layer(PLATE.w, PLATE.h);
  ctx.translate(-PLATE.x, -PLATE.y);
  ctx.beginPath();
  ctx.moveTo(261, 38);
  ctx.bezierCurveTo(377, 35, 478, 125, 478, 254);
  ctx.bezierCurveTo(482, 384, 392, 482, 273, 487);
  ctx.bezierCurveTo(159, 493, 57, 401, 50, 270);
  ctx.bezierCurveTo(43, 144, 141, 43, 261, 38);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(salad, 0, 0, 540, 540);
  return canvas;
}

function makeIcon() {
  const [canvas, ctx] = layer(70, 70);
  panel(ctx, 0, 0, 70, 70, 19, '#e8f7ee');
  ctx.beginPath();
  ctx.moveTo(30, 36);
  ctx.quadraticCurveTo(18, 36, 18, 23);
  ctx.quadraticCurveTo(30, 20, 32, 34);
  ctx.quadraticCurveTo(30, 20, 42, 16);
  ctx.quadraticCurveTo(50, 28, 39, 36);
  ctx.fillStyle = '#53a768';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(48.5, 29.5, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ed6e52';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15, 37);
  ctx.lineTo(55, 37);
  ctx.bezierCurveTo(53, 49, 45, 55, 35, 55);
  ctx.bezierCurveTo(25, 55, 17, 49, 15, 37);
  ctx.fillStyle = '#216b4a';
  ctx.fill();
  panel(ctx, 24, 42, 22, 2, 1, '#c8ecd3');
  return canvas;
}

function noise(index) {
  let word = Math.imul(index + 1, 0x9e3779b1);
  word = Math.imul(word ^ (word >>> 16), 0x21f0aaad);
  word = Math.imul(word ^ (word >>> 15), 0x735a2d97);
  return ((word ^ (word >>> 15)) >>> 0) / 0x100000000;
}

function bornAt(x, y) {
  const nearest = Math.min(x, y * 0.86, 1 - x, (1 - y) * 1.12);
  const rough = 0.018 * Math.sin(y * 28 + Math.sin(x * 13)) + 0.014 * Math.cos(x * 37 - y * 21);
  return Math.max(0.015, Math.min(0.67, (nearest + rough) * 1.94));
}

function makeErosion(salad, plate) {
  const side = 270;
  const [sample, sampleCtx] = layer(side, side);
  sampleCtx.drawImage(salad, 0, 0, side, side);
  const rgb = sampleCtx.getImageData(0, 0, side, side).data;
  const [, coverageCtx] = layer(side, side);
  coverageCtx.drawImage(plate, PLATE.x / 2, PLATE.y / 2, PLATE.w / 2, PLATE.h / 2);
  const coverage = coverageCtx.getImageData(0, 0, side, side).data;
  const [mask, maskCtx] = layer(side, side);
  const stencil = maskCtx.createImageData(side, side);
  const phases = new Float32Array(side * side);
  for (let i = 0; i < phases.length; i++) {
    phases[i] = bornAt((i % side) / side, Math.floor(i / side) / side) + 0.045 * noise(i);
  }

  const particles = [];
  const cells = 91;
  for (let i = 0; i < cells * cells; i++) {
    const x = (i % cells + noise(i * 3)) / cells;
    const y = (Math.floor(i / cells) + noise(i * 3 + 1)) / cells;
    const rgba = (Math.floor(y * side) * side + Math.floor(x * side)) * 4;
    if (coverage[rgba + 3] > 36) continue;
    const variation = noise(i * 3 + 2);
    particles.push({ x, y, variation, start: bornAt(x, y) + 0.07 * variation,
      color: `rgb(${rgb[rgba]},${rgb[rgba + 1]},${rgb[rgba + 2]})` });
  }

  const [remains, context] = layer(540, 540);
  return function paint(ctx, x, y, size, progress, lifted) {
    for (let i = 0; i < phases.length; i++) {
      const edge = ease(clamp((progress - phases[i]) / 0.19));
      const fx = i * 4 + 3;
      stencil.data[fx] = Math.round((1 - edge) * (255 - coverage[fx] * lifted));
    }
    maskCtx.putImageData(stencil, 0, 0);
    context.clearRect(0, 0, 540, 540);
    context.drawImage(salad, 0, 0, 540, 540);
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(mask, 0, 0, 540, 540);
    context.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 14);
    ctx.clip();
    ctx.drawImage(remains, x, y, size, size);
    ctx.restore();

    const opacity = 1 - ease(phase(progress, 0.79, 1));
    ctx.save();
    for (const particle of particles) {
      const age = progress - particle.start;
      if (age <= 0 || age >= 0.55) continue;
      const drift = ease(clamp(age / 0.52));
      const alpha = opacity * ease(clamp(age / 0.105)) * (1 - ease(phase(age, 0.20, 0.55)));
      if (alpha < 0.018) continue;
      const dx = (particle.x - 0.5) * drift * (0.05 + 0.12 * particle.variation);
      const dy = -drift * (0.09 + 0.20 * particle.variation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.fillRect(x + (particle.x + dx) * size, y + (particle.y + dy) * size,
        mix(2.8, 1, drift), mix(3, 9, drift * particle.variation));
    }
    ctx.restore();
  };
}

function tap(ctx, x, y, time, start, finish, radius, scratch) {
  const clock = phase(time, start, finish);
  if (clock <= 0 || clock >= 1) return;
  const spread = clock < 0.40 ? ease(clock / 0.40) : 1 - ease((clock - 0.40) / 0.60);
  const r = mix(24, radius, spread);
  const [surface, surfaceCtx] = scratch;
  surfaceCtx.clearRect(0, 0, WIDTH, HEIGHT);
  surfaceCtx.drawImage(ctx.canvas, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.moveTo(x + r * 0.62, y);
  ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
  ctx.clip('evenodd');
  ctx.globalAlpha = spread * 0.82;
  ctx.filter = 'blur(8px)';
  ctx.drawImage(surface, 0, 0);
  ctx.filter = 'none';
  const sheen = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  sheen.addColorStop(0, 'rgba(246,250,255,.85)');
  sheen.addColorStop(0.55, 'rgba(190,216,250,.62)');
  sheen.addColorStop(1, 'rgba(220,239,253,.78)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function galleryPanel(ctx, images, lift, pressure, selectedAlpha) {
  ctx.save();
  ctx.translate(0, lift);
  ctx.beginPath();
  ctx.roundRect(0, 72, WIDTH, HEIGHT, 38);
  ctx.clip();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 72, WIDTH, HEIGHT);
  panel(ctx, 247, 83, 98, 7, 4, '#d8d8d9');
  panel(ctx, 23, 121, 56, 56, 28, '#f4f4f5');
  label(ctx, '×', 51, 123, 36, 400, INK, 'center');
  panel(ctx, 159, 120, 274, 56, 28, '#f5f5f6');
  panel(ctx, 164, 125, 118, 46, 23, '#e6e6e8');
  label(ctx, 'Фото', 223, 135, 23, 600, INK, 'center');
  label(ctx, 'Коллекции', 355, 135, 23, 400, INK, 'center');

  const naturalCell = images.gallery.naturalWidth / 3;
  for (let i = 0; i < 9; i++) {
    const column = i % 3, row = Math.floor(i / 3);
    const x = CELL * (column + 0.5), y = PICKED_Y + (row - 1) * CELL;
    if (i === 4) {
      panel(ctx, ...center(x, y, TILE), 0, '#795738');
      ctx.globalAlpha = selectedAlpha;
      ctx.drawImage(images.salad, ...center(x, y, TILE * pressure));
      ctx.globalAlpha = 1;
    } else {
      ctx.drawImage(images.gallery, column * naturalCell, row * naturalCell, naturalCell, naturalCell,
        ...center(x, y, TILE));
    }
  }
  ctx.restore();
}

function drawMovingLayer(ctx, canvas, radius, coreOpacity = 0.86) {
  if (radius < 1) {
    ctx.drawImage(canvas, 0, 0);
    return;
  }
  ctx.save();
  // Sample the same surface over a short vertical interval in the direction of travel.
  ctx.globalAlpha = 0.14;
  ctx.drawImage(canvas, 0, -radius);
  ctx.drawImage(canvas, 0, radius);
  ctx.globalAlpha = 0.21;
  ctx.drawImage(canvas, 0, -radius * 0.45);
  ctx.drawImage(canvas, 0, radius * 0.45);
  ctx.globalAlpha = coreOpacity;
  ctx.filter = `blur(${radius * 0.20}px)`;
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
}

function titleSweep(ctx, text, x, y, size, elapsed, weight, color, scratch) {
  if (elapsed <= 0) return;
  if (elapsed >= 1) {
    label(ctx, text, x, y, size, weight, color);
    return;
  }
  const [canvas, surface] = scratch;
  surface.clearRect(0, 0, canvas.width, canvas.height);
  const w = label(surface, text, 0, 0, size, weight, color);
  const front = (w + 19) * elapsed;
  const ramp = surface.createLinearGradient(front - 19, 0, front, 0);
  ramp.addColorStop(0, '#fff');
  ramp.addColorStop(1, '#fff0');
  surface.globalCompositeOperation = 'destination-in';
  surface.fillStyle = ramp;
  surface.fillRect(0, 0, canvas.width, canvas.height);
  surface.globalCompositeOperation = 'source-over';
  ctx.drawImage(canvas, x, y);
}

function dashboard(ctx, time, offset, textLayer) {
  const added = time >= COMMIT;
  ctx.save();
  ctx.translate(0, offset);
  panel(ctx, 23, 339, 546, 205, 32, '#fff');
  const w = label(ctx, added ? '120' : '0', 44, 363, 44, 700);
  label(ctx, '/ 2 571 ккал', 53 + w, 380, 24, 500, MUTED);
  const fill = ease(phase(time, COMMIT, COMMIT + 0.38));
  for (const [i, macro] of MACROS.entries()) {
    const x = 44 + i * 174;
    label(ctx, macro.label, x, 435, 20);
    panel(ctx, x, 471, 153, 12, 6, '#dbe5fc');
    if (fill > 0) panel(ctx, x, 471, (12 + 153 * macro.final / macro.goal) * fill, 12, 6, macro.color);
    label(ctx, added ? String(macro.final) : '0', x, 494, 22, 500);
    label(ctx, `/ ${macro.goal} г`, x + 19, 494, 22, 400, MUTED);
  }
  const opacity = ease(phase(time, 4.72, 5.54));
  if (opacity > 0) {
    ctx.save();
    ctx.globalAlpha = opacity;
    label(ctx, 'ЗАВТРАК', 45, 566, 15, 650, '#2857dc');
    panel(ctx, 23, 596, 546, 136, 32, '#fff');
    panel(ctx, ICON.x, ICON.y, ICON.size, ICON.size, 19, '#f7f8f9');
    titleSweep(ctx, 'Салат с фетой', 136, 620, 21, phase(time, 5.44, 5.96), 650, INK, textLayer);
    titleSweep(ctx, '120 ккал · 100 г', 136, 650, 17, phase(time, 6.00, 6.37), 400, MUTED, textLayer);
    ctx.globalAlpha *= ease(phase(time, 6.23, 6.60));
    label(ctx, '11:51', 546, 620, 19, 400, MUTED, 'right');
    for (const [i, macro] of MACROS.entries()) {
      const x = 136 + i * 52;
      panel(ctx, x, 692, 11, 11, 3, macro.color);
      label(ctx, `${macro.final} г`, x + 16, 688, 16);
    }
    ctx.restore();
  }
  ctx.restore();
}

function createRenderer(ctx, images) {
  const backdrop = makeBackdrop(images.meals);
  const plate = makePlate(images.salad);
  const icon = makeIcon();
  const erode = makeErosion(images.salad, plate);
  const [motion, motionCtx] = layer(WIDTH, HEIGHT);
  const textLayer = layer(240, 32);
  const tapLayer = layer(WIDTH, HEIGHT);

  return function draw(time) {
    ctx.drawImage(backdrop, 0, 0);
    const pan = phase(time, 4.44, 5.53);
    const returning = ease(phase(time, 2.93, 3.44));
    const offset = 133 * returning * (1 - ease(pan));
    motionCtx.clearRect(0, 0, WIDTH, HEIGHT);
    dashboard(motionCtx, time, offset, textLayer);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 318, WIDTH, 660);
    ctx.clip();
    drawMovingLayer(ctx, motion, 16 * Math.sin(Math.PI * pan) ** 2);
    ctx.restore();

    const haze = returning * (1 - ease(phase(time, 4.51, 5.35)));
    ctx.fillStyle = `rgba(12,17,29,${0.17 * haze})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    tap(ctx, 528, 1083, time, 0.29, 0.83, 125, tapLayer);

    const addedScreen = ease(phase(time, 0.53, 1.19));
    if (addedScreen > 0 && time < 2.96) {
      const shift = (1 - addedScreen) * HEIGHT;
      ctx.save();
      if (shift > 0) {
        ctx.beginPath();
        ctx.rect(0, shift + 63, WIDTH, HEIGHT);
        ctx.clip();
      }
      ctx.drawImage(images.add, 0, shift, WIDTH, HEIGHT);
      ctx.restore();
      tap(ctx, 435, 1085, time, 1.32, 1.95, 148, tapLayer);
    }

    const pickerIn = phase(time, 1.68, 2.23);
    const pickerOut = phase(time, 2.96, 3.48);
    const lift = 1160 * (1 - ease(pickerIn) + ease(pickerOut));
    if (pickerIn > 0 && pickerOut < 1) {
      ctx.fillStyle = `rgba(12,17,29,${0.18 * ease(pickerIn) * (1 - ease(pickerOut))})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      motionCtx.clearRect(0, 0, WIDTH, HEIGHT);
      const pulse = ease(phase(time, 2.48, 2.61)) * (1 - ease(phase(time, 2.61, 2.88)));
      galleryPanel(motionCtx, images, lift, 1 - 0.08 * pulse, 1 - ease(phase(time, 2.96, 3.20)));
      const blur = 27 * Math.max(Math.sin(Math.PI * pickerIn), Math.sin(Math.PI * pickerOut));
      drawMovingLayer(ctx, motion, blur, 0.98);
      tap(ctx, WIDTH / 2, PICKED_Y + lift, time, 2.36, 2.94, 172, tapLayer);
    }

    if (time < 2.96) return;
    const zoom = ease(phase(time, 2.96, 3.65));
    const size = mix(TILE, 522, zoom);
    const y = mix(PICKED_Y, 644, zoom);
    const [x, top] = center(WIDTH / 2, y, size);
    const decay = phase(time, 4.01, 5.01);
    if (decay === 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, top, size, size, mix(0, 14, zoom));
      ctx.clip();
      ctx.drawImage(images.salad, x, top, size, size);
      ctx.restore();
      return;
    }
    if (decay < 1) erode(ctx, x, top, size, decay, ease(phase(time, 4.46, 4.57)));

    const flight = ease(phase(time, 4.57, 5.59));
    const transfer = ease(phase(time, 5.42, COMMIT));
    const photoScale = size / 540;
    const dishW = mix(PLATE.w * photoScale, ICON.size, flight);
    const dishH = mix(PLATE.h * photoScale, ICON.size, flight);
    const dishX = mix(x + PLATE.x * photoScale, ICON.x, flight);
    const dishY = mix(top + PLATE.y * photoScale, ICON.y + offset, flight) - 108 * 4 * flight * (1 - flight);
    ctx.save();
    if (transfer < 1) {
      ctx.globalAlpha = 1 - transfer;
      ctx.drawImage(plate, dishX, dishY, dishW, dishH);
    }
    if (transfer > 0) {
      ctx.globalAlpha = transfer;
      const s = mix(63, ICON.size, transfer);
      ctx.drawImage(icon, ...center(dishX + dishW / 2, dishY + dishH / 2, s));
    }
    ctx.restore();
  };
}

export async function mountFoodPhotoAdd(root, { autoplay = true } = {}) {
  const [add, meals, salad, gallery] = await Promise.all(
    ['add.jpg', 'meals.jpg', 'salad.jpg', 'gallery.jpg'].map(loadImage)
  );
  root.classList.add('food-motion');
  root.innerHTML = `
    <canvas class="food-motion__screen" width="${WIDTH}" height="${HEIGHT}"
      role="img" aria-label="Дневник питания. Добавление салата с фетой по фото"></canvas>
    <div class="food-motion__controls">
      <button type="button" class="food-motion__play">Смотреть</button>
      <input class="food-motion__seek" type="range" min="0" max="${DURATION}" step="0.01"
        value="0" aria-label="Положение в анимации">
      <output class="food-motion__time" aria-hidden="true">0,0 с</output>
    </div>
    <span class="food-motion__status" role="status"></span>`;
  const canvas = root.querySelector('canvas');
  const button = root.querySelector('button');
  const seek = root.querySelector('input');
  const status = root.querySelector('[role="status"]');
  const counter = root.querySelector('output');
  const render = createRenderer(canvas.getContext('2d'), { add, meals, salad, gallery });
  const preferences = matchMedia('(prefers-reduced-motion: reduce)');
  const format = new Intl.NumberFormat('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const listeners = new AbortController();
  const { signal } = listeners;
  let time = 0;
  let frame = 0;
  let previousTimestamp = null;
  let running = false;
  let added = null;

  function paint() {
    render(time);
    seek.value = time;
    counter.value = `${format.format(time)} с`;
    const current = time >= COMMIT;
    if (current !== added) {
      added = current;
      root.dataset.mealAdded = String(added);
      status.textContent = added ? 'Салат с фетой добавлен. 120 килокалорий, белки 4, жиры 8, углеводы 8 граммов.' :
        'Дневник питания. 0 килокалорий.';
    }
  }

  function pause() {
    cancelAnimationFrame(frame);
    running = false;
    previousTimestamp = null;
    button.textContent = time >= DURATION ? 'Повторить' : time > 0 ? 'Продолжить' : 'Смотреть';
  }

  function tick(now) {
    if (!running) return;
    if (previousTimestamp !== null) time = Math.min(DURATION, time + Math.min((now - previousTimestamp) / 1000, 0.07));
    previousTimestamp = now;
    paint();
    if (time < DURATION) frame = requestAnimationFrame(tick);
    else pause();
  }

  function play() {
    if (running) return;
    if (time >= DURATION) time = 0;
    if (preferences.matches) {
      time = DURATION;
      paint();
      pause();
      return;
    }
    running = true;
    button.textContent = 'Пауза';
    frame = requestAnimationFrame(tick);
  }

  button.addEventListener('click', () => running ? pause() : play(), { signal });
  seek.addEventListener('input', () => {
    time = Number(seek.value);
    pause();
    paint();
  }, { signal });
  document.addEventListener('visibilitychange', () => { previousTimestamp = null; }, { signal });
  preferences.addEventListener('change', () => { if (preferences.matches) pause(); }, { signal });

  paint();
  if (autoplay && !preferences.matches) play();
  return () => { pause(); listeners.abort(); };
}
