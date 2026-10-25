import { getInitialAuthRoute } from '@/navigation/auth-routes';
import type { Profile } from '@/types/database';
import { isProfileComplete } from '@/utils/profile';

describe('getInitialAuthRoute', () => {
  it('opens signed-out users on sign-in', () => {
    expect(getInitialAuthRoute(false, false)).toBe('SignIn');
  });

  it('keeps signed-in users without a profile in profile setup', () => {
    expect(getInitialAuthRoute(true, false)).toBe('CreateProfile');
  });

  it('treats an admin-provisioned invited profile as complete', () => {
    expect(
      isProfileComplete({
        full_name: 'Alex Rider',
        account_status: 'invited',
      } as unknown as Profile),
    ).toBe(true);
  });
});
