import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { signOut as authSignOut } from '@/services/auth';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth-store';
import type { Profile } from '@/types/database';
import { mapSupabaseAuthError, type AuthError } from '@/utils/auth-errors';
import { isAccountDisabled, isProfileComplete } from '@/utils/profile';

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isProfileComplete: boolean;
  isAccountDisabled: boolean;
  authError: AuthError | null;
  clearAuthError: () => void;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<{ ok: true } | { ok: false; error: AuthError }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<AuthError | null>(null);
  const resetAuthFlow = useAuthStore((state) => state.reset);

  const loadProfile = useCallback(async (userId: string) => {
    try {
      const nextProfile = await fetchProfile(userId);
      setProfile(nextProfile);

      if (!nextProfile) {
        setAuthError({
          code: 'profile_not_found',
          message: 'We could not load your profile. Try signing in again.',
        });
        await authSignOut();
        setSession(null);
        return;
      }

      if (isAccountDisabled(nextProfile.account_status)) {
        setAuthError({
          code: 'account_disabled',
          message:
            nextProfile.account_status === 'banned'
              ? 'Your account has been removed from the pilot.'
              : 'Your account is suspended. Contact the pilot team for help.',
        });
        await authSignOut();
        setSession(null);
        setProfile(null);
      }
    } catch (error) {
      setAuthError(mapSupabaseAuthError(error));
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user.id) {
      return;
    }
    await loadProfile(session.user.id);
  }, [loadProfile, session]);

  useEffect(() => {
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) {
        return;
      }
      setSession(data.session);
      if (data.session?.user.id) {
        void loadProfile(data.session.user.id).finally(() => {
          if (mounted) {
            setIsLoading(false);
          }
        });
      } else {
        setIsLoading(false);
      }
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user.id) {
        void loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const logout = useCallback(async () => {
    const result = await authSignOut();
    if (result.ok) {
      resetAuthFlow();
      setSession(null);
      setProfile(null);
      setAuthError(null);
    }
    return result;
  }, [resetAuthFlow]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      isLoading,
      isAuthenticated: Boolean(session),
      isProfileComplete: isProfileComplete(profile),
      isAccountDisabled: isAccountDisabled(profile?.account_status),
      authError,
      clearAuthError: () => setAuthError(null),
      refreshProfile,
      logout,
    }),
    [session, profile, isLoading, authError, refreshProfile, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
