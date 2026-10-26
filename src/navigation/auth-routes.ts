export type AuthInitialRoute = 'SignIn';

/**
 * The root navigator owns the authenticated transition. AuthNavigator should
 * only ever start on a sign-in screen; profile completion is not a reason to
 * redirect a successfully authenticated member back into onboarding.
 */
export function getInitialAuthRoute(): AuthInitialRoute {
  return 'SignIn';
}
