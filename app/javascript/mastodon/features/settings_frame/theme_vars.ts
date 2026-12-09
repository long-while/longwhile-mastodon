export const THEME_VAR_PREFIX = '--color-';

export type ThemeVars = Record<string, string>;

export const readThemeVars = (style: CSSStyleDeclaration): ThemeVars => {
  const vars: ThemeVars = {};
  for (let i = 0; i < style.length; i++) {
    const name = style.item(i);
    if (name.startsWith(THEME_VAR_PREFIX)) {
      vars[name] = style.getPropertyValue(name).trim();
    }
  }
  return vars;
};

export const changedThemeVars = (
  next: ThemeVars,
  applied: ThemeVars,
): ThemeVars => {
  const changes: ThemeVars = {};
  for (const [name, value] of Object.entries(next)) {
    if (applied[name] !== value) changes[name] = value;
  }
  for (const name of Object.keys(applied)) {
    if (!(name in next)) changes[name] = '';
  }
  return changes;
};

export const themeClassOf = (body: HTMLElement): string =>
  Array.from(body.classList)
    .filter((name) => name.startsWith('theme-'))
    .sort()
    .join(' ');

const DISPLAY_SETTING_CLASSES = new Set([
  'system-font',
  'custom-scrollbars',
  'reduce-motion',
  'no-reduce-motion',
  'rtl',
]);

export const appearanceClassesOf = (body: HTMLElement): string =>
  Array.from(body.classList)
    .filter(
      (name) => name.startsWith('theme-') || DISPLAY_SETTING_CLASSES.has(name),
    )
    .sort()
    .join(' ');

export const syncThemeVars = (
  source: HTMLElement,
  target: HTMLElement,
  applied: ThemeVars,
): ThemeVars => {
  if (themeClassOf(source) !== themeClassOf(target)) return applied;

  const view = source.ownerDocument.defaultView;
  if (!view) return applied;

  const next = readThemeVars(view.getComputedStyle(source));
  const changes = changedThemeVars(next, applied);
  for (const [name, value] of Object.entries(changes)) {
    if (value) target.style.setProperty(name, value);
    else target.style.removeProperty(name);
  }
  return next;
};
