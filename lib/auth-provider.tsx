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
import { setAnalyticsUserId } from '@/services/analytics';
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
  refreshProfile: () => Promise<Profile | null>;
  setProfile: (profile: Profile | null) => void;
  logout: () => Promise<{ ok: true } | { ok: false; error: AuthError }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.warn('fetchProfile error:', error.message);
      return null;
    }

    return data;
  } catch (err) {
    console.warn('fetchProfile exception:', err);
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<AuthError | null>(null);
  const resetAuthFlow = useAuthStore((state) => state.reset);

  const loadProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    try {
      const nextProfile = await fetchProfile(userId);
      setProfile(nextProfile);

      if (nextProfile && isAccountDisabled(nextProfile.account_status)) {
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
        return null;
      }

      setAuthError(null);
      return nextProfile;
    } catch (error) {
      const mapped = mapSupabaseAuthError(error);
      if (mapped.code === 'profile_not_found') {
        setProfile(null);
        setAuthError(null);
      } else {
        setAuthError(mapped);
      }
      return null;
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    let currentUserId = session?.user.id;
    if (!currentUserId) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user.id) {
        setSession(data.session);
        currentUserId = data.session.user.id;
      }
    }
    if (!currentUserId) {
      return null;
    }
    return await loadProfile(currentUserId);
  }, [loadProfile, session]);

  useEffect(() => {
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) {
        return;
      }
      setSession(data.session);
      setAnalyticsUserId(data.session?.user.id ?? null);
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

    const { data: subscription } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;

      setSession(nextSession);
      setAnalyticsUserId(nextSession?.user.id ?? null);

      if (nextSession?.user.id) {
        setIsLoading(true);
        await loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }

      if (mounted) {
        setIsLoading(false);
      }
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
      setAnalyticsUserId(null);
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
      setProfile,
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
