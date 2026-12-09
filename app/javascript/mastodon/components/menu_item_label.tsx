import { Icon } from 'mastodon/components/icon';
import type { MenuItem } from 'mastodon/models/dropdown_menu';

export const menuHasIcons = (items: readonly MenuItem[] | undefined) =>
  !!items?.some((item) => item?.icon);

export const MenuItemLabel: React.FC<{
  item: NonNullable<MenuItem>;
  withIconSlot: boolean;
}> = ({ item, withIconSlot }) => {
  if (!withIconSlot) {
    return item.text;
  }

  return (
    <span className='lw-menu-item'>
      {item.icon ? (
        <Icon
          id={item.icon.id}
          icon={item.icon.icon}
          className='lw-menu-item__icon'
        />
      ) : (
        <span className='lw-menu-item__icon' aria-hidden />
      )}
      <span className='lw-menu-item__text'>{item.text}</span>
    </span>
  );
};
