import { langOf, t } from '../lib/i18n';

function isDark(surface: HTMLElement) {
  const scheme = getComputedStyle(surface).colorScheme;
  return scheme === 'dark' || (scheme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
}

export function syncPreviewTheme(surface: HTMLElement) {
  const button = surface.querySelector<HTMLButtonElement>('[data-action="preview-theme"]');
  if (!button) return;
  const dark = isDark(surface);
  const label = t(langOf(document.documentElement.lang), dark ? 'previewThemeLight' : 'previewThemeDark');
  button.dataset.tone = dark ? 'dark' : 'light';
  button.setAttribute('aria-label', label);
  button.title = label;
}

export function togglePreviewTheme(surface: HTMLElement) {
  surface.dataset.previewTheme = isDark(surface) ? 'light' : 'dark';
  syncPreviewTheme(surface);
}

export function showPreviewSize(surface: HTMLElement, width: number, height: number) {
  const tools = surface.querySelector<HTMLElement>('[data-preview-tools]');
  const size = tools?.querySelector<HTMLElement>('[data-preview-size]');
  if (!tools || !size || !width || !height) return;
  if (tools.hidden) syncPreviewTheme(surface);
  size.textContent = `${width} × ${height} px`;
  tools.hidden = false;
}
