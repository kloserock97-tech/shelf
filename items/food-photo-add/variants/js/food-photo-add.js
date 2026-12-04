const ASSETS = new URL('./assets/', import.meta.url);
const SALAD = new URL('salad.jpg', ASSETS);
const GALLERY = new URL('gallery.jpg', ASSETS);
const MEAL = {
  title: 'Салат с фетой', kcal: 120, mass: 100,
  macros: [
    { name: 'Белки', amount: 4, goal: 129, color: '#6758ec' },
    { name: 'Жиры', amount: 8, goal: 86, color: '#9a4fe9' },
    { name: 'Углеводы', amount: 8, goal: 321, color: '#f47c60' },
  ],
};
const GLIDE = 'cubic-bezier(.27,.02,.19,1)';
const SOFT = 'cubic-bezier(.38,0,.23,1)';
const COUNT_DURATION = 1180;
const DAYS = [
  ['ПН', 30], ['ВТ', 1], ['СР', 2], ['ЧТ', 3], ['ПТ', 4], ['СБ', 5], ['ВС', 6],
];

function bowlIcon() {
  return '<span class="meal-icon"><i class="meal-leaf meal-leaf-left"></i><i class="meal-leaf meal-leaf-right"></i><i class="meal-tomato"></i><i class="meal-bowl"></i></span>';
}

function markup() {
  return `
    <div class="meal-status" aria-hidden="true"><b>11:51</b><span>▮▮▮ ◕ <b>41</b></span></div>
    <section class="meal-diary" aria-label="Дневник питания">
      <header class="meal-heading"><h1>Приёмы пищи</h1><p>Питание</p></header>
      <section class="meal-calendar" aria-label="Декабрь 2026">
        <h2>Декабрь 2026 <i class="meal-calendar-icon" aria-hidden="true"></i></h2>
        <div class="meal-days">${DAYS.map(([day, date]) =>
          `<span ${date === 4 ? 'aria-current="date"' : ''}><small>${day}</small><b>${date}</b></span>`).join('')}</div>
      </section>
      <div class="meal-scroll">
        <section class="meal-summary" aria-label="Дневные показатели">
          <div class="meal-energy"><strong data-energy>0</strong><span>/ 2 571 ккал</span></div>
          <div class="meal-macros">${MEAL.macros.map(macro => `
            <div><span>${macro.name}</span>
              <i style="--macro:${macro.color}" aria-hidden="true"></i>
              <p><b data-amount>0</b> / ${macro.goal} г</p></div>`).join('')}
          </div>
        </section>
        <section class="meal-breakfast" hidden>
          <h2>ЗАВТРАК</h2>
          <article class="meal-card">
            <div class="meal-icon-slot" aria-hidden="true">
              ${bowlIcon()}
            </div>
            <div class="meal-copy">
              <h3 class="meal-reveal"><span>${MEAL.title}</span></h3>
              <p class="meal-reveal meal-detail"><span>Завтрак · ${MEAL.kcal} ккал · ${MEAL.mass} г</span></p>
              <p class="meal-card-macros">${MEAL.macros.map(macro =>
                `<span style="--macro:${macro.color}">${macro.amount} г</span>`).join('')}</p>
            </div>
            <time>11:51</time>
          </article>
        </section>
      </div>
      <button type="button" class="meal-add" data-action="add" aria-label="Добавить приём пищи">+</button>
      <div class="meal-nav" aria-hidden="true"><span>▥</span><span>✧</span><span>●</span></div>
    </section>
    <section class="meal-entry" aria-label="Добавить приём пищи" hidden>
      <header><button type="button" data-action="close-entry" aria-label="Закрыть">×</button>
        <h2>Добавить приём пищи</h2><span aria-hidden="true">♡</span></header>
      <div class="meal-entry-body">
        <span class="meal-search"><i aria-hidden="true"></i> НАЙТИ БЛЮДО</span>
        <p>Нажмите, чтобы ввести название еды или продукта</p>
      </div>
      <div class="meal-options"><span>Добавить<br>вручную</span>
        <button type="button" data-action="photos"><i class="meal-camera" aria-hidden="true"></i>Распознать<br>по фото</button>
      </div>
    </section>
    <div class="meal-shade" hidden></div>
    <section class="meal-picker" aria-label="Фотографии" hidden>
      <header><button type="button" data-action="close-photos" aria-label="Закрыть фотографии">×</button>
        <div><b>Фото</b><span>Коллекции</span></div></header>
      <div class="meal-photos">${Array.from({ length: 9 }, (_, i) => i === 4 ?
        `<button type="button" data-action="select" aria-label="Выбрать фотографию салата"><img src="${SALAD}" alt="Салат с фетой"></button>` :
        `<span aria-hidden="true" style="--col:${i % 3 * 50}%;--row:${Math.floor(i / 3) * 50}%"></span>`).join('')}</div>
    </section>
    <div class="meal-flight" aria-hidden="true" hidden>
      <img class="meal-photo-bg" src="${SALAD}" alt="">
      <img class="meal-food" src="${SALAD}" alt="">
      <div class="meal-particles"></div>
    </div>
    <div class="meal-morph" aria-hidden="true" hidden>
      <div class="meal-morph-photo"></div>${bowlIcon()}
    </div>
    <div class="meal-touch" aria-hidden="true" hidden></div>
    <span class="meal-visually-hidden" role="status"></span>`;
}

function random(seed) {
  let word = Math.imul(seed + 1, 0x9e3779b1);
  word = Math.imul(word ^ (word >>> 16), 0x21f0aaad);
  return ((word ^ (word >>> 15)) >>> 0) / 0x100000000;
}

function prepareParticles(layer, reduced) {
  if (reduced) return;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 1050; i++) {
    const x = random(i * 3), y = random(i * 3 + 1), v = random(i * 3 + 2);
    if (((x - .488) / .407) ** 2 + ((y - .487) / .423) ** 2 < 1) continue;
    const fleck = document.createElement('i');
    const edge = Math.min(x, y, 1 - x, 1 - y);
    fleck.style.cssText = `left:${x * 100}%;top:${y * 100}%;--px:${x * 100}%;--py:${y * 100}%;` +
      `--rise:${-28 - 74 * v}px;--drift:${(x - .5) * (22 + 42 * v)}px;--delay:${edge * 1220 + v * 97}ms;--life:${430 + v * 260}ms`;
    fragment.append(fleck);
  }
  layer.append(fragment);
}

export function mountFoodPhotoAdd(host, { reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches } = {}) {
  const root = document.createElement('div');
  root.className = 'meal-app';
  root.innerHTML = markup();
  root.style.setProperty('--salad', `url("${SALAD}")`);
  root.style.setProperty('--gallery', `url("${GALLERY}")`);
  host.replaceChildren(root);
  const abort = new AbortController();
  const { signal } = abort;
  const $ = selector => root.querySelector(selector);
  const diary = $('.meal-diary'), entry = $('.meal-entry'), picker = $('.meal-picker');
  const shade = $('.meal-shade'), strip = $('.meal-scroll'), breakfast = $('.meal-breakfast');
  const flight = $('.meal-flight'), food = $('.meal-food'), photo = $('.meal-photo-bg');
  const particles = $('.meal-particles'), icon = $('.meal-icon-slot .meal-icon'), ring = $('.meal-touch');
  const morph = $('.meal-morph'), morphPhoto = $('.meal-morph-photo');
  const morphBowl = $('.meal-morph .meal-bowl');
  const morphLeaves = [...morph.querySelectorAll('.meal-leaf, .meal-tomato')];
  const summary = $('.meal-summary'), energy = $('[data-energy]');
  const amounts = [...summary.querySelectorAll('[data-amount]')];
  const bars = [...summary.querySelectorAll('.meal-macros i')];
  const formatter = new Intl.NumberFormat('ru-RU');
  const status = $('[role="status"]');
  const add = $('[data-action="add"]'), photos = $('[data-action="photos"]');
  const selected = $('[data-action="select"]');
  const selectImage = selected.querySelector('img');
  const heading = $('.meal-copy h3'), detail = $('.meal-detail');
  const extra = $('.meal-card-macros'), stamp = $('.meal-card time');
  const resultLayers = [strip, breakfast, flight, food, photo, icon, morph, morphPhoto,
    morphBowl, ...morphLeaves, heading, detail, extra, stamp];
  let state = 'diary';
  let busy = false;
  prepareParticles(particles, reducedMotion);

  function reset(element) {
    for (const animation of element.getAnimations()) animation.cancel();
  }

  function animate(element, keyframes, duration, { delay = 0, easing = SOFT } = {}) {
    const animation = element.animate(keyframes, {
      duration: reducedMotion ? 0 : duration,
      delay: reducedMotion ? 0 : delay,
      easing, fill: 'both',
    });
    return animation.finished.catch(error => {
      if (error.name !== 'AbortError') throw error;
    });
  }

  function activate(next) {
    state = next;
    diary.inert = next !== 'diary';
    entry.inert = next !== 'entry';
    picker.inert = next !== 'picker';
    root.dataset.stage = next;
  }

  function touch(button) {
    if (reducedMotion) return;
    reset(ring);
    const outer = root.getBoundingClientRect(), target = button.getBoundingClientRect();
    ring.hidden = false;
    ring.style.left = `${target.left - outer.left + target.width / 2}px`;
    ring.style.top = `${target.top - outer.top + target.height / 2}px`;
    const finish = animate(ring, [
      { transform: 'translate(-50%, -50%) scale(.34)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: .88, offset: .38 },
      { transform: 'translate(-50%, -50%) scale(.38)', opacity: 0 },
    ], 520);
    finish.then(() => {
      if (ring.getAnimations().every(animation => animation.playState === 'finished')) ring.hidden = true;
    });
  }

  function measure(element) {
    const screen = root.getBoundingClientRect(), rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 - screen.left, y: rect.top + rect.height / 2 - screen.top, w: rect.width };
  }

  function reveal(element, duration, delay) {
    return animate(element, [{ '--reveal-edge': '-11%' }, { '--reveal-edge': '113%' }], duration,
      { delay, easing: 'linear' });
  }

  async function openEntry() {
    for (const node of [entry, picker, shade, selectImage]) reset(node);
    touch(add);
    activate('entry');
    entry.hidden = false;
    await animate(entry, [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], 570, { easing: GLIDE });
    if (!signal.aborted && moveFocus) photos.focus({ preventScroll: true });
  }

  async function openPhotos() {
    touch(photos);
    activate('picker');
    picker.hidden = shade.hidden = false;
    await Promise.all([
      animate(shade, [{ opacity: 0 }, { opacity: .19 }], 420),
      animate(picker, [
        { transform: 'translateY(103%)', filter: 'blur(0px)' },
        { transform: 'translateY(32%)', filter: 'blur(3px)', offset: .49 },
        { transform: 'translateY(0)', filter: 'blur(0px)' },
      ], 560, { easing: GLIDE }),
    ]);
    if (!signal.aborted && moveFocus) selected.focus({ preventScroll: true });
  }

  async function closePanel(which) {
    if (which === 'picker') {
      await Promise.all([
        animate(picker, [{ transform: 'translateY(0)' }, { transform: 'translateY(105%)' }], 400),
        animate(shade, [{ opacity: .19 }, { opacity: 0 }], 380),
      ]);
      if (signal.aborted) return;
      picker.hidden = shade.hidden = true;
      activate('entry');
      if (moveFocus) photos.focus({ preventScroll: true });
    } else {
      await animate(entry, [{ transform: 'translateY(0)' }, { transform: 'translateY(104%)' }], 420);
      if (signal.aborted) return;
      entry.hidden = true;
      activate('diary');
      if (moveFocus) add.focus({ preventScroll: true });
    }
  }

  function showTotals(progress) {
    const kcal = formatter.format(Math.round(MEAL.kcal * progress));
    if (energy.textContent !== kcal) energy.textContent = kcal;
    MEAL.macros.forEach((macro, index) => {
      const grams = String(Math.round(macro.amount * progress));
      if (amounts[index].textContent !== grams) amounts[index].textContent = grams;
      bars[index].style.setProperty('--progress', `${macro.amount * progress / macro.goal * 100}%`);
      bars[index].style.setProperty('--minimum', `${2 * progress}cqw`);
    });
  }

  function countTotals() {
    if (reducedMotion || signal.aborted) {
      if (!signal.aborted) showTotals(1);
      return Promise.resolve();
    }
    summary.classList.add('is-counting');
    return new Promise(resolve => {
      let frame;
      let started;
      function finish() {
        cancelAnimationFrame(frame);
        signal.removeEventListener('abort', finish);
        summary.classList.remove('is-counting');
        resolve();
      }
      function tick(now) {
        started ??= now;
        const elapsed = Math.min((now - started) / COUNT_DURATION, 1);
        showTotals(1 - (1 - elapsed) ** 2.05);
        if (elapsed < 1) frame = requestAnimationFrame(tick);
        else finish();
      }
      signal.addEventListener('abort', finish, { once: true });
      frame = requestAnimationFrame(tick);
    });
  }

  async function formThumbnail() {
    if (reducedMotion) {
      flight.hidden = true;
      await animate(icon, [{ opacity: 1 }, { opacity: 1 }], 0);
      return;
    }
    const target = measure($('.meal-icon-slot'));
    morph.style.cssText = `left:${target.x}px;top:${target.y}px;width:${target.w}px`;
    morph.hidden = false;
    flight.hidden = true;
    await Promise.all([
      animate(morph, [
        { clipPath: 'inset(0 round 50%)', transform: 'translate(-50%,-50%) scale(1,1.045)', backgroundColor: '#f5eedc' },
        { clipPath: 'inset(0 round 39%)', transform: 'translate(-50%,-50%) scale(1.1,.93)', backgroundColor: '#edf4db', offset: .38 },
        { clipPath: 'inset(0 round 24%)', transform: 'translate(-50%,-50%) scale(.99,1.035)', backgroundColor: '#e8f7ee', offset: .78 },
        { clipPath: 'inset(0 round 27.5%)', transform: 'translate(-50%,-50%) scale(1)', backgroundColor: '#e8f7ee' },
      ], 620),
      animate(morphPhoto, [
        { opacity: 1, transform: 'rotate(0deg) scale(1)' },
        { opacity: .9, transform: 'rotate(-7deg) scale(.94)', offset: .40 },
        { opacity: 0, transform: 'rotate(-14deg) scale(.72)' },
      ], 430),
      animate(morphBowl, [
        { opacity: 0, transform: 'translateY(17%) scale(.72,.3)' },
        { opacity: 1, transform: 'translateY(-6%) scale(1.05,1.08)', offset: .71 },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ], 355, { delay: 220 }),
      ...morphLeaves.map((piece, i) => {
        const angle = [72, -54, 0][i];
        return animate(piece, [
          { opacity: 0, transform: `translateY(70%) rotate(${angle - 26}deg) scale(.25)` },
          { opacity: 1, transform: `translateY(-11%) rotate(${angle + 8}deg) scale(1.12)`, offset: .70 },
          { opacity: 1, transform: `translateY(0) rotate(${angle}deg) scale(1)` },
        ], 300, { delay: 253 + i * 45 });
      }),
    ]);
    if (signal.aborted) return;
    await animate(icon, [{ opacity: 1 }, { opacity: 1 }], 0);
    morph.hidden = true;
  }

  async function addSelection() {
    const source = measure(selected);
    const screen = root.getBoundingClientRect();
    const size = screen.width * .88;
    const center = { x: screen.width / 2, y: screen.height * .502 };
    const startTransform = (x, y, scale) => `translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${scale})`;
    const centered = startTransform(center.x, center.y, 1);
    activate('adding');
    touch(selected);
    await animate(selectImage, [{ transform: 'scale(1)' }, { transform: 'scale(.92)', offset: .42 },
      { transform: 'scale(1)' }], 390);
    if (signal.aborted) return;

    for (const node of resultLayers) reset(node);
    particles.classList.remove('is-dispersing');
    photo.classList.remove('is-eroding');
    breakfast.hidden = true;
    morph.hidden = true;
    showTotals(0);
    status.textContent = '';
    flight.hidden = false;
    flight.style.width = `${size}px`;
    selectImage.style.opacity = '0';
    entry.hidden = true;
    shade.style.opacity = '.19';
    // The photo shares its first position and size with the clicked tile.
    await Promise.all([
      animate(picker, [
        { transform: 'translateY(0)', filter: 'blur(0px)' },
        { transform: 'translateY(53%)', filter: 'blur(4px)', offset: .56 },
        { transform: 'translateY(105%)', filter: 'blur(0px)' },
      ], 550),
      animate(flight, [
        { transform: startTransform(source.x, source.y, source.w / size) },
        { transform: centered },
      ], 690, { easing: GLIDE }),
    ]);
    selectImage.style.opacity = '';
    if (signal.aborted) return;
    picker.hidden = true;
    // Hold the enlarged shot for a beat so the silhouette can register.
    await animate(flight, [{ transform: centered }, { transform: centered }], 360);
    if (signal.aborted) return;

    breakfast.hidden = false;
    const target = measure($('.meal-icon-slot'));
    const scale = target.w / (size * .81);
    particles.classList.add('is-dispersing');
    photo.classList.add('is-eroding');
    const fadeBackdrop = animate(photo, [{ '--erosion-edge': '104%' }, { '--erosion-edge': '3%' }], 1020,
      { easing: 'linear' });
    const settle = animate(strip, [
      { transform: 'translateY(14cqw)', filter: 'blur(0px)' },
      { transform: 'translateY(7cqw)', filter: 'blur(2px)', offset: .48 },
      { transform: 'translateY(0)', filter: 'blur(0px)' },
    ], 1040, { delay: 365 });
    const travel = animate(food, [
      { transform: 'translate3d(0,0,0) scale(1)' },
      { transform: `translate3d(${-center.x * .25}px,${-screen.height * .095}px,0) rotate(-8deg) scale(.71)`, offset: .42 },
      { transform: `translate3d(${target.x - center.x + target.w * .19}px,${target.y - center.y - target.w * .43}px,0) rotate(3deg) scale(${scale * 1.17})`, offset: .84 },
      { transform: `translate3d(${target.x - center.x}px,${target.y - center.y}px,0) rotate(0deg) scale(${scale})` },
    ], 1040, { delay: 470, easing: SOFT });

    const staged = Promise.all([
      fadeBackdrop, settle,
      animate(shade, [{ opacity: .19 }, { opacity: 0 }], 1000, { delay: 380 }),
      animate(breakfast, [{ opacity: 0 }, { opacity: 1 }], 560, { delay: 725 }),
      reveal(heading, 490, 1300),
      reveal(detail, 620, 1810),
      animate(extra, [{ opacity: 0 }, { opacity: 1 }], 230, { delay: 2300 }),
      animate(stamp, [{ opacity: 0 }, { opacity: 1 }], 230, { delay: 2300 }),
    ]);
    await travel;
    if (signal.aborted) return;
    await Promise.all([staged, formThumbnail(), countTotals()]);
    if (signal.aborted) return;
    flight.hidden = shade.hidden = true;
    particles.classList.remove('is-dispersing');
    activate('diary');
    status.textContent = `${MEAL.title} добавлен в завтрак. ${MEAL.kcal} ккал.`;
    if (moveFocus) add.focus({ preventScroll: true });
  }

  let moveFocus = true;
  async function run(action, focus = true) {
    if (busy || signal.aborted) return;
    const allowed = {
      diary: { add: openEntry },
      entry: { photos: openPhotos, 'close-entry': () => closePanel('entry') },
      picker: { select: addSelection, 'close-photos': () => closePanel('picker') },
    }[state]?.[action];
    if (!allowed) return;
    moveFocus = focus;
    busy = true;
    try { await allowed(); } finally { busy = false; }
  }

  root.addEventListener('click', event => {
    const action = event.target.closest('button[data-action]')?.dataset.action;
    if (action) void run(action, event.isTrusted);
  }, { signal });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (state === 'entry') void run('close-entry');
    if (state === 'picker') void run('close-photos');
  }, { signal });

  activate('diary');
  return () => {
    abort.abort();
    for (const animation of root.getAnimations({ subtree: true })) animation.cancel();
    root.remove();
  };
}
