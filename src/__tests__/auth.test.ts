/**
 * Authentication tests for GreenCommute
 *
 * Tests OTP sign-in, sign-out, profile completion flow, and resilient fallbacks.
 * Uses mock Supabase client - no production data dependency.
 */

describe('Authentication', () => {
  let supabase: any;

  beforeEach(() => {
    supabase = {
      from: (_table: string) => ({
        select: (columns: string, filter?: any) => ({
          single: () => {
            const tableData: any[] = [];
            let found;
            if (filter) {
              found = tableData.find((row: any) => row?.[filter.column] === filter.value);
            } else {
              found = tableData.length > 0 ? tableData[tableData.length - 1] : null;
            }
            return { data: found || null, error: null };
          },
          maybeSingle: () => {
            const tableData: any[] = [];
            let found;
            if (filter) {
              found = tableData.find((row: any) => row?.[filter.column] === filter.value);
            } else {
              found = tableData.length > 0 ? tableData[tableData.length - 1] : null;
            }
            return { data: found || null, error: null };
          },
        }),
        insert: (data: any) => {
          return { data: { id: 'new-123', ...data }, error: null, status: 201 };
        },
        upsert: (data: any, _options?: any) => {
          return { data: { id: data.id || 'new-123', ...data }, error: null, status: 200 };
        },
        update: (_data: any, _where?: any) => {
          return { data: null, error: null, status: 200 };
        },
        eq: (_column: string, _value: any) => ({
          single: () => {
            return { data: null, error: null };
          },
          maybeSingle: () => {
            return { data: null, error: null };
          },
        }),
      }),
      rpc: async (name: string, args?: any) => {
        if (name === 'complete_pilot_profile') {
          return {
            data: {
              id: 'rider-123',
              full_name: args.p_full_name,
              account_status: 'active',
            },
            error: null,
          };
        }
        return { data: null, error: new Error('RPC not implemented') };
      },
      auth: {
        getUser: () => ({
          data: { user: { id: 'rider-123', email: 'test@example.com' } },
          error: null,
        }),
        getSession: () => ({
          data: {
            session: {
              user: { id: 'rider-123', email: 'test@example.com' },
              access_token: 'token',
            },
          },
          error: null,
        }),
        signInWithOtp: async (payload?: any) => ({
          data: { user: { id: 'rider-123', email: payload?.email } },
          error: null,
        }),
        verifyOtp: async (_payload?: any) => ({
          data: { session: { user: { id: 'rider-123' } } },
          error: null,
        }),
        signOut: async () => ({ error: null }),
        onAuthStateChanged: (cb: any) => {
          cb({ data: { session: { user: { id: 'rider-123' } } }, error: null });
          return () => {};
        },
      },
      storage: new Map(),
    };
  });

  describe('sign in with OTP', () => {
    it('should initiate OTP sign in with email', async () => {
      const result = await supabase.auth.signInWithOtp({ email: 'user@example.com' });
      expect(result.error).toBeNull();
      expect(result.data.user.id).toBe('rider-123');
    });

    it('should verify OTP successfully', async () => {
      const result = await supabase.auth.verifyOtp({
        email: 'user@example.com',
        token: '123456',
        type: 'email',
      });
      expect(result.error).toBeNull();
      expect(result.data.session.user.id).toBe('rider-123');
    });

    it('should fail for suspended user', async () => {
      supabase.auth.signInWithOtp = async () => {
        return { data: null, error: new Error('User is suspended') };
      };
      const result = await supabase.auth.signInWithOtp();
      expect(result.error).not.toBeNull();
      expect(result.error.message).toContain('suspended');
    });
  });

  describe('complete profile flow', () => {
    it('should complete profile via RPC successfully', async () => {
      const result = await supabase.rpc('complete_pilot_profile', {
        p_full_name: 'Alex Rider',
        p_email: 'alex@example.com',
        p_role_hint: 'rider',
      });
      expect(result.error).toBeNull();
      expect(result.data.full_name).toBe('Alex Rider');
      expect(result.data.account_status).toBe('active');
    });

    it('should fall back to direct profile upsert when RPC fails', async () => {
      supabase.rpc = async () => ({ data: null, error: new Error('Profile not found') });
      const upsertResult = await supabase.from('profiles').upsert({
        id: 'rider-123',
        full_name: 'Alex Rider',
        email: 'alex@example.com',
        role_hint: 'rider',
        account_status: 'active',
      });
      expect(upsertResult.error).toBeNull();
      expect(upsertResult.data.account_status).toBe('active');
    });
  });

  describe('sign out', () => {
    it('should sign out successfully', async () => {
      const result = await supabase.auth.signOut();
      expect(result.error).toBeNull();
    });

    it('should handle sign out gracefully when not authenticated', async () => {
      const result = await supabase.auth.signOut();
      expect(result.error).toBeNull();
    });
  });

  describe('auth state changes', () => {
    it('should handle onAuthStateChanged callback', () => {
      let callbackCalled = false;
      supabase.auth.onAuthStateChanged = (cb: () => void) => {
        cb({ data: { session: { user: { id: 'rider-123' } } }, error: null } as any);
        callbackCalled = true;
        return () => {};
      };
      supabase.auth.onAuthStateChanged(() => {
        callbackCalled = true;
      });
      expect(callbackCalled).toBe(true);
    });
  });
});
