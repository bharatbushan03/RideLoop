# Implementation Plan

## Overview

This implementation plan follows the exploratory bugfix workflow using the bug condition methodology. The goal is to fix the email OTP authentication bug where the system sends magic links instead of numeric OTP codes.

**Bug Condition**: Email authentication via `sendOtp('email', contact)` incorrectly includes `emailRedirectTo` parameter, causing Supabase to send magic links instead of OTP codes.

**Expected Behavior**: Email authentication should send numeric OTP codes (6 digits) that users manually enter, matching the phone authentication experience.

**Preservation**: Phone OTP authentication, OAuth flows, and verification logic must remain completely unchanged.

---

## Tasks

- [ ] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Email Magic Link vs OTP Code
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: Scope the property to email authentication requests to ensure reproducibility
  - Test that `sendOtp('email', contact)` passes parameters WITHOUT `emailRedirectTo` to Supabase (from Bug Condition in design)
  - Use a mock Supabase client to capture the actual parameters passed
  - The test assertions should verify that options DO NOT include `emailRedirectTo` and DO include `shouldCreateUser: true`
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS because unfixed code includes `emailRedirectTo` parameter (this is correct - it proves the bug exists)
  - Document counterexamples found: "sendOtp('email', 'test@example.com') includes emailRedirectTo: 'rideloop://auth/callback' instead of omitting it"
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.3, 2.3_

- [ ] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Non-Email-OTP Behavior
  - **IMPORTANT**: Follow observation-first methodology
  - Observe behavior on UNFIXED code for non-buggy inputs
  - Write property-based tests capturing observed behavior patterns from Preservation Requirements
  - Property-based testing generates many test cases for stronger guarantees
  - **Test Cases to Implement**:
    - **Phone OTP Preservation**: Observe `sendOtp('phone', '+12025551234')` on unfixed code, verify it includes `shouldCreateUser: true` and NO redirect parameter
    - **OAuth Flow Preservation**: Observe `startOAuthSignIn('google')` on unfixed code, verify it includes `redirectTo: 'rideloop://auth/callback'`
    - **Email Verification Preservation**: Observe `verifyOtp('email', contact, '123456')` on unfixed code, verify it uses type='email'
    - **Phone Verification Preservation**: Observe `verifyOtp('phone', contact, '123456')` on unfixed code, verify it uses type='sms'
    - **Validation Preservation**: Verify `validateContact()` enforces email/phone format rules
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [ ] 3. Fix for email OTP authentication bug

  - [ ] 3.1 Implement the fix
    - Open `services/auth/index.ts`
    - Locate the `sendOtp` function (around line 69-70)
    - Remove `emailRedirectTo: OAUTH_CALLBACK_URL` from the email options object
    - Change from: `options: { emailRedirectTo: OAUTH_CALLBACK_URL, shouldCreateUser: true }`
    - Change to: `options: { shouldCreateUser: true }`
    - Verify phone authentication branch remains unchanged: `{ phone: normalizePhoneInput(contact), options: { shouldCreateUser: true } }`
    - Verify `OAUTH_CALLBACK_URL` is still used in `startOAuthSignIn` function (no changes to OAuth)
    - Verify `verifyOtp` function remains unchanged
    - _Bug_Condition: isBugCondition(input) where input.operation = 'sendOtp' AND input.channel = 'email' AND sendOtpOptionsContainEmailRedirectTo(input) = true_
    - _Expected_Behavior: Email options SHALL NOT include emailRedirectTo, SHALL include shouldCreateUser: true, causing Supabase to send numeric OTP codes_
    - _Preservation: Phone OTP (3.1, 3.2, 3.3), OAuth flows (3.4, 3.5), verification logic (3.6), error handling (3.7) from design_
    - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [ ] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Email OTP Code Delivery
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from step 1
    - Verify that `sendOtp('email', contact)` now passes parameters WITHOUT `emailRedirectTo`
    - Verify that options include only `{ shouldCreateUser: true }`
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - _Requirements: Expected Behavior Properties from design (2.1, 2.2, 2.3, 2.4)_

  - [ ] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - Non-Email-OTP Behavior
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from step 2
    - Verify phone OTP authentication still works identically
    - Verify OAuth flow still includes redirect URL
    - Verify email and phone verification still work
    - Verify validation and error handling unchanged
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after fix (no regressions)

- [ ] 4. Checkpoint - Ensure all tests pass
  - Run all tests to confirm:
    - Bug condition exploration test now passes (email OTP sends codes, not magic links)
    - All preservation tests still pass (phone OTP, OAuth, verification unchanged)
  - Verify no TypeScript errors: `npm run typecheck`
  - Verify no linting errors: `npm run lint`
  - If any tests fail, investigate and fix before proceeding
  - Ask the user if questions arise about test failures or unexpected behavior

---

## Notes

- **Testing Framework**: Use Jest with mock Supabase client to test the `sendOtp` function behavior
- **Mock Strategy**: Mock `supabase.auth.signInWithOtp` to capture parameters without making real API calls
- **Observation-First**: For preservation tests, run unfixed code first to observe actual behavior, then write tests matching that behavior
- **Property-Based Testing**: Consider using `fast-check` or similar library for generating test cases across the input domain
- **Manual Verification**: After automated tests pass, manually test in development environment with real Supabase to confirm email contains OTP code (not magic link)
