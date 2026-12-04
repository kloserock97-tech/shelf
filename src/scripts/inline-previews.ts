import { showPreviewSize } from './preview-tools';
import { createShowcase } from './showcase';

interface Preview {
  player: HTMLElement;
  play: HTMLButtonElement;
  frame?: HTMLIFrameElement;
  visible: boolean;
  canPlay: boolean;
  nearby: number;
  loaded: boolean;
  showcase?: ReturnType<typeof createShowcase>;
  requested: boolean;
  interacting?: boolean;
  focusOnReady: boolean;
  failed: boolean;
}

const PRELOAD_MARGIN = 480;
const MAX_PRELOAD_FRAMES = 9;
const MAX_PRELOAD_GPU_FRAMES = 2;
const SCROLL_IDLE = 180;
const PLAY_VISIBILITY = 0.5;

const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

// Keep a usable layout viewport at the card's aspect ratio, so the scene fills the whole preview.
function fit(preview: Preview) {
  const { player, frame } = preview;
  const { width, height } = player.getBoundingClientRect();
  if (!frame || !width || !height) return;
  const phone = player.dataset.device === 'phone';
  const scale = Math.min(1, width / (phone ? 390 : 520), phone ? height / 700 : 1);
  const layoutWidth = Math.ceil(width / scale);
  const layoutHeight = Math.ceil(height / scale);
  frame.style.width = `${layoutWidth}px`;
  frame.style.height = `${layoutHeight}px`;
  frame.style.setProperty('--preview-scale', String(scale));
  if (player.hasAttribute('data-ready')) showPreviewSize(player, layoutWidth, layoutHeight);
}

export function initInlinePreviews(grid: HTMLElement, reduceMotion: MediaQueryList, openCard: (card: HTMLElement) => void) {
  const previews = new Map<HTMLElement, Preview>();
  for (const player of grid.querySelectorAll<HTMLElement>('[data-inline-preview]')) {
    const play = player.querySelector<HTMLButtonElement>('[data-inline-play]');
    if (!play) continue;
    play.hidden = !reduceMotion.matches && !saveData();
    previews.set(player, { player, play, visible: false, canPlay: false, nearby: 0, loaded: false, requested: false, focusOnReady: false, failed: false });
  }
  if (!previews.size) return () => {};

  const active = new Set<Preview>();
  let scrollTimer = 0;
  const resize = new ResizeObserver((entries) => {
    for (const { target } of entries) fit(previews.get(target as HTMLElement)!);
  });

  function stop(preview: Preview) {
    if (document.activeElement === preview.frame) {
      preview.player.closest('.sh-card')?.querySelector<HTMLElement>('.sh-card__title')?.focus({ preventScroll: true });
    }
    preview.frame?.remove();
    preview.frame = undefined;
    preview.showcase?.destroy();
    preview.showcase = undefined;
    preview.loaded = false;
    active.delete(preview);
    resize.unobserve(preview.player);
    preview.player.removeAttribute('data-ready');
    preview.player.removeAttribute('aria-busy');
    const tools = preview.player.querySelector<HTMLElement>('[data-preview-tools]');
    if (tools) tools.hidden = true;
    preview.play.hidden = !reduceMotion.matches && !saveData() && !preview.failed;
  }

  function reveal(preview: Preview) {
    const { player, play, frame } = preview;
    if (!frame || player.hasAttribute('data-ready')) return;
    player.setAttribute('data-ready', '');
    frame.removeAttribute('tabindex');
    fit(preview);
    if (preview.focusOnReady && (document.activeElement === play || player.closest('.sh-card__stage')?.contains(document.activeElement))) {
      frame.focus({ preventScroll: true });
    }
    preview.focusOnReady = false;
    play.hidden = true;
  }

  function start(preview: Preview) {
    const { player } = preview;
    const frame = document.createElement('iframe');
    frame.className = 'sh-card__frame';
    frame.title = player.dataset.previewTitle!;
    frame.allow = "fullscreen; clipboard-write; autoplay 'none'";
    frame.tabIndex = -1;
    frame.addEventListener('load', () => {
      if (preview.frame !== frame) return;
      const scene = frame.contentDocument;
      // A missing local demo can resolve to the catalogue's 404 page.
      if (!scene?.body || scene.querySelector('.sh-app > .sh-sidebar')) {
        preview.failed = true;
        stop(preview);
        return;
      }
      preview.loaded = true;
      player.removeAttribute('aria-busy');
      scene.addEventListener('click', (event) => {
        if (!event.isTrusted || event.defaultPrevented || !event.detail || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const hit = event.target as Element | null;
        const stageRoot = hit?.parentElement === scene.body && hit?.matches('main:not([tabindex]):not([contenteditable])');
        if (hit !== scene.body && hit !== scene.documentElement && !stageRoot) return;
        const card = player.closest<HTMLElement>('.sh-card');
        if (card) openCard(card);
      });
      preview.showcase?.destroy();
      const slug = player.closest<HTMLElement>('.sh-card')?.dataset.slug;
      preview.showcase = slug ? createShowcase(scene, slug, () => { preview.interacting = true; }) : undefined;
      if (preview.requested || preview.interacting) preview.showcase?.interrupt();
      update(preview);
    });
    const url = new URL(player.dataset.inlinePreview!, location.href);
    url.searchParams.set('inline', '1');
    frame.src = url.href;
    player.setAttribute('aria-busy', 'true');
    preview.frame = frame;
    active.add(preview);
    fit(preview);
    player.prepend(frame);
    resize.observe(player);
  }

  function update(preview: Preview) {
    if (preview.loaded && (!scrollTimer || !preview.visible || preview.requested)) reveal(preview);
    preview.showcase?.setPlaying(preview.canPlay && preview.player.hasAttribute('data-ready') && !scrollTimer && !document.hidden && !reduceMotion.matches);
  }

  function sync() {
    if (document.hidden) {
      for (const preview of active) preview.showcase?.setPlaying(false);
      return;
    }
    if (grid.inert) {
      // Embedded documents can move focus even after loading. Release them while a dialog owns it.
      for (const preview of active) stop(preview);
      return;
    }
    const automatic = !reduceMotion.matches && !saveData();
    for (const preview of previews.values()) {
      preview.play.hidden = preview.player.hasAttribute('data-ready') || automatic && !preview.failed;
    }
    const candidates = [...previews.values()].filter(({ requested, visible, nearby, failed }) => !failed &&
      (requested && visible || automatic && (visible || nearby > 0)));
    const priority = ({ requested, visible }: Preview) => requested ? 2 : visible ? 1 : 0;
    candidates.sort((a, b) => priority(b) - priority(a) || b.nearby - a.nearby);
    // A card that's already live keeps its scene until the whole preview leaves the screen.
    const chosen = new Set(candidates.filter(({ visible, player }) => visible && player.hasAttribute('data-ready')));
    let gpuFrames = [...chosen].filter(({ player }) => player.hasAttribute('data-gpu')).length;
    for (const preview of candidates) {
      if (chosen.has(preview)) continue;
      const gpu = preview.player.hasAttribute('data-gpu');
      if (!preview.visible && (chosen.size >= MAX_PRELOAD_FRAMES || gpu && gpuFrames >= MAX_PRELOAD_GPU_FRAMES)) continue;
      if (gpu) gpuFrames++;
      chosen.add(preview);
    }
    for (const preview of active) if (!chosen.has(preview)) stop(preview);
    for (const preview of chosen) {
      if (!preview.frame) start(preview);
      update(preview);
    }
  }

  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const preview = previews.get(entry.target as HTMLElement)!;
      if (preview.visible && !entry.isIntersecting) {
        preview.requested = false;
        preview.interacting = false;
        preview.focusOnReady = false;
        preview.showcase?.reset();
      }
      preview.visible = entry.isIntersecting;
      preview.canPlay = entry.intersectionRatio >= PLAY_VISIBILITY;
    }
    sync();
  }, { threshold: [0, PLAY_VISIBILITY] });
  const preload = new IntersectionObserver((entries) => {
    for (const entry of entries) previews.get(entry.target as HTMLElement)!.nearby = entry.intersectionRatio;
    sync();
  }, { rootMargin: `${PRELOAD_MARGIN}px 0px`, threshold: [0, 0.25, 0.5, 0.75, 1] });
  for (const player of previews.keys()) {
    visibility.observe(player);
    preload.observe(player);
  }

  grid.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (!target.closest('[data-inline-play]')) return;
    const player = target.closest('.sh-card__stage')?.querySelector<HTMLElement>('[data-inline-preview]');
    const preview = player && previews.get(player);
    if (!preview) return;
    event.preventDefault();
    preview.failed = false;
    preview.requested = true;
    preview.visible = true;
    preview.showcase?.interrupt();
    if (preview.frame && preview.player.hasAttribute('data-ready')) {
      preview.frame.focus({ preventScroll: true });
    } else {
      preview.focusOnReady = true;
      sync();
    }
  });
  reduceMotion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('scroll', () => {
    if (!scrollTimer) for (const preview of active) preview.showcase?.setPlaying(false);
    clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      scrollTimer = 0;
      sync();
    }, SCROLL_IDLE);
  }, { capture: true, passive: true });
  new MutationObserver(sync).observe(grid, { attributes: true, attributeFilter: ['inert'] });

  return sync;
}
