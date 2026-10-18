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
import type { Profile, Organization } from '@/types/database';
import { mapSupabaseAuthError, type AuthError } from '@/utils/auth-errors';
import { isAccountDisabled, isProfileComplete } from '@/utils/profile';

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  organization: Organization | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isProfileComplete: boolean;
  isAccountDisabled: boolean;
  authError: AuthError | null;
  clearAuthError: () => void;
  refreshProfile: () => Promise<Profile | null>;
  setProfile: (profile: Profile | null) => void;
  refreshOrganization: () => Promise<Organization | null>;
  setOrganization: (org: Organization | null) => void;
  logout: () => Promise<{ ok: true } | { ok: false; error: AuthError }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const PROFILE_FETCH_RETRIES = 2;

function isTransientProfileError(error: { message?: string; status?: number }): boolean {
  const message = error.message?.toLowerCase() ?? '';
  return (
    error.status === 408 ||
    error.status === 429 ||
    error.status === 500 ||
    error.status === 502 ||
    error.status === 503 ||
    error.status === 504 ||
    message.includes('gateway timeout') ||
    message.includes('network request failed') ||
    message.includes('timeout')
  );
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  for (let attempt = 0; attempt <= PROFILE_FETCH_RETRIES; attempt += 1) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!error) {
        return data;
      }

      if (!isTransientProfileError(error) || attempt === PROFILE_FETCH_RETRIES) {
        console.warn('fetchProfile error:', error.message);
        return null;
      }
    } catch (error) {
      const normalizedError = error instanceof Error ? error : { message: String(error) };
      if (!isTransientProfileError(normalizedError) || attempt === PROFILE_FETCH_RETRIES) {
        console.warn('fetchProfile exception:', normalizedError.message);
        return null;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }

  return null;
}

async function fetchOrganization(orgId: string | null): Promise<Organization | null> {
  if (!orgId) {
    return null;
  }

  for (let attempt = 0; attempt <= PROFILE_FETCH_RETRIES; attempt += 1) {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', orgId)
        .maybeSingle();

      if (!error) {
        return data as Organization | null;
      }

      if (!isTransientProfileError(error) || attempt === PROFILE_FETCH_RETRIES) {
        console.warn('fetchOrganization error:', error.message);
        return null;
      }
    } catch (error) {
      const normalizedError = error instanceof Error ? error : { message: String(error) };
      if (!isTransientProfileError(normalizedError) || attempt === PROFILE_FETCH_RETRIES) {
        console.warn('fetchOrganization exception:', normalizedError.message);
        return null;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }

  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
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
        setOrganization(null);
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

  const loadOrganization = useCallback(
    async (userId: string): Promise<Organization | null> => {
      const profile = await loadProfile(userId);
      if (!profile || !profile.organization_id) {
        return null;
      }
      return await fetchOrganization(profile.organization_id);
    },
    [loadProfile],
  );

  const refreshOrganization = useCallback(async (): Promise<Organization | null> => {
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
    return await loadOrganization(currentUserId);
  }, [loadOrganization]);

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
            void loadOrganization(data.session.user.id).finally(() => {
              if (mounted) {
                setIsLoading(false);
              }
            });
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
        await loadOrganization(nextSession.user.id);
      } else {
        setProfile(null);
        setOrganization(null);
      }

      if (mounted) {
        setIsLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile, loadOrganization]);

  const logout = useCallback(async () => {
    const result = await authSignOut();
    if (result.ok) {
      resetAuthFlow();
      setSession(null);
      setAnalyticsUserId(null);
      setProfile(null);
      setOrganization(null);
      setAuthError(null);
    }
    return result;
  }, [resetAuthFlow]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      organization,
      isLoading,
      isAuthenticated: Boolean(session),
      isProfileComplete: isProfileComplete(profile),
      isAccountDisabled: isAccountDisabled(profile?.account_status),
      authError,
      clearAuthError: () => setAuthError(null),
      refreshProfile,
      setProfile,
      refreshOrganization,
      setOrganization,
      logout,
    }),
    [
      session,
      profile,
      organization,
      isLoading,
      authError,
      refreshProfile,
      refreshOrganization,
      logout,
    ],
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
