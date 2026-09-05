# Email OTP Authentication Bugfix Design

## Overview

This bugfix corrects the email authentication flow to send numeric OTP codes instead of magic links. The root cause is the `emailRedirectTo` parameter in the `sendOtp` function's call to Supabase, which triggers magic link delivery rather than OTP code delivery. The fix removes this parameter for email authentication while preserving phone authentication and OAuth flows that correctly use their respective mechanisms.

## Glossary

- **Bug_Condition (C)**: The condition that triggers the bug - when email authentication is initiated via `sendOtp('email', contact)`
- **Property (P)**: The desired behavior when the bug condition holds - Supabase sends a numeric OTP code (typically 6 digits) in the email without any redirect link
- **Preservation**: Existing phone OTP authentication and OAuth sign-in behavior that must remain unchanged by the fix
- **sendOtp**: The function in `services/auth/index.ts` that initiates OTP delivery via Supabase's `signInWithOtp` method
- **verifyOtp**: The function in `services/auth/index.ts` that validates the OTP code entered by the user
- **OAUTH_CALLBACK_URL**: The deep link URL `rideloop://auth/callback` used for OAuth redirects (must be preserved for OAuth, removed for email OTP)
- **emailRedirectTo**: Supabase option that causes email authentication to use magic links instead of OTP codes
- **AuthChannel**: TypeScript type representing authentication methods - either `'email'` or `'phone'`

## Bug Details

### Bug Condition

The bug manifests when a user initiates email authentication by calling `sendOtp('email', contact)`. The function includes `emailRedirectTo: OAUTH_CALLBACK_URL` in the Supabase options, which instructs Supabase to send a clickable magic link instead of a numeric OTP code.

**Formal Specification:**

```
FUNCTION isBugCondition(input)
  INPUT: input of type { operation: string, channel: AuthChannel, contact: string }
  OUTPUT: boolean

  RETURN input.operation = 'sendOtp'
         AND input.channel = 'email'
         AND sendOtpOptionsContainEmailRedirectTo(input) = true
END FUNCTION
```

### Examples

**Example 1 - Email Authentication (Buggy):**

- Input: `sendOtp('email', 'user@example.com')`
- Current behavior: User receives email with "Click here to sign in: https://..."
- Expected behavior: User receives email with "Your verification code is: 123456"

**Example 2 - Phone Authentication (Correct):**

- Input: `sendOtp('phone', '+12025551234')`
- Current behavior: User receives SMS with "Your verification code is: 123456"
- Expected behavior: Same (no change needed)

**Example 3 - Email Verification:**

- Input: `verifyOtp('email', 'user@example.com', '123456')`
- Current behavior: Works correctly with type='email'
- Expected behavior: Same (no change needed)

**Example 4 - OAuth Flow (Correct):**

- Input: `startOAuthSignIn('google')`
- Current behavior: Uses `redirectTo: OAUTH_CALLBACK_URL` correctly
- Expected behavior: Same (OAuth still needs the redirect URL)

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

- Phone OTP authentication must continue sending SMS codes without magic links
- OAuth (Google) sign-in must continue using the `OAUTH_CALLBACK_URL` deep link
- The `verifyOtp` function must continue validating both email and phone OTP codes
- Token length validation (minimum 4 characters) must remain enforced
- Error handling via `ensureConfigured()` and `mapSupabaseAuthError()` must remain unchanged

**Scope:**
All inputs that do NOT involve email OTP sending should be completely unaffected by this fix. This includes:

- Phone authentication: `sendOtp('phone', ...)` and `verifyOtp('phone', ...)`
- OAuth flows: `startOAuthSignIn()` and `completeOAuthSignIn()`
- Email OTP verification: `verifyOtp('email', ...)`
- All validation, error handling, and analytics tracking

## Hypothesized Root Cause

Based on the bug description and code analysis, the root cause is:

1. **Incorrect Parameter Usage**: The `sendOtp` function includes `emailRedirectTo: OAUTH_CALLBACK_URL` when constructing the payload for email authentication
   - Line 69-70 in `services/auth/index.ts`:
     ```typescript
     email: contact.trim(),
     options: { emailRedirectTo: OAUTH_CALLBACK_URL, shouldCreateUser: true }
     ```

2. **Supabase Behavior**: When `emailRedirectTo` is present, Supabase interprets this as a request for magic link authentication rather than OTP code authentication

3. **OAuth Confusion**: The `OAUTH_CALLBACK_URL` constant is correctly used for OAuth flows but was incorrectly applied to email OTP authentication

4. **Asymmetry with Phone Auth**: The phone authentication branch correctly omits any redirect parameter, only including `shouldCreateUser: true`

## Correctness Properties

Property 1: Bug Condition - Email OTP Code Delivery

_For any_ email authentication request where `sendOtp('email', contact)` is called, the fixed function SHALL send a numeric OTP code (typically 6 digits) in the email without including any magic link or redirect URL, allowing users to manually enter the code using the existing verification flow.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

Property 2: Preservation - Non-Email-OTP Behavior

_For any_ authentication operation that is NOT email OTP sending (phone OTP, OAuth flows, OTP verification), the fixed code SHALL produce exactly the same behavior as the original code, preserving phone authentication, OAuth redirect flows, verification logic, validation, and error handling.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

## Fix Implementation

### Changes Required

Assuming our root cause analysis is correct:

**File**: `services/auth/index.ts`

**Function**: `sendOtp`

**Specific Changes**:

1. **Remove emailRedirectTo from Email Options**: Remove the `emailRedirectTo: OAUTH_CALLBACK_URL` parameter from the email authentication payload
   - Current (lines 68-71):
     ```typescript
     channel === 'email'
       ? {
           email: contact.trim(),
           options: { emailRedirectTo: OAUTH_CALLBACK_URL, shouldCreateUser: true },
         }
     ```
   - Fixed:
     ```typescript
     channel === 'email'
       ? {
           email: contact.trim(),
           options: { shouldCreateUser: true },
         }
     ```

2. **Preserve Phone Authentication**: Ensure the phone authentication branch remains unchanged
   - Should continue: `{ phone: normalizePhoneInput(contact), options: { shouldCreateUser: true } }`

3. **Preserve OAuth Usage**: Ensure `OAUTH_CALLBACK_URL` continues to be used in `startOAuthSignIn` function
   - No changes to lines 133-149 in `startOAuthSignIn`

4. **Preserve Verification Logic**: Ensure `verifyOtp` continues to work with both channels
   - No changes to `verifyOtp` function (lines 86-114)

5. **Maintain Type Safety**: Ensure TypeScript types remain consistent
   - No changes to `AuthChannel`, `SendOtpResult`, or `VerifyOtpResult` types

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface counterexamples that demonstrate the bug on unfixed code (exploratory testing), then verify the fix works correctly (fix checking) and preserves existing behavior (preservation checking).

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the bug BEFORE implementing the fix. Confirm that email authentication currently sends magic links instead of OTP codes.

**Test Plan**: Write tests that call `sendOtp('email', contact)` and inspect the Supabase API call or use a mock Supabase client to verify the parameters passed. Run these tests on the UNFIXED code to observe the `emailRedirectTo` parameter being included.

**Test Cases**:

1. **Email OTP Send Test**: Call `sendOtp('email', 'test@example.com')` and verify that the Supabase client receives `emailRedirectTo: 'rideloop://auth/callback'` (will demonstrate bug on unfixed code)
2. **Email Content Observation**: In a development environment with real Supabase, send an email OTP and verify the email contains a magic link instead of a numeric code (manual observation on unfixed code)
3. **Phone OTP Comparison Test**: Call `sendOtp('phone', '+12025551234')` and verify no redirect parameter is included (should work correctly on unfixed code)
4. **OAuth Comparison Test**: Call `startOAuthSignIn('google')` and verify `redirectTo: 'rideloop://auth/callback'` is correctly included (should work correctly on unfixed code)

**Expected Counterexamples**:

- Email authentication includes `emailRedirectTo` parameter, causing Supabase to send magic links
- Possible confirmation: Real email delivery shows clickable link instead of numeric code
- Possible confirmation: Supabase dashboard logs show magic link requests for email auth

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed function produces the expected behavior (OTP codes without magic links).

**Pseudocode:**

```
FOR ALL input WHERE isBugCondition(input) DO
  result := sendOtp_fixed(input.channel, input.contact)
  supabaseCallParams := getSupabaseCallParameters(result)

  ASSERT supabaseCallParams.options.emailRedirectTo IS UNDEFINED
  ASSERT supabaseCallParams.options.shouldCreateUser = true
  ASSERT result.ok = true
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed function produces the same result as the original function.

**Pseudocode:**

```
FOR ALL input WHERE NOT isBugCondition(input) DO
  originalResult := sendOtp_original(input.channel, input.contact)
  fixedResult := sendOtp_fixed(input.channel, input.contact)

  ASSERT fixedResult = originalResult
END FOR

FOR ALL input WHERE input.operation = 'verifyOtp' DO
  originalResult := verifyOtp_original(input.channel, input.contact, input.token)
  fixedResult := verifyOtp_fixed(input.channel, input.contact, input.token)

  ASSERT fixedResult = originalResult
END FOR

FOR ALL input WHERE input.operation = 'startOAuthSignIn' DO
  originalResult := startOAuthSignIn_original(input.provider)
  fixedResult := startOAuthSignIn_fixed(input.provider)

  ASSERT fixedResult.url = originalResult.url
  ASSERT fixedResult.url CONTAINS 'rideloop://auth/callback'
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because:

- It generates many test cases automatically across the input domain
- It catches edge cases that manual unit tests might miss
- It provides strong guarantees that behavior is unchanged for all non-buggy inputs

**Test Plan**: Observe behavior on UNFIXED code first for phone authentication, OAuth, and verification flows, then write property-based tests capturing that behavior.

**Test Cases**:

1. **Phone OTP Preservation**: Observe that `sendOtp('phone', ...)` works correctly on unfixed code, then write test to verify parameters remain identical after fix
2. **OAuth Flow Preservation**: Observe that `startOAuthSignIn('google')` includes correct redirect URL on unfixed code, then verify this continues after fix
3. **Email Verification Preservation**: Observe that `verifyOtp('email', contact, code)` works on unfixed code, then verify it continues working after fix
4. **Phone Verification Preservation**: Observe that `verifyOtp('phone', contact, code)` works on unfixed code, then verify it continues working after fix
5. **Validation Preservation**: Verify `validateContact()` continues to enforce email/phone format rules
6. **Error Handling Preservation**: Verify `ensureConfigured()` and error mapping continue to work

### Unit Tests

- Test `sendOtp('email', ...)` with mock Supabase client to verify options exclude `emailRedirectTo`
- Test `sendOtp('phone', ...)` to ensure it continues working identically
- Test `verifyOtp` for both email and phone channels
- Test edge cases: invalid email format, invalid phone format, missing token
- Test error handling: Supabase not configured, Supabase API errors

### Property-Based Tests

- Generate random valid email addresses and verify `sendOtp('email', ...)` excludes `emailRedirectTo`
- Generate random valid phone numbers and verify `sendOtp('phone', ...)` behavior is unchanged
- Generate random OTP codes (4-10 characters) and verify `verifyOtp` validation works for both channels
- Test that OAuth flow continues to use redirect URL across different providers

### Integration Tests

- Test full email authentication flow: send OTP via email, verify code, confirm session created
- Test full phone authentication flow remains unchanged: send SMS, verify code, confirm session
- Test OAuth flow remains unchanged: start OAuth, complete with callback URL, confirm session
- Test mixed scenarios: email auth after phone auth, OAuth after OTP auth
- Test error scenarios: invalid codes, expired codes, network errors
