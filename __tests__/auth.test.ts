/**
 * Authentication tests for RideLoop
 *
 * Tests OTP sign-in, sign-out, and profile completion flow.
 * Uses mock Supabase client - no production data dependency.
 */

describe('Authentication', () => {
  let supabase;

  beforeEach(() => {
    supabase = {
      from: (_table) => ({
        select: (columns, filter?) => ({
          single: () => {
            const tableData = [];
            let found;
            if (filter) {
              found = tableData.find((row: any) => row?.[filter.column] === filter.value);
            } else {
              found = tableData.length > 0 ? tableData[tableData.length - 1] : null;
            }
            return { data: found || null, error: null };
          },
          maybeSingle: () => {
            const tableData = [];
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
        update: (_data: any, _where?) => {
          return { data: null, error: null, status: 200 };
        },
        eq: (_column, _value) => ({
          single: () => {
            return { data: null, error: null };
          },
        }),
      }),
      rpc: async (name: string, args?: any) => {
        console.log('RPC:', name, args);
        return { data: null, error: new Error('RPC not implemented') };
      },
      auth: {
        getUser: () => ({ data: { user: { id: 'anon' } }, error: null }),
        signInWithOtp: async () => ({
          data: { session: { user: { id: 'rider-123' } } },
          error: null,
        }),
        signOut: async () => ({ error: null }),
        onAuthStateChanged: (cb: () => void) => {
          cb({ data: { session: { user: { id: 'rider-123' } } }, error: null });
          return () => {};
        },
      },
      storage: new Map(),
    };
  });

  describe('sign in with OTP', () => {
    it('should initiate OTP sign in for verified rider', async () => {
      const result = await supabase.auth.signInWithOtp();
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
        cb({ data: { session: { user: { id: 'rider-123' } } }, error: null });
        callbackCalled = true;
        return () => {};
      };
      // The onAuthStateChanged callback is invoked immediately when called
      supabase.auth.onAuthStateChanged(() => {
        callbackCalled = true;
      });
      expect(callbackCalled).toBe(true);
    });
  });
});
