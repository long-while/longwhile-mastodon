import { createContext, useContext } from 'react';
import type { MutableRefObject } from 'react';

export interface TabPaneState {
  hidden: boolean;
  scrollKeyRef: MutableRefObject<string | null>;
}

export const TabPaneContext = createContext<TabPaneState>({
  hidden: false,
  scrollKeyRef: { current: null },
});

export const useTabPaneHidden = (): boolean => useContext(TabPaneContext).hidden;
