import classNames from 'classnames';
import { Link } from 'react-router-dom';

import {
  MenuItemLabel,
  menuHasIcons,
} from 'mastodon/components/menu_item_label';
import type { MenuItem } from 'mastodon/models/dropdown_menu';
import {
  hiddenSeparatorIndexes,
  isActionItem,
  isExternalLinkItem,
} from 'mastodon/models/dropdown_menu';

export const ActionsModal: React.FC<{
  actions: MenuItem[];
  onClick: React.MouseEventHandler;
}> = ({ actions, onClick }) => {
  const withIconSlot = menuHasIcons(actions);
  const hiddenSeparators = hiddenSeparatorIndexes(actions);

  return (
    <div className='modal-root__modal actions-modal'>
      <ul>
        {actions.map((option, i: number) => {
          if (option === null) {
            return hiddenSeparators.has(i) ? null : (
              <li key={`sep-${i}`} className='dropdown-menu__separator' />
            );
          }

          const { text, dangerous } = option;

          let element: React.ReactElement;

          if (isActionItem(option)) {
            element = (
              <button onClick={onClick} data-index={i}>
                <MenuItemLabel item={option} withIconSlot={withIconSlot} />
              </button>
            );
          } else if (isExternalLinkItem(option)) {
            element = (
              <a
                href={option.href}
                target={option.target ?? '_target'}
                data-method={option.method}
                rel='noopener'
                onClick={onClick}
                data-index={i}
              >
                <MenuItemLabel item={option} withIconSlot={withIconSlot} />
              </a>
            );
          } else {
            element = (
              <Link to={option.to} onClick={onClick} data-index={i}>
                <MenuItemLabel item={option} withIconSlot={withIconSlot} />
              </Link>
            );
          }

          return (
            <li
              className={classNames({
                'dropdown-menu__item--dangerous': dangerous,
              })}
              key={`${text}-${i}`}
            >
              {element}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
