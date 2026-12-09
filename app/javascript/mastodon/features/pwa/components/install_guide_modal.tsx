import { FormattedMessage } from 'react-intl';

import { ModalShell } from 'mastodon/components/modal_shell';

const ShareGlyph: React.FC = () => (
  <svg
    className='install-guide__glyph'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.8'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    focusable='false'
  >
    <path d='M12 3v12' />
    <path d='M8 7l4-4 4 4' />
    <path d='M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2' />
  </svg>
);

const AddGlyph: React.FC = () => (
  <svg
    className='install-guide__glyph'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.8'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    focusable='false'
  >
    <rect x='4' y='4' width='16' height='16' rx='3' />
    <path d='M12 8v8M8 12h8' />
  </svg>
);

const AppGlyph: React.FC = () => (
  <svg
    className='install-guide__glyph'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.8'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    focusable='false'
  >
    <rect x='7' y='2' width='10' height='20' rx='2' />
    <path d='M11 18h2' />
  </svg>
);

const SafariMenuGlyph: React.FC = () => (
  <svg
    className='install-guide__glyph'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.8'
    strokeLinecap='round'
    aria-hidden='true'
    focusable='false'
  >
    <path d='M5 7h14M5 12h14M5 17h14' />
  </svg>
);

const MenuGlyph: React.FC = () => (
  <svg
    className='install-guide__glyph'
    viewBox='0 0 24 24'
    fill='currentColor'
    stroke='none'
    aria-hidden='true'
    focusable='false'
  >
    <circle cx='12' cy='5' r='1.8' />
    <circle cx='12' cy='12' r='1.8' />
    <circle cx='12' cy='19' r='1.8' />
  </svg>
);

const Step: React.FC<{ glyph: React.ReactNode; children: React.ReactNode }> = ({
  glyph,
  children,
}) => (
  <li className='install-guide__step'>
    {glyph}
    <span className='install-guide__text'>{children}</span>
  </li>
);

const OpenStep: React.FC = () => (
  <Step glyph={<AppGlyph />}>
    <FormattedMessage
      id='pwa.install_guide.step_open'
      defaultMessage='Open it from the new icon on your home screen.'
    />
  </Step>
);

export const safariUrlFor = (href: string): string =>
  href.replace(/^https?:\/\//, (scheme) => `x-safari-${scheme}`);

const OpenInSafariLink: React.FC<{ children?: React.ReactNode }> = ({
  children,
}) => (
  <a
    className='install-guide__safari-link'
    href={safariUrlFor(window.location.href)}
  >
    {children}
  </a>
);

const IosSteps: React.FC = () => (
  <>
    <ol className='install-guide__steps'>
      <Step glyph={<SafariMenuGlyph />}>
        <FormattedMessage
          id='pwa.install_guide.step_menu'
          defaultMessage='Tap the menu button next to the address bar.'
        />
      </Step>
      <Step glyph={<ShareGlyph />}>
        <FormattedMessage
          id='pwa.install_guide.step_share'
          defaultMessage='Choose the Share button.'
        />
      </Step>
      <Step glyph={<AddGlyph />}>
        <FormattedMessage
          id='pwa.install_guide.step_add'
          defaultMessage='Tap “More”, then choose “Add to Home Screen”.'
        />
      </Step>
    </ol>

    <p className='lw-modal__hint install-guide__note'>
      <FormattedMessage
        id='pwa.install_guide.other_browser'
        defaultMessage='Can’t follow these steps? <link>Open this page in Safari.</link>'
        values={{
          link: (chunks) => <OpenInSafariLink>{chunks}</OpenInSafariLink>,
        }}
      />
    </p>
  </>
);

const AndroidSteps: React.FC = () => (
  <>
    <ol className='install-guide__steps'>
      <Step glyph={<MenuGlyph />}>
        <FormattedMessage
          id='pwa.install_guide.android.step_menu'
          defaultMessage='Tap the ⋮ menu at the top right of the browser.'
        />
      </Step>
      <Step glyph={<AddGlyph />}>
        <FormattedMessage
          id='pwa.install_guide.android.step_add'
          defaultMessage='Choose “Install app” or “Add to Home screen”.'
        />
      </Step>
      <OpenStep />
    </ol>

    <p className='lw-modal__hint'>
      <FormattedMessage
        id='pwa.install_guide.android.samsung'
        defaultMessage='Samsung Internet: ≡ menu at the bottom → “Add page to” → “Home screen”.'
      />
    </p>
  </>
);

export const InstallGuideModal: React.FC<{
  onClose: () => void;
  platform?: 'ios' | 'android';
}> = ({ onClose, platform = 'ios' }) => (
  <ModalShell
    className='install-guide'
    onClose={onClose}
    title={
      <FormattedMessage
        id='pwa.install_guide.title'
        defaultMessage='Add to Home Screen'
      />
    }
  >
    {platform === 'android' ? <AndroidSteps /> : <IosSteps />}
  </ModalShell>
);

// eslint-disable-next-line import/no-default-export
export default InstallGuideModal;
