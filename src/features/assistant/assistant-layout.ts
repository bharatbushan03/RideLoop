import { createContext } from 'react';

// The launcher floats over the tab content instead of reserving layout space.
export const ASSISTANT_CLEARANCE = 0;
export const AssistantClearanceContext = createContext(0);

export function assistantAvailableOnTab(name: string): boolean {
  return name === 'Home';
}
