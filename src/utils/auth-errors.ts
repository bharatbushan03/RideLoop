export type AuthErrorCode =
  | 'invalid_otp'
  | 'expired_otp'
  | 'network'
  | 'rate_limit'
  | 'invalid_contact'
  | 'invalid_credentials'
  | 'account_disabled'
  | 'mobile_access_denied'
  | 'profile_not_found'
  | 'not_configured'
  | 'unknown';

export type AuthError = {
  code: AuthErrorCode;
  message: string;
};

export function mapSupabaseAuthError(error: unknown): AuthError {
  if (!error || typeof error !== 'object') {
    return { code: 'unknown', message: 'Something went wrong. Please try again.' };
  }

  const err = error as { message?: string; status?: number; name?: string };
  const message = (err.message ?? '').toLowerCase();

  if (err.name === 'AuthRetryableFetchError' || message.includes('fetch')) {
    return {
      code: 'network',
      message: 'Network error. Check your connection and try again.',
    };
  }

  if (message.includes('token has expired') || message.includes('otp expired')) {
    return {
      code: 'expired_otp',
      message: 'That code has expired. Request a new one and try again.',
    };
  }

  if (
    message.includes('invalid otp') ||
    message.includes('invalid token') ||
    message.includes('token is invalid')
  ) {
    return {
      code: 'invalid_otp',
      message: 'That code is incorrect. Check it and try again.',
    };
  }

  if (message.includes('rate limit') || err.status === 429) {
    return {
      code: 'rate_limit',
      message: 'Too many attempts. Wait a moment before trying again.',
    };
  }

  if (
    message.includes('invalid login') ||
    message.includes('invalid credentials') ||
    message.includes('invalid password') ||
    message.includes('wrong password')
  ) {
    return {
      code: 'invalid_credentials',
      message: 'That email or password is incorrect.',
    };
  }

  if (message.includes('password') && (message.includes('least') || message.includes('short'))) {
    return {
      code: 'invalid_credentials',
      message: 'Choose a password of at least 8 characters.',
    };
  }

  if (message.includes('invalid phone') || message.includes('invalid email')) {
    return {
      code: 'invalid_contact',
      message: 'Enter a valid phone number or email address.',
    };
  }

  if (message.includes('unsupported email')) {
    return {
      code: 'invalid_contact',
      message: 'This email address is not supported. Try another email or use phone sign-in.',
    };
  }

  if (message.includes('signup disabled') || message.includes('user not found')) {
    return {
      code: 'account_disabled',
      message: 'This account is not eligible for the closed pilot.',
    };
  }

  if (message.includes('not authenticated')) {
    return { code: 'unknown', message: 'Your session expired. Sign in again.' };
  }

  if (message.includes('account is disabled')) {
    return {
      code: 'account_disabled',
      message: 'Your account has been suspended. Contact the pilot team for help.',
    };
  }

  if (message.includes('only active members of a registered organization')) {
    return {
      code: 'mobile_access_denied',
      message: 'Only registered organization members can sign in to the mobile app.',
    };
  }

  if (message.includes('profile not found')) {
    return {
      code: 'profile_not_found',
      message: 'Profile not found. Please complete your profile setup.',
    };
  }

  return {
    code: 'unknown',
    message: err.message ?? 'Something went wrong. Please try again.',
  };
}
