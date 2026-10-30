import { deviceLocation, resolvedPlace } from '@/features/assistant/assistant-request';

describe('assistant location fallback', () => {
  it('does not invent a device location when permission is denied', () => {
    expect(deviceLocation(false, { latitude: 32.73, longitude: 74.86 })).toBeNull();
    expect(deviceLocation(true, null)).toBeNull();
  });

  it('accepts one explicit device fix and a manual geocoded place', () => {
    expect(deviceLocation(true, { latitude: 32.73, longitude: 74.86, label: 'Gandhi Nagar' })).toMatchObject({
      source: 'device',
      authorized: true,
      label: 'Gandhi Nagar',
    });
    expect(resolvedPlace('pickup', 'Gandhi Nagar', { latitude: 32.73, longitude: 74.86 })?.role).toBe('pickup');
    expect(resolvedPlace('destination', '   ', { latitude: 1, longitude: 2 })).toBeNull();
  });
});
