# Bugfix Requirements Document

## Introduction

The email authentication flow currently sends a magic link that redirects users back to the app, rather than sending a numeric OTP (one-time password) code that users can manually enter. This bug affects all users attempting to authenticate via email, creating an inconsistent authentication experience compared to phone authentication which correctly uses OTP codes. The fix must ensure email authentication uses the same OTP code entry flow as phone authentication while preserving the existing phone authentication behavior and OAuth (Google) sign-in functionality.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a user initiates email authentication by providing their email address THEN the system sends a magic link to the user's email that redirects back to the app via deep link (rideloop://auth/callback)

1.2 WHEN a user receives the email authentication message THEN the system provides a clickable link instead of a numeric OTP code

1.3 WHEN the `sendOtp` function is called with channel='email' THEN the system includes `emailRedirectTo: OAUTH_CALLBACK_URL` in the options, causing Supabase to send a magic link instead of an OTP code

### Expected Behavior (Correct)

2.1 WHEN a user initiates email authentication by providing their email address THEN the system SHALL send a numeric OTP code (typically 6 digits) to the user's email without any redirect link

2.2 WHEN a user receives the email authentication message THEN the system SHALL provide only a numeric code that can be manually entered in the app

2.3 WHEN the `sendOtp` function is called with channel='email' THEN the system SHALL NOT include `emailRedirectTo` in the options, allowing Supabase to send an OTP code instead of a magic link

2.4 WHEN a user enters the OTP code from their email THEN the system SHALL verify the code using the existing `verifyOtp` function with type='email' and successfully authenticate the user

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a user initiates phone authentication by providing their phone number THEN the system SHALL CONTINUE TO send a numeric OTP code via SMS without any magic link

3.2 WHEN the `sendOtp` function is called with channel='phone' THEN the system SHALL CONTINUE TO work exactly as it currently does, sending OTP codes via SMS

3.3 WHEN the `verifyOtp` function is called with channel='phone' THEN the system SHALL CONTINUE TO verify phone OTP codes correctly with type='sms'

3.4 WHEN a user initiates OAuth sign-in (Google) THEN the system SHALL CONTINUE TO use the `OAUTH_CALLBACK_URL` deep link (rideloop://auth/callback) for OAuth redirect flow

3.5 WHEN the `startOAuthSignIn` and `completeOAuthSignIn` functions are called THEN the system SHALL CONTINUE TO work exactly as they currently do for OAuth authentication

3.6 WHEN the `verifyOtp` function validates the token length (minimum 4 characters) THEN the system SHALL CONTINUE TO enforce this validation for both email and phone channels

3.7 WHEN authentication functions encounter Supabase configuration errors THEN the system SHALL CONTINUE TO return appropriate error messages via `ensureConfigured()` and `mapSupabaseAuthError()`

---

## Bug Condition Analysis

### Bug Condition Function

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type AuthenticationRequest
  OUTPUT: boolean

  // Returns true when email authentication is being initiated
  RETURN X.channel = 'email' AND X.operation = 'sendOtp'
END FUNCTION
```

### Property Specification: Fix Checking

```pascal
// Property: Email OTP Code Delivery (Not Magic Link)
FOR ALL X WHERE isBugCondition(X) DO
  result ← sendOtp'(X.channel, X.contact)
  emailContent ← getEmailContent(X.contact)

  ASSERT emailContent.containsOTPCode = true
  ASSERT emailContent.containsMagicLink = false
  ASSERT emailContent.otpCodeLength = 6
  ASSERT result.ok = true
END FOR
```

### Property Specification: Preservation Checking

```pascal
// Property: Phone Authentication Preservation
FOR ALL X WHERE X.channel = 'phone' AND X.operation = 'sendOtp' DO
  originalResult ← sendOtp(X.channel, X.contact)
  fixedResult ← sendOtp'(X.channel, X.contact)

  ASSERT fixedResult = originalResult
  ASSERT smsContent.containsOTPCode = true
  ASSERT smsContent.containsMagicLink = false
END FOR

// Property: OAuth Flow Preservation
FOR ALL X WHERE X.operation = 'startOAuthSignIn' DO
  originalResult ← startOAuthSignIn(X.provider)
  fixedResult ← startOAuthSignIn'(X.provider)

  ASSERT fixedResult = originalResult
  ASSERT fixedResult.url CONTAINS 'OAUTH_CALLBACK_URL'
END FOR

// Property: Email OTP Verification Preservation
FOR ALL X WHERE X.channel = 'email' AND X.operation = 'verifyOtp' DO
  // Verification logic should remain unchanged
  originalResult ← verifyOtp(X.channel, X.contact, X.token)
  fixedResult ← verifyOtp'(X.channel, X.contact, X.token)

  ASSERT fixedResult = originalResult
END FOR
```

### Concrete Counterexample

**Input that demonstrates the bug:**

```typescript
// User initiates email authentication
sendOtp('email', 'user@example.com');

// Current behavior (buggy):
// - Supabase receives: {
//     email: 'user@example.com',
//     options: { emailRedirectTo: 'rideloop://auth/callback', shouldCreateUser: true }
//   }
// - Email contains: "Click here to sign in: https://[project].supabase.co/auth/v1/verify?..."
// - User must click link to authenticate

// Expected behavior (correct):
// - Supabase receives: {
//     email: 'user@example.com',
//     options: { shouldCreateUser: true }
//   }
// - Email contains: "Your verification code is: 123456"
// - User enters code "123456" in app
// - verifyOtp('email', 'user@example.com', '123456') authenticates user
```
