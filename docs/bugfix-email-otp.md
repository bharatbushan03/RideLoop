# Bug Fix: Email OTP Instead of Magic Link

## Issue

When users attempted to sign in with email, they received a magic link in their email instead of a numeric OTP (One-Time Password) code. This prevented users from completing the expected OTP-based authentication flow.

## Root Cause

The `sendOtp` function in `services/auth/index.ts` was passing `emailRedirectTo: OAUTH_CALLBACK_URL` in the options when calling `supabase.auth.signInWithOtp()` for email authentication.

According to Supabase documentation:

- When `emailRedirectTo` is provided → Supabase sends a **magic link**
- When `emailRedirectTo` is omitted → Supabase sends a **6-digit OTP code**

## Solution

Removed the `emailRedirectTo` parameter from the email OTP request options.

### Code Changes

**File:** `services/auth/index.ts`

**Before:**

```typescript
const payload =
  channel === 'email'
    ? {
        email: contact.trim(),
        options: { emailRedirectTo: OAUTH_CALLBACK_URL, shouldCreateUser: true },
      }
    : { phone: normalizePhoneInput(contact), options: { shouldCreateUser: true } };
```

**After:**

```typescript
const payload =
  channel === 'email'
    ? {
        email: contact.trim(),
        options: { shouldCreateUser: true },
      }
    : { phone: normalizePhoneInput(contact), options: { shouldCreateUser: true } };
```

## Supabase Dashboard Configuration

To ensure OTP emails are sent correctly, verify these settings in your Supabase Dashboard:

### 1. Email Templates

Navigate to: **Authentication → Email Templates**

Make sure the **Magic Link** template is NOT set as default for OTP. Instead:

- Use the **Confirm signup** or **Email OTP** template
- Template should contain the OTP code variable: `{{ .Token }}`

### 2. Auth Settings

Navigate to: **Authentication → Settings**

Verify:

- **Enable Email OTP**: Should be enabled
- **Email Template**: Use OTP template (not magic link template)

### 3. Example Email Template for OTP

```html
<h2>Your verification code</h2>
<p>Enter this code to sign in to GreenCommute:</p>
<h1 style="font-size: 32px; font-weight: bold;">{{ .Token }}</h1>
<p>This code expires in 10 minutes.</p>
```

## Testing

1. **Local Testing (Docker Supabase):**
   - OTP: Use test code `123456` (hardcoded for local dev)
   - Check Mailpit UI at `http://localhost:54324` for sent emails

2. **Hosted Supabase:**
   - Use a real email address you can access
   - Check your inbox for the OTP code
   - Code should be a 6-digit number

## Expected User Flow After Fix

1. User enters email address on sign-in screen
2. User taps "Send verification code"
3. User receives email with **6-digit OTP code**
4. User enters the OTP code in the app
5. User is authenticated and can proceed

## Related Files

- `services/auth/index.ts` - Contains `sendOtp()` function
- `app/(auth)/sign-in.tsx` - Sign-in UI screen
- `app/(auth)/enter-otp.tsx` - OTP entry screen
- `lib/supabase.ts` - Supabase client configuration

## Notes

- OAuth (Google sign-in) still uses magic links correctly - this fix only affects email OTP
- Phone OTP was already working correctly (no changes needed)
- Deep linking (`greencommute://auth/callback`) is still used for OAuth flows

## Verification Checklist

- [ ] Code changes applied to `services/auth/index.ts`
- [ ] Supabase email templates configured for OTP
- [ ] Test email OTP with real email address
- [ ] Verify 6-digit code is received (not a link)
- [ ] Test OTP verification in `enter-otp.tsx` screen
- [ ] Confirm OAuth (Google) still works with magic links
