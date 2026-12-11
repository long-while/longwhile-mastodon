import { createMemoryHistory } from 'history';

import { attachComposeUnderlay, installPageTransitions } from '../page_transition';

const UNDERLAY = '.lw-page-layer--compose-underlay';

describe('compose sheet underlay', () => {
  let uninstall: () => void;
  const history = createMemoryHistory({ initialEntries: ['/home'] });

  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    document.body.innerHTML =
      '<div class="columns-area__panels"><div class="columns-area__panels__main"><p>home</p></div></div><div class="host"></div>';
    uninstall = installPageTransitions(history);
  });

  afterEach(() => {
    uninstall();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('lays the picture of the previous screen only once the sheet is drawn, so a failed load stays visible', () => {
    history.push('/publish');
    expect(document.querySelector(UNDERLAY)).toBeNull();

    attachComposeUnderlay(document.querySelector<HTMLElement>('.host'));
    const layer = document.querySelector(UNDERLAY);
    expect(layer?.parentElement?.classList.contains('host')).toBe(true);
    expect(layer?.textContent).toContain('home');

    history.push('/home');
    expect(document.querySelector(UNDERLAY)).toBeNull();
  });

  it('does not lay a stale picture when the sheet never opened', () => {
    history.push('/publish');
    history.push('/home');
    attachComposeUnderlay(document.querySelector<HTMLElement>('.host'));
    expect(document.querySelector(UNDERLAY)).toBeNull();
  });
});
