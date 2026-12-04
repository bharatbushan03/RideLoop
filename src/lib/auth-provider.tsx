import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { apiJson, ApiError } from '@/lib/api';
import { clearSessionShell, readSessionShell, writeSessionShell } from '@/lib/session-shell';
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
  pilotAccess: boolean | null;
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

type MobileMeResponse = {
  profile: Profile | null;
  organization: Organization | null;
  pilotAllowed?: boolean | null;
};

async function fetchMobileMe(): Promise<MobileMeResponse> {
  for (let attempt = 0; attempt <= PROFILE_FETCH_RETRIES; attempt += 1) {
    try {
      return await apiJson<MobileMeResponse>('/api/mobile/me');
    } catch (error) {
      const normalizedError =
        error instanceof ApiError
          ? error
          : error instanceof Error
            ? { message: error.message }
            : { message: String(error) };
      if (!isTransientProfileError(normalizedError) || attempt === PROFILE_FETCH_RETRIES) {
        throw error;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }

  throw new Error('Unable to load your GreenCommute profile.');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [pilotAccess, setPilotAccess] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<AuthError | null>(null);
  const resetAuthFlow = useAuthStore((state) => state.reset);
  const queryClient = useQueryClient();
  const meRequests = useRef(new Map<string, Promise<MobileMeResponse | null>>());
  const profileRef = useRef<Profile | null>(null);
  const authEpoch = useRef(0);
  const ignoreSessionUntil = useRef(0);
  profileRef.current = profile;

  const loadMe = useCallback(
    (expectedUserId?: string): Promise<MobileMeResponse | null> => {
      const key = expectedUserId ?? 'current';
      const pending = meRequests.current.get(key);
      if (pending) {
        return pending;
      }

      const request = (async (): Promise<MobileMeResponse | null> => {
        const epoch = authEpoch.current;
        try {
          const response = await fetchMobileMe();
          if (epoch !== authEpoch.current) return null;
          const nextProfile = response.profile;
          setProfile(nextProfile);
          setOrganization(response.organization);
          setPilotAccess(response.pilotAllowed ?? null);
          if (nextProfile?.id) {
            void writeSessionShell({
              userId: nextProfile.id,
              profile: nextProfile,
              organization: response.organization,
              pilotAccess: response.pilotAllowed ?? null,
            });
          }

          if (nextProfile && isAccountDisabled(nextProfile.account_status)) {
            setAuthError({
              code: 'account_disabled',
              message:
                nextProfile.account_status === 'banned'
                  ? 'Your account has been removed from the pilot.'
                  : 'Your account is suspended. Contact the pilot team for help.',
            });
            await authSignOut();
            void clearSessionShell();
            setSession(null);
            setProfile(null);
            setOrganization(null);
            setPilotAccess(null);
            return null;
          }

          setAuthError(null);
          return response;
        } catch (error) {
          const mapped = mapSupabaseAuthError(error);
          const message = error instanceof Error ? error.message.toLowerCase() : '';
          if (mapped.code === 'mobile_access_denied') {
            await authSignOut();
            void clearSessionShell();
            setSession(null);
            setProfile(null);
            setOrganization(null);
            setPilotAccess(null);
            setAuthError(mapped);
            return null;
          }
          if (
            mapped.code === 'profile_not_found' ||
            (error instanceof ApiError &&
              error.status === 403 &&
              message.includes('complete your profile'))
          ) {
            setProfile(null);
            setOrganization(null);
            setPilotAccess(null);
            setAuthError(null);
          } else {
            setAuthError(mapped);
          }
          return null;
        }
      })();

      const tracked = request.finally(() => {
        if (meRequests.current.get(key) === tracked) {
          meRequests.current.delete(key);
        }
      });
      meRequests.current.set(key, tracked);
      return tracked;
    },
    [],
  );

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
    const response = await loadMe(currentUserId);
    return response?.profile ?? null;
  }, [loadMe, session]);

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
    const response = await loadMe(currentUserId);
    return response?.organization ?? null;
  }, [loadMe, session]);

  useEffect(() => {
    let mounted = true;

    const epochAtStart = authEpoch.current;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted || epochAtStart !== authEpoch.current) {
        return;
      }
      setSession(data.session);
      setAnalyticsUserId(data.session?.user.id ?? null);
      const userId = data.session?.user.id;
      if (!userId) {
        setIsLoading(false);
        return;
      }

      const shell = await readSessionShell(userId);
      if (!mounted || epochAtStart !== authEpoch.current) return;
      if (shell) {
        setProfile(shell.profile);
        setOrganization(shell.organization);
        setPilotAccess(shell.pilotAccess);
        setIsLoading(false);
      }

      void loadMe(userId).finally(() => {
        if (mounted) setIsLoading(false);
      });
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted || event === 'INITIAL_SESSION') return;
      if (nextSession && Date.now() < ignoreSessionUntil.current) return;

      setSession(nextSession);
      setAnalyticsUserId(nextSession?.user.id ?? null);

      if (!nextSession?.user.id) {
        queryClient.clear();
        void clearSessionShell();
        setProfile(null);
        setOrganization(null);
        setPilotAccess(null);
        setIsLoading(false);
        return;
      }

      const cachedProfile = profileRef.current;
      if (!cachedProfile || cachedProfile.id !== nextSession.user.id) {
        setIsLoading(true);
      }
      // Defer profile loading so it does not call getSession while the auth
      // client still holds its lock. That deadlock kept sign-out from finishing.
      setTimeout(() => {
        if (!mounted) return;
        void loadMe(nextSession.user.id).finally(() => {
          if (mounted) {
            setIsLoading(false);
          }
        });
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadMe, queryClient]);

  const logout = useCallback(async () => {
    authEpoch.current += 1;
    ignoreSessionUntil.current = Date.now() + 2000;
    resetAuthFlow();
    queryClient.clear();
    void clearSessionShell();
    setSession(null);
    setAnalyticsUserId(null);
    setProfile(null);
    setOrganization(null);
    setPilotAccess(null);
    setAuthError(null);
    setIsLoading(false);

    const result = await Promise.race([
      authSignOut(),
      new Promise<{ ok: true }>((resolve) => {
        setTimeout(() => resolve({ ok: true }), 2500);
      }),
    ]);
    return result;
  }, [queryClient, resetAuthFlow]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      organization,
      isLoading,
      isAuthenticated: Boolean(session),
      pilotAccess,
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
      pilotAccess,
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
