import {
  classifyLink,
  innerPathFor,
  interceptedPath,
  outerPathFor,
} from '../paths';

const here = new URL(
  'https://example.test/settings/profile',
) as unknown as Location;

const clickOn = (html: string, extra: Partial<MouseEvent> = {}) => {
  document.body.innerHTML = html;
  const target = document.querySelector('[data-hit]') ?? document.body;
  return interceptedPath(
    {
      defaultPrevented: false,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      target,
      ...extra,
    },
    here,
  );
};

describe('settings frame paths', () => {
  it('maps the in-app address to the server address and back', () => {
    expect(innerPathFor('/config', '')).toBe('/settings/profile');
    expect(innerPathFor('/config/settings/account', '?a=1')).toBe(
      '/settings/account?a=1',
    );
    expect(outerPathFor('/settings/account')).toBe('/config/settings/account');
  });
});

describe('interceptedPath', () => {
  it('takes a plain same-origin link, also from an icon inside it', () => {
    expect(
      clickOn('<a href="/settings/account"><svg data-hit></svg></a>'),
    ).toBe('/settings/account');
  });

  it('takes a link that lives in another window (the embedded frame)', () => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    if (!doc) throw new Error('no frame document');
    doc.body.innerHTML =
      '<a href="/settings/account"><span data-hit>x</span></a>';
    const target = doc.querySelector('[data-hit]');

    expect(
      interceptedPath(
        {
          defaultPrevented: false,
          button: 0,
          metaKey: false,
          ctrlKey: false,
          shiftKey: false,
          altKey: false,
          target,
        },
        here,
      ),
    ).toBe('/settings/account');
    frame.remove();
  });

  it('leaves links the browser must handle', () => {
    expect(
      clickOn('<a href="/follow_cleanup" target="_top" data-hit>x</a>'),
    ).toBeNull();
    expect(
      clickOn('<a href="/auth/sign_out" data-method="delete" data-hit>x</a>'),
    ).toBeNull();
    expect(
      clickOn('<a href="/x" data-confirm="sure?" data-hit>x</a>'),
    ).toBeNull();
    expect(clickOn('<a href="https://other.test/x" data-hit>x</a>')).toBeNull();
    expect(clickOn('<a href="#part" data-hit>x</a>')).toBeNull();
    expect(
      clickOn('<a href="/x" data-hit>x</a>', { metaKey: true }),
    ).toBeNull();
    expect(clickOn('<button data-hit>x</button>')).toBeNull();
  });

  it('only takes server-rendered settings paths, web app pages go to the top window', () => {
    expect(clickOn('<a href="/admin/reports" data-hit>x</a>')).toBe(
      '/admin/reports',
    );
    expect(clickOn('<a href="/filters/1/edit" data-hit>x</a>')).toBe(
      '/filters/1/edit',
    );
    expect(clickOn('<a href="/invites" data-hit>x</a>')).toBe('/invites');
    expect(clickOn('<a href="/@someone" data-hit>x</a>')).toBeNull();
    expect(clickOn('<a href="/@someone/123" data-hit>x</a>')).toBeNull();

    document.body.innerHTML = '<a href="/@someone/123#top" data-hit>x</a>';
    const link = classifyLink(
      {
        defaultPrevented: false,
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        target: document.querySelector('[data-hit]'),
      },
      here,
    );
    expect(link).toEqual({ kind: 'top', path: '/@someone/123#top' });
  });

  it('does nothing for the page already shown and for a bare #', () => {
    expect(clickOn('<a href="/settings/profile" data-hit>x</a>')).toBeNull();
    expect(clickOn('<a href="#" data-hit>x</a>')).toBeNull();

    document.body.innerHTML = '<a href="/settings/profile" data-hit>x</a>';
    const link = classifyLink(
      {
        defaultPrevented: false,
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        target: document.querySelector('[data-hit]'),
      },
      here,
    );
    expect(link).toEqual({ kind: 'same' });
  });
});
