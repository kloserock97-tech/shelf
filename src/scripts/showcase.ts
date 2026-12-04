type Action = string | ((scene: Document) => void) | null;
type Step = readonly [number, Action];

const step = (action: Action, delay = 900): Step => [delay, action];
const clickSeries = (...selectors: string[]) => selectors.map((selector) => step(selector));
const call = (action: string) => (scene: Document) => scene.dispatchEvent(new CustomEvent('shelf-showcase', { detail: action }));

const value = (selector: string, text: string) => (scene: Document) => {
  const field = scene.querySelector<HTMLInputElement>(selector);
  if (!field) return;
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
};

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
  'ai-edit-review': [step(call('original'), 1500), step(call('half')), step(call('rewrite')), step(call('review'), 900)],
  'anchor-hop-tour': [step(call('start'), 550), step(call('next'), 1700), step(call('next'), 1700), step(call('next'), 1700), step(call('close'), 1700)],
  'bubble-target-cursor': [step(call('menu'), 500), step(call('file')), step(call('zoom')), step(call('clear'))],
  'chart-skeleton-morph': [step('.sim__replay', 650), step('[data-answer="empty"]', 3300), step('[data-answer="data"]', 2600)],
  'confidence-underline': [step(call('date'), 650), step(call('budget'), 1750), step(call('close'), 1750)],
  'context-tray': [step(call('preview'), 750), step(call('close'), 2200), step(call('toggle'), 450), step(call('toggle'), 1400)],
  'copy-address-button': [step('.copy-address', 750), step(null, 2800)],
  'crt-screen-shader': [step('[data-preset="strong"]', 600), step('[data-preset="subtle"]', 1800)],
  'cursor-parallax': sway('[data-cursor-parallax]'),
  'drum-picker': [step(call('forward'), 750), step(call('forward'), 1400), step(call('back'), 1300), step(call('back'), 1300)],
  'empty-search-recovery': [step(value('#search input', 'rain jakcet'), 650), step('.esr-fix', 1900), step(value('#search input', ''), 1800)],
  'error-fix-capsule': [step(call('attempt'), 650), step('.efc-fix', 1500), step(call('next'), 950), step('.efc-fix', 1300), step('.demo-btn', 1800)],
  'feedforward-action': [step(call('sort'), 650), step(call('mark'), 1700), step(call('clear'), 1600)],
  'fluted-glass-panel': [step(value('[name="refraction"]', '1.45'), 800), step(value('[name="refraction"]', '0.85'), 2100)],
  'genui-stream-widget': [step(call('replay'), 650), step(call('finish'), 13500)],
  'ghost-complete-field': [step(call('sample'), 750), step(call('accept'), 1900), step(call('clear'), 1600)],
  'ghost-hand-demo': [step('#replay', 5200)],
  'glow-dots-loader': [step('[data-to="loading"]', 550), step('[data-to="success"]', 2400), step('[data-to="loading"]', 1600), step('[data-to="error"]', 2400)],
  'haptic-scrub-chart': [step(call('early'), 700), step(call('middle')), step(call('late')), step(call('clear'), 1600)],
  'hold-to-talk-lock': [step(call('record'), 700), step(call('lock'), 1700), step(call('cancel'), 1700)],
  'index-scrubber-list': [step(call('b'), 550), step(call('m')), step(call('s')), step(call('clear'), 1400)],
  'intent-quick-add': [step(call('type'), 650), step(call('show'), 1350), step(call('clear'), 2200)],
  'interest-contact-card': [step(call('open'), 650), step(call('close'), 2450)],
  'just-in-time-hint': [step(call('hint'), 650), step(call('dismiss'), 2100)],
  'line-icons': clickSeries('[data-size="32"]', '[data-weight="2"]', '[data-size="20"]', '[data-weight="1.25"]'),
  'liquid-lens-segmented': clickSeries('[value="week"]', '[value="quarter"]', '[value="year"]', '[value="month"]'),
  'minimizing-tab-bar': [step(scroll(.65, '#panel-home'), 650), step(scroll(0, '#panel-home'), 1600), step('#tab-library', 650), step('#tab-home', 1600)],
  'morph-progress': [step('#start', 1000), step('#fail', 2800), step('#retry', 1500), step(null, 21500)],
  'morph-state-icons': clickSeries('[data-msi="play-pause"]', '[data-msi="menu-close"]', '[data-msi="menu-close"]', '[data-msi="plus-check"]', '[data-msi="heart"]'),
  'morphing-island': [step('#bTimer', 650), step('#bUpload', 1300), step('#bExpand', 1750), step('#bClear', 2200)],
  'multi-pull': [step(call('search'), 650), step(call('close-search'), 1750), step(call('compose'), 900), step(call('close-compose'), 1900)],
  'native-scrolly-chart': [step(scroll(.25, '.nsc'), 650), step(scroll(.52, '.nsc'), 1500), step(scroll(.8, '.nsc'), 1500), step(scroll(0, '.nsc'), 1900)],
  'outbox-queue': [step('#drop', 600), step('#c-t1', 750), step('#drop', 1650), step('#c-t1', 3200)],
  'paced-stream-text': [step('#replay', 16300)],
  'pile-list': [step(call('open'), 650), step(call('close'), 2050)],
  'practice-empty-state': [step('[data-teach="done"] button', 650), step('[data-teach="star"] button', 1150), step(key('[data-teach="snooze"] [data-swipe]', 'ArrowLeft'), 1150), step('.demo-reset', 1700)],
  'predictive-back': [step('[data-trip="porto"]', 700), step(call('peek'), 1250), step(call('restore'), 1450), step('.nav-back', 850)],
  'pressure-peek': [step(key('[data-peek]', ' '), 650), step(key('[data-peek]', ' ', 'keyup'), 1800), step(key('body', 'Escape'), 1300)],
  'radial-thumb-menu': [step(call('open'), 600), step(call('select'), 1450), step(call('close'), 1700)],
  'riso-paper-gradient': [step('[data-reprint]', 1500), step(value('[name="registration"]', '.9'), 1100), step(value('[name="registration"]', '.4'), 1350)],
  'scented-filter-chips': clickSeries('[data-filter="budget"]', '[data-filter="balcony"]', '[data-filter="pets"]', '.sfc__clear'),
  'sent-ticket': [step('.st-send', 600), step('.st-tear', 1750), step('.st-again', 1750)],
  'side-project-card': [step('[data-step="1"]', 650), step('.note-knob', 1200), step('.note-knob', 1650), step('[data-step="1"]', 650)],
  'slot-picker-ics': [step(call('pick'), 800), step(call('later'), 1450), step(call('clear'), 1750)],
  'snap-sheet': [step(call('half'), 650), step(call('top'), 1350), step(call('peek'), 1700)],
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
  'unit-morph-chart': [step(call('share'), 650), step(call('speed'), 1400), step(call('region'), 1500), step(call('bars'), 1550)],
  'wavy-progress': clickSeries('[data-mode="busy"]', '[data-mode="finish"]', '[data-mode="idle"]'),
  'window-parallax': [step(call('left'), 650), step(call('right'), 1000), step(call('center'), 1050)],
};

export function createShowcase(scene: Document, slug: string, onInterrupt: () => void) {
  const sequence = slug === 'native-view-morph'
    ? [scene.querySelector('#back') ? step('#back', 2400) : step('[data-morph-card]', 1200)]
    : scenes[slug];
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
