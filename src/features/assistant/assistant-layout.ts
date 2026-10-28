import { createContext } from 'react';

// Reserved outside the tab screens' scroll viewport: no ride action sits under the FAB.
export const ASSISTANT_CLEARANCE = 76;
export const AssistantClearanceContext = createContext(0);

export function assistantAvailableOnTab(name: string): boolean {
  return name === 'Home';
}
