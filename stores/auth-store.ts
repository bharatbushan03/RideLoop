import { create } from 'zustand';

export type AuthChannel = 'email' | 'phone';

type AuthFlowState = {
  channel: AuthChannel;
  contact: string;
  invitationCode: string;
  otpSentAt: number | null;
  setChannel: (channel: AuthChannel) => void;
  setContact: (contact: string) => void;
  setInvitationCode: (code: string) => void;
  markOtpSent: () => void;
  reset: () => void;
};

const initialState = {
  channel: 'email' as AuthChannel,
  contact: '',
  invitationCode: '',
  otpSentAt: null as number | null,
};

export const useAuthStore = create<AuthFlowState>((set) => ({
  ...initialState,
  setChannel: (channel) => set({ channel }),
  setContact: (contact) => set({ contact }),
  setInvitationCode: (invitationCode) => set({ invitationCode }),
  markOtpSent: () => set({ otpSentAt: Date.now() }),
  reset: () => set(initialState),
}));
