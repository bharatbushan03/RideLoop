export type AuthInitialRoute = 'SignIn' | 'CreateProfile';

export function getInitialAuthRoute(
  hasSession: boolean,
  isProfileComplete: boolean,
): AuthInitialRoute {
  return hasSession && !isProfileComplete ? 'CreateProfile' : 'SignIn';
}
