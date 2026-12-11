import { useCallback, useId, useRef, useState } from 'react';

import { FormattedMessage, defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';
import { useLocation } from 'react-router';

import AddIcon from '@/material-icons/400-24px/add.svg?react';
import ArrowBackIcon from '@/material-icons/400-24px/arrow_back.svg?react';
import ChevronLeftIcon from '@/material-icons/400-24px/chevron_left.svg?react';
import ChevronRightIcon from '@/material-icons/400-24px/chevron_right.svg?react';
import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import SettingsSlidersFillIcon from '@/styles/bird-theme-svg/settings-sliders-fill.svg?react';
import SettingsSlidersIcon from '@/styles/bird-theme-svg/settings-sliders.svg?react';
import type { IconProp } from 'mastodon/components/icon';
import { Icon } from 'mastodon/components/icon';
import { WordmarkLogo } from 'mastodon/components/logo';
import {
  HeaderInstallButton,
  useShowHeaderInstall,
} from 'mastodon/features/pwa/components/header_install_button';
import { MobileMenuAvatarButton } from 'mastodon/features/ui/components/mobile_menu_avatar_button';
import { ButtonInTabsBar } from 'mastodon/features/ui/util/columns_context';
import { useHideOnScroll } from 'mastodon/hooks/useHideOnScroll';
import { useIdentity } from 'mastodon/identity_context';
import { useAppSelector } from 'mastodon/store';
import { goBackInApp } from 'mastodon/utils/app_back';
import { isBottomBarRoot } from 'mastodon/utils/bottom_bar_routes';

import { useAppHistory } from './router';

const messages = defineMessages({
  show: { id: 'column_header.show_settings', defaultMessage: 'Show settings' },
  hide: { id: 'column_header.hide_settings', defaultMessage: 'Hide settings' },
  moveLeft: {
    id: 'column_header.moveLeft_settings',
    defaultMessage: 'Move column to the left',
  },
  moveRight: {
    id: 'column_header.moveRight_settings',
    defaultMessage: 'Move column to the right',
  },
  back: { id: 'column_back_button.label', defaultMessage: 'Back' },
});

export const BackButton: React.FC<{
  onlyIcon: boolean;
}> = ({ onlyIcon }) => {
  const history = useAppHistory();
  const intl = useIntl();

  const handleBackClick = useCallback(() => {
    goBackInApp(history);
  }, [history]);

  return (
    <button
      type='button'
      onClick={handleBackClick}
      className={classNames('column-header__back-button', {
        compact: onlyIcon,
      })}
      aria-label={intl.formatMessage(messages.back)}
    >
      <Icon
        id='chevron-left'
        icon={ArrowBackIcon}
        className='column-back-button__icon'
      />
    </button>
  );
};

export interface Props {
  title?: string;
  icon?: string;
  iconComponent?: IconProp;
  active?: boolean;
  children?: React.ReactNode;
  pinned?: boolean;
  multiColumn?: boolean;
  extraButton?: React.ReactNode;
  tabs?: React.ReactNode;
  showBackButton?: boolean;
  placeholder?: boolean;
  appendContent?: React.ReactNode;
  collapseIssues?: boolean;
  onClick?: () => void;
  onMove?: (arg0: number) => void;
  onPin?: () => void;
}

export const ColumnHeader: React.FC<Props> = ({
  title,
  icon,
  iconComponent,
  active,
  children,
  pinned,
  multiColumn,
  extraButton,
  tabs,
  showBackButton,
  placeholder,
  appendContent,
  collapseIssues,
  onClick,
  onMove,
  onPin,
}) => {
  const intl = useIntl();
  const { signedIn } = useIdentity();
  const history = useAppHistory();
  const { pathname } = useLocation();
  const isMobileLayout = useAppSelector(
    (state) => state.meta.get('layout') === 'mobile',
  );
  const [collapsed, setCollapsed] = useState(true);
  const [animating, setAnimating] = useState(false);

  const handleToggleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setCollapsed((value) => !value);
      setAnimating(true);
    },
    [setCollapsed, setAnimating],
  );

  const handleTitleClick = useCallback(() => {
    onClick?.();
  }, [onClick]);

  const handleMoveLeft = useCallback(() => {
    onMove?.(-1);
  }, [onMove]);

  const handleMoveRight = useCallback(() => {
    onMove?.(1);
  }, [onMove]);

  const handleTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      setAnimating(false);
    },
    [setAnimating],
  );

  const handlePin = useCallback(() => {
    if (!pinned) {
      history.replace('/');
    }

    onPin?.();
  }, [history, pinned, onPin]);

  const wrapperClassName = classNames('column-header__wrapper', {
    active,
  });

  const isSubpage =
    signedIn &&
    isMobileLayout &&
    !multiColumn &&
    !tabs &&
    !isBottomBarRoot(pathname);

  const wrapperRef = useRef<HTMLDivElement>(null);
  useHideOnScroll(wrapperRef, isSubpage);

  const collapsibleClassName = classNames('column-header__collapsible', {
    collapsed,
    animating,
  });

  const collapsibleButtonClassName = classNames('column-header__button', {
    active: !collapsed,
  });

  let extraContent, pinButton, moveButtons, backButton, collapseButton;

  if (children) {
    extraContent = (
      <div key='extra-content' className='column-header__collapsible__extra'>
        {children}
      </div>
    );
  }

  if (multiColumn && pinned) {
    pinButton = (
      <button
        className='text-btn column-header__setting-btn'
        onClick={handlePin}
      >
        <Icon id='times' icon={CloseIcon} />{' '}
        <FormattedMessage id='column_header.unpin' defaultMessage='Unpin' />
      </button>
    );

    moveButtons = (
      <div className='column-header__setting-arrows'>
        <button
          title={intl.formatMessage(messages.moveLeft)}
          aria-label={intl.formatMessage(messages.moveLeft)}
          className='icon-button column-header__setting-btn'
          onClick={handleMoveLeft}
        >
          <Icon id='chevron-left' icon={ChevronLeftIcon} />
        </button>
        <button
          title={intl.formatMessage(messages.moveRight)}
          aria-label={intl.formatMessage(messages.moveRight)}
          className='icon-button column-header__setting-btn'
          onClick={handleMoveRight}
        >
          <Icon id='chevron-right' icon={ChevronRightIcon} />
        </button>
      </div>
    );
  } else if (multiColumn && onPin) {
    pinButton = (
      <button
        className='text-btn column-header__setting-btn'
        onClick={handlePin}
      >
        <Icon id='plus' icon={AddIcon} />{' '}
        <FormattedMessage id='column_header.pin' defaultMessage='Pin' />
      </button>
    );
  }

  if (
    !pinned &&
    (isSubpage ||
      (multiColumn && history.location.state?.fromMastodon) ||
      showBackButton)
  ) {
    backButton = <BackButton onlyIcon={!!title} />;
  }

  const centeredTitle = isMobileLayout && !multiColumn && !tabs && !!backButton;

  const buttonClassName = classNames('column-header', {
    active,
    'column-header--tabbed': !!tabs,
    'column-header--subpage': centeredTitle,
  });

  const collapsedContent = [extraContent];

  if (multiColumn) {
    collapsedContent.push(
      <div key='buttons' className='column-header__advanced-buttons'>
        {pinButton}
        {moveButtons}
      </div>,
    );
  }

  if (signedIn && (children || (multiColumn && onPin))) {
    collapseButton = (
      <button
        className={collapsibleButtonClassName}
        title={intl.formatMessage(collapsed ? messages.show : messages.hide)}
        aria-label={intl.formatMessage(
          collapsed ? messages.show : messages.hide,
        )}
        onClick={handleToggleClick}
      >
        <i className='icon-with-badge'>
          <Icon
            id='settings-sliders'
            icon={collapsed ? SettingsSlidersIcon : SettingsSlidersFillIcon}
          />
          {collapseIssues && <i className='icon-with-badge__issue-badge' />}
        </i>
      </button>
    );
  }

  const showInstall = useShowHeaderInstall() && !!tabs && signedIn;

  const hiddenTitleId = useId();
  const hasIcon = icon && iconComponent;
  const hasTitle = hasIcon && title;

  const titleButton = tabs ? (
    <span id={hiddenTitleId} className='column-header__hidden-title'>
      {title}
    </span>
  ) : (
    hasTitle && (
      <button onClick={handleTitleClick} className='column-header__title'>
        {!backButton && (
          <Icon
            id={icon}
            icon={iconComponent}
            className='column-header__icon'
          />
        )}
        {title}
      </button>
    )
  );

  const showMenuAvatar = !backButton && !multiColumn;

  const component = (
    <div className={wrapperClassName} ref={wrapperRef}>
      <h1
        className={buttonClassName}
        aria-labelledby={tabs && hasTitle ? hiddenTitleId : undefined}
      >
        {hasTitle && (
          <>
            {backButton}

            {showMenuAvatar ? (
              <MobileMenuAvatarButton>{titleButton}</MobileMenuAvatarButton>
            ) : (
              titleButton
            )}
          </>
        )}

        {!hasTitle &&
          (backButton ?? (showMenuAvatar && <MobileMenuAvatarButton />))}

        {tabs && (
          <span className='column-header__logo' aria-hidden='true'>
            <WordmarkLogo />
          </span>
        )}

        <div className='column-header__buttons'>
          {extraButton}
          {showInstall ? <HeaderInstallButton /> : collapseButton}
        </div>

        {tabs}
      </h1>

      <div
        className={collapsibleClassName}
        tabIndex={collapsed ? -1 : undefined}
        onTransitionEnd={handleTransitionEnd}
      >
        <div className='column-header__collapsible-inner'>
          {(!collapsed || animating) && collapsedContent}
        </div>
      </div>

      {appendContent}
    </div>
  );

  if (placeholder) {
    return component;
  } else {
    return <ButtonInTabsBar>{component}</ButtonInTabsBar>;
  }
};

// eslint-disable-next-line import/no-default-export
export default ColumnHeader;
