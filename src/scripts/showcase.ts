type Action = string | ((scene: Document) => void) | null;
type Step = readonly [number, Action];

const step = (action: Action, delay = 900): Step => [delay, action];
const clickSeries = (...selectors: string[]) => selectors.map((selector) => step(selector));
const call = (action: string) => (scene: Document) => scene.dispatchEvent(new CustomEvent('shelf-showcase', { detail: action }));

const key = (selector: string, name: string, type = 'keydown') => (scene: Document) => {
  const code = name === ' ' ? 'Space' : name;
  scene.querySelector(selector)?.dispatchEvent(new KeyboardEvent(type, { key: name, code, bubbles: true, cancelable: true }));
};

const scroll = (ratio: number, selector?: string) => (scene: Document) => {
  const target = selector ? scene.querySelector(selector) : scene.scrollingElement;
  if (target) target.scrollTo({ top: (target.scrollHeight - target.clientHeight) * ratio, behavior: 'smooth' });
};

const point = (selector: string, x: number, y: number, type = 'pointermove') => (scene: Document) => {
  const target = scene.querySelector(selector);
  if (!target) return;
  const rect = target.getBoundingClientRect();
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', isPrimary: true, pointerId: 1,
    clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y }));
};

const sway = (selector: string): Step[] => [
  step(point(selector, .23, .27, 'pointerenter'), 500), step(point(selector, .25, .3), 100),
  step(point(selector, .77, .38), 1000), step(point(selector, .62, .74), 1000),
  step(point(selector, .5, .5), 900), step(point(selector, .5, .5, 'pointerleave'), 700),
];

// Each sequence uses the demo's own controls or its preview-only hooks. Continuously animated
// scenes play on their own, so they have no sequence here.
const scenes: Partial<Record<string, readonly Step[]>> = {
  'food-photo-add': [step('[data-action="add"]', 550), step('[data-action="photos"]', 750), step('[data-action="select"]', 950), step(call('reset'), 6400)],
  'goal-achievement': [step(call('complete'), 700), step(call('dismiss'), 6950)],
  'agent-plan-card': [step('[data-act="run"]', 650), step('[data-act="retry"]', 7500), step('[data-act="reset"]', 12800)],
  'anchor-hop-tour': [step(call('start'), 550), step(call('next'), 1700), step(call('next'), 1700), step(call('next'), 1700), step(call('close'), 1700)],
  'copy-address-button': [step('.copy-address', 750), step(null, 2800)],
  'crt-screen-shader': [step('[data-preset="strong"]', 600), step('[data-preset="subtle"]', 1800)],
  'cursor-parallax': sway('[data-cursor-parallax]'),
  'error-fix-capsule': [step(call('attempt'), 650), step('.efc-fix', 1500), step(call('next'), 950), step('.efc-fix', 1300), step('.demo-btn', 1800)],
  'genui-stream-widget': [step(call('replay'), 650), step(call('finish'), 13500)],
  'ghost-complete-field': [step(call('sample'), 750), step(call('accept'), 1900), step(call('clear'), 1600)],
  'ghost-hand-demo': [step('#replay', 5200)],
  'hold-to-talk-lock': [step(call('record'), 700), step(call('lock'), 1700), step(call('cancel'), 1700)],
  'intent-quick-add': [step(call('type'), 650), step(call('show'), 1350), step(call('clear'), 2200)],
  'line-icons': clickSeries('[data-size="32"]', '[data-weight="2"]', '[data-size="20"]', '[data-weight="1.25"]'),
  'liquid-lens-segmented': clickSeries('[value="week"]', '[value="quarter"]', '[value="year"]', '[value="month"]'),
  'minimizing-tab-bar': [step(scroll(.65, '#panel-home'), 650), step(scroll(0, '#panel-home'), 1600), step('#tab-library', 650), step('#tab-home', 1600)],
  'morph-progress': [step('#start', 1000), step('#fail', 2800), step('#retry', 1500), step(null, 21500)],
  'morph-state-icons': clickSeries('[data-msi="play-pause"]', '[data-msi="menu-close"]', '[data-msi="menu-close"]', '[data-msi="plus-check"]', '[data-msi="heart"]'),
  'morphing-island': [step('#bTimer', 650), step('#bUpload', 1300), step('#bExpand', 1750), step('#bClear', 2200)],
  'multi-pull': [step(call('search'), 650), step(call('close-search'), 1750), step(call('compose'), 900), step(call('close-compose'), 1900)],
  'outbox-queue': [step('#drop', 600), step('#c-t1', 750), step('#drop', 1650), step('#c-t1', 3200)],
  'pile-list': [step(call('open'), 650), step(call('close'), 2050)],
  'practice-empty-state': [step('[data-teach="done"] button', 650), step('[data-teach="star"] button', 1150), step(key('[data-teach="snooze"] [data-swipe]', 'ArrowLeft'), 1150), step('.demo-reset', 1700)],
  'predictive-back': [step('[data-trip="porto"]', 700), step(call('peek'), 1250), step(call('restore'), 1450), step('.nav-back', 850)],
  'pressure-peek': [step(key('[data-peek]', ' '), 650), step(key('[data-peek]', ' ', 'keyup'), 1800), step(key('body', 'Escape'), 1300)],
  'scented-filter-chips': clickSeries('[data-filter="budget"]', '[data-filter="balcony"]', '[data-filter="pets"]', '.sfc__clear'),
  'side-project-card': [step('[data-step="1"]', 650), step('.note-knob', 1200), step('.note-knob', 1650), step('[data-step="1"]', 650)],
  'slot-picker-ics': [step(call('pick'), 800), step(call('later'), 1450), step(call('clear'), 1750)],
  'source-morph-menu': clickSeries('.src--new', '.src--new', '.src--workspace', '.src--workspace', '.src--share', '.src--share'),
  'split-button-morph': clickSeries('[commandfor="save-menu"]', '#save-menu [data-value="copy"]', '[commandfor="save-menu"]', '#save-menu [data-value="save"]', '[commandfor="export-menu"]', '#export-menu [data-value="pdf"]'),
  'spring-toggle': [step('[role="switch"]', 850), step('[role="switch"]', 1200)],
  'squish-button-group': clickSeries('[value="Month"]', '[value="Agenda"]', '[value="Week"]', '[value="right"]', '[value="left"]'),
  'steer-queue': [step(call('start'), 800), step(call('note'), 2400), step(call('reset'), 12500)],
  'stretch-text': [step(key('.st__handle', 'ArrowRight'), 650), step(key('.st__handle', 'ArrowRight')), step(key('.st__handle', 'ArrowLeft')), step(key('.st__handle', 'ArrowLeft'))],
  'swipe-row-native': [step(call('start'), 600), step(call('other'), 1750), step(call('close'), 1700)],
  'text-dust-dissolve': [step('.tdd-del', 700), step('.tdd-undo', 2500), step('.tdd-restore', 900)],
  'thumb-aware-layout': [step('[data-override="left"]', 650), step('#reach-btn', 1100), step('#gap', 1650), step('[data-override="right"]', 650)],
  'toc-capsule': [step('.toc-capsule', 700), step('.toc-close', 1700), step(scroll(.55), 650), step(scroll(0), 1550)],
  'wavy-progress': clickSeries('[data-mode="busy"]', '[data-mode="finish"]', '[data-mode="idle"]'),
};

export function createShowcase(scene: Document, slug: string, onInterrupt: () => void) {
  const sequence = scenes[slug];
  if (!sequence?.length) return;
  const listeners = new AbortController();
  let timer = 0;
  let cursor = 0;
  let playing = false;
  let interrupted = false;

  const schedule = () => {
    if (!playing || interrupted || timer) return;
    const [delay, action] = sequence[cursor];
    timer = window.setTimeout(() => {
      timer = 0;
      if (typeof action === 'string') scene.querySelector<HTMLElement>(action)?.click();
      else action?.(scene);
      cursor = (cursor + 1) % sequence.length;
      schedule();
    }, delay);
  };

  const pause = () => {
    window.clearTimeout(timer);
    timer = 0;
  };
  const interrupt = () => { interrupted = true; pause(); scene.dispatchEvent(new Event('shelf-showcase-stop')); };
  for (const type of ['pointerdown', 'keydown', 'wheel', 'click']) {
    scene.addEventListener(type, (event) => {
      if (event.isTrusted && !interrupted) {
        onInterrupt();
        interrupt();
      }
    }, { capture: true, signal: listeners.signal });
  }

  return {
    setPlaying(active: boolean) {
      playing = active;
      if (active) schedule(); else pause();
    },
    interrupt,
    reset() { interrupted = false; },
    destroy() { pause(); listeners.abort(); },
  };
}
