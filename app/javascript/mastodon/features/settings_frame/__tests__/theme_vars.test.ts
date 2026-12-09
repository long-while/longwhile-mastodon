import {
  appearanceClassesOf,
  changedThemeVars,
  themeClassOf,
} from '../theme_vars';

describe('changedThemeVars', () => {
  it('returns only values that differ from what was applied', () => {
    expect(
      changedThemeVars(
        { '--color-bg': '#fff', '--color-fg': '#000' },
        { '--color-bg': '#fff', '--color-fg': '#111' },
      ),
    ).toEqual({ '--color-fg': '#000' });
  });

  it('clears names that disappeared from the source', () => {
    expect(changedThemeVars({}, { '--color-bg': '#fff' })).toEqual({
      '--color-bg': '',
    });
  });
});

describe('themeClassOf', () => {
  it('keeps only theme classes, order-independent', () => {
    const a = document.createElement('body');
    a.className = 'app-body theme-mastodon-bird-ui-light layout-single-column';
    const b = document.createElement('body');
    b.className = 'admin theme-mastodon-bird-ui-light';
    expect(themeClassOf(a)).toBe(themeClassOf(b));
  });
});

describe('appearanceClassesOf', () => {
  const body = (className: string) => {
    const el = document.createElement('body');
    el.className = className;
    return el;
  };

  it('ignores page-specific classes', () => {
    expect(
      appearanceClassesOf(
        body(
          'app-body layout-single-column theme-mastodon-bird-ui-dark no-reduce-motion',
        ),
      ),
    ).toBe(
      appearanceClassesOf(
        body('admin settings-embedded no-reduce-motion theme-mastodon-bird-ui-dark'),
      ),
    );
  });

  it('notices a theme change', () => {
    expect(appearanceClassesOf(body('theme-mastodon-bird-ui-light'))).not.toBe(
      appearanceClassesOf(body('theme-mastodon-bird-ui-dark')),
    );
  });
});
