import { createContext } from 'react';

export interface AnnouncementNav {
  onPrev: () => void;
  onNext: () => void;
  disabled: boolean;
}

export const AnnouncementNavContext = createContext<AnnouncementNav | null>(
  null,
);
