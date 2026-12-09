export const normalize = (value: string) =>
  value.toLocaleLowerCase('ko').replace(/\s+/g, '');

export const tokenize = (query: string) =>
  query.toLocaleLowerCase('ko').split(/\s+/).filter(Boolean);

const includesAll = (haystack: string, tokens: string[]) =>
  tokens.every((token) => haystack.includes(token));

interface RowTerms {
  name: string;
  group: string;
  labels: string[];
  words: string[];
}

export interface RowMatch {
  matches: boolean;
  label?: string;
}

export const matchRow = (row: RowTerms, tokens: string[]): RowMatch => {
  if (tokens.length === 0) return { matches: true };

  const labels = row.labels.map(normalize);
  const haystack = [row.name, row.group, ...row.labels, ...row.words]
    .map(normalize)
    .join('\n');

  if (!includesAll(haystack, tokens)) return { matches: false };
  if (includesAll(normalize(row.name), tokens)) return { matches: true };

  let best: string | undefined;
  let bestScore = 0;
  labels.forEach((label, index) => {
    const score = tokens.filter((token) => label.includes(token)).length;
    if (score > bestScore) {
      bestScore = score;
      best = row.labels[index];
    }
  });

  return { matches: true, label: best };
};

const parseLabels = (raw: string | undefined): string[] => {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
};

const termsOf = (item: HTMLElement): RowTerms => ({
  name: item.querySelector('.settings-overview__link')?.textContent ?? '',
  group:
    item
      .closest('.settings-overview__group')
      ?.querySelector('.settings-overview__heading')?.textContent ?? '',
  labels: parseLabels(item.dataset.settingsSearchLabels),
  words: (item.dataset.settingsSearchWords ?? '').split(' ').filter(Boolean),
});

const showMatch = (item: HTMLElement, label: string | undefined) => {
  const link = item.querySelector('.settings-overview__link');
  const slot = item.querySelector<HTMLElement>('.settings-overview__match');
  if (!link || !slot) return;

  slot.textContent = label ?? '';
  slot.hidden = !label;
  link.classList.toggle('settings-overview__link--matched', Boolean(label));
};

const CHILD_CLASS = 'settings-overview__item--child';

export const isRowShown = (child: boolean, tokens: string[], match: RowMatch) =>
  tokens.length === 0 ? !child : match.matches;

const filter = (
  root: HTMLElement,
  rows: [HTMLElement, RowTerms][],
  query: string,
  empty: HTMLElement | null,
) => {
  const tokens = tokenize(query);
  let visible = 0;

  rows.forEach(([item, terms]) => {
    const match = matchRow(terms, tokens);
    const shown = isRowShown(item.classList.contains(CHILD_CLASS), tokens, match);
    item.hidden = !shown;
    showMatch(item, shown ? match.label : undefined);
    if (shown) visible += 1;
  });

  root
    .querySelectorAll<HTMLElement>('.settings-overview__group')
    .forEach((group) => {
      group.hidden = !group.querySelector(
        '.settings-overview__item:not([hidden])',
      );
    });

  if (empty) empty.hidden = visible > 0;
};

const openFirst = (root: HTMLElement) => {
  root
    .querySelector<HTMLAnchorElement>(
      '.settings-overview__item:not([hidden]) .settings-overview__link',
    )
    ?.click();
};

export const setupSettingsSearch = () => {
  const input = document.querySelector<HTMLInputElement>(
    'input[data-settings-search]',
  );
  const root = document.querySelector<HTMLElement>('.settings-overview');
  if (!input || !root) return;

  const rows = Array.from(
    root.querySelectorAll<HTMLElement>('.settings-overview__item'),
    (item): [HTMLElement, RowTerms] => [item, termsOf(item)],
  );
  const empty = document.querySelector<HTMLElement>('.settings-search__empty');
  const run = () => {
    filter(root, rows, input.value, empty);
  };

  input.addEventListener('input', run);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing && input.value.trim()) {
      event.preventDefault();
      openFirst(root);
    } else if (event.key === 'Escape' && input.value) {
      input.value = '';
      run();
    }
  });

  if (input.value) run();
};
