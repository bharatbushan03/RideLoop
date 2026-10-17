import { create } from 'zustand';

import type { UserRolePreference } from '@/types';

type AppUiState = {
  preferredRole: UserRolePreference;
  hasSeenWelcome: boolean;
  setPreferredRole: (role: UserRolePreference) => void;
  setHasSeenWelcome: (value: boolean) => void;
  reset: () => void;
};

const initialState = {
  preferredRole: 'undecided' as UserRolePreference,
  hasSeenWelcome: false,
};

export const useAppStore = create<AppUiState>((set) => ({
  ...initialState,
  setPreferredRole: (preferredRole) => set({ preferredRole }),
  setHasSeenWelcome: (hasSeenWelcome) => set({ hasSeenWelcome }),
  reset: () => set(initialState),
}));
