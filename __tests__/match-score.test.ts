/// <reference types="jest" />

import { calculateMatchScore, DEFAULT_MATCH_CONFIG } from '@/utils/match-score';

const NOW = new Date('2026-08-18T10:00:00');

function makeLocation(lat: number, lng: number): { latitude: number; longitude: number } {
  return { latitude: lat, longitude: lng };
}

function makeRider(
  overrides: Partial<(typeof import('@/utils/match-score').RiderRequest)> = {},
): import('@/utils/match-score').RiderRequest {
  return {
    origin: makeLocation(37.7749, -122.4194),
    destination: makeLocation(37.4419, -122.143),
    desiredDepartureTime: new Date('2026-08-18T11:00:00'),
    ...overrides,
  } as import('@/utils/match-score').RiderRequest;
}

function makeDriver(
  overrides: Partial<(typeof import('@/utils/match-score').DriverRide)> = {},
): import('@/utils/match-score').DriverRide {
  return {
    origin: makeLocation(37.7749, -122.4194),
    destination: makeLocation(37.4419, -122.143),
    departureTime: new Date('2026-08-18T11:00:00'),
    seatsAvailable: 2,
    verificationStatus: 'verified',
    rating: 4.8,
    status: 'active',
    ...overrides,
  } as import('@/utils/match-score').DriverRide;
}

function makeConfig(
  overrides: Partial<DEFAULT_MATCH_CONFIG> = {},
): DEFAULT_MATCH_CONFIG {
  return { ...DEFAULT_MATCH_CONFIG, ...overrides };
}

describe('calculateMatchScore', () => {
  describe('excellent match', () => {
    it('returns a high score when all factors align', () => {
      const rider = makeRider();
      const driver = makeDriver();
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      // 7 factors: 1,1,1,1,1,1,0.96(4.8/5) → avg = 5.96/7 = 0.851
      expect(result.score).toBeGreaterThan(0.83);
      expect(result.breakdown.originProximity).toBeCloseTo(1);
      expect(result.breakdown.destinationProximity).toBeCloseTo(1);
      expect(result.breakdown.departureTime).toBeCloseTo(1);
      expect(result.breakdown.routeDirection).toBeCloseTo(1);
      expect(result.breakdown.availableSeats).toBe(1);
      expect(result.breakdown.verification).toBe(1);
      expect(result.breakdown.driverRating).toBeCloseTo(4.8 / 5);
    });
  });

  describe('poor match', () => {
    it('returns a lower score when locations are in different cities', () => {
      const rider = makeRider();
      const driver = makeDriver({
        origin: makeLocation(34.0522, -118.2437), // LA
        destination: makeLocation(34.0522, -118.2437), // LA (zero vector)
      });
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      // origin: SF→LA ≈ 559 km > 50 km MAX → 0
      // destination: Palo Alto→LA ≈ 559 km > 50 km MAX → 0
      // direction: driver zero vector → 0.5
      // score = (0 + 0 + 1 + 0.5 + 1 + 1 + 0.96) / 7 = 4.46 / 7 = 0.637
      expect(result.score).toBeCloseTo(0.637, 2);
      expect(result.breakdown.originProximity).toBeCloseTo(0);
      expect(result.breakdown.destinationProximity).toBeCloseTo(0);
    });
  });

  describe('wrong direction', () => {
    it('penalizes routes that go in opposite directions', () => {
      const rider = makeRider({
        origin: makeLocation(34.0522, -118.2437), // LA
        destination: makeLocation(37.7749, -122.4194), // SF
      });
      const driver = makeDriver({
        origin: makeLocation(37.7749, -122.4194), // SF
        destination: makeLocation(34.0522, -118.2437), // LA
      });
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      // direction: opposite → 0
      expect(result.breakdown.routeDirection).toBeCloseTo(0);
      // score = (1+1+1+0+1+1+0.96)/7 = 5.96/7 = 0.851
      expect(result.score).toBeLessThan(0.9);
      expect(result.score).toBeGreaterThan(0.5);
    });
  });

  describe('excessive time difference', () => {
    it('penalizes large departure time differences', () => {
      const rider = makeRider({
        desiredDepartureTime: new Date('2026-08-19T14:00:00'),
      });
      const driver = makeDriver();
      const config = makeConfig({ MAX_DEPARTURE_DIFFERENCE_MINUTES: 60 });
      const result = calculateMatchScore(rider, driver, config);
      // departureTime = 0 (26+ hours > 60 min threshold)
      expect(result.breakdown.departureTime).toBe(0);
      // score = (1+1+0+1+1+1+0.96)/7 = 5.96/7 = 0.851
      expect(result.score).toBeLessThan(0.87);
      expect(result.score).toBeGreaterThan(0.5);
    });

    it('score decreases as time difference exceeds threshold', () => {
      const rider = makeRider({
        desiredDepartureTime: new Date('2026-08-19T23:00:00'),
      });
      const driver = makeDriver();
      const config = makeConfig({ MAX_DEPARTURE_DIFFERENCE_MINUTES: 60 });
      const result = calculateMatchScore(rider, driver, config);
      // departureTime = 0 (39+ hours > 60 min threshold)
      expect(result.breakdown.departureTime).toBe(0);
      // score ~0.85 with other factors strong
      expect(result.score).toBeLessThan(0.87);
      expect(result.score).toBeGreaterThan(0.5);
    });
  });

  describe('no seats', () => {
    it('returns score 0 when driver has no available seats', () => {
      const rider = makeRider();
      const driver = makeDriver({ seatsAvailable: 0 });
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      expect(result.score).toBe(0);
    });
  });

  describe('cancelled ride', () => {
    it('returns score 0 when ride is cancelled', () => {
      const rider = makeRider();
      const driver = makeDriver({ status: 'cancelled' });
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      expect(result.score).toBe(0);
    });
  });

  describe('unverified driver', () => {
    it('penalizes unverified drivers', () => {
      const rider = makeRider();
      const driver = makeDriver({ verificationStatus: 'unverified' });
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      expect(result.breakdown.verification).toBe(0);
      // verification = 0 brings score: (1+1+1+1+1+0+0.96)/7 = 5.96/7 = 0.851
      expect(result.score).toBeLessThan(0.87);
      expect(result.score).toBeGreaterThan(0.5);
    });

    it('still allows partially verified (pending)', () => {
      const rider = makeRider();
      const driver = makeDriver({ verificationStatus: 'pending' });
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      expect(result.breakdown.verification).toBe(0.5);
    });
  });

  describe('configurable thresholds', () => {
    it('uses default config values when no overrides provided', () => {
      const rider = makeRider();
      const driver = makeDriver();
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      // With default MAX_ORIGIN_DISTANCE_KM = 50, rider/driver in same SF location
      // should have high origin proximity
      expect(result.breakdown.originProximity).toBeGreaterThan(0.9);
    });

    it('MAX_DEPARTURE_DIFFERENCE_MINUTES affects time score', () => {
      // 60 minutes = 1 hour: > 30 (strict) but ≤ 120 (lenient)
      const rider = makeRider({
        desiredDepartureTime: new Date('2026-08-18T12:00:00'),
      });
      const driver = makeDriver();
      const strictConfig = makeConfig({ MAX_DEPARTURE_DIFFERENCE_MINUTES: 30 });
      const lenientConfig = makeConfig({ MAX_DEPARTURE_DIFFERENCE_MINUTES: 120 });
      const strictResult = calculateMatchScore(rider, driver, strictConfig);
      const lenientResult = calculateMatchScore(rider, driver, lenientConfig);
      // stricter config should have departureTime = 0, lenient should have score > 0
      expect(strictResult.breakdown.departureTime).toBe(0);
      expect(lenientResult.breakdown.departureTime).toBeGreaterThan(0);
    });
  });

  describe('deterministic', () => {
    it('produces the same score for identical inputs', () => {
      const rider = makeRider();
      const driver = makeDriver();
      const config = makeConfig();
      const result1 = calculateMatchScore(rider, driver, config);
      const result2 = calculateMatchScore(rider, driver, config);
      expect(result1.score).toBe(result2.score);
      expect(result1.breakdown).toEqual(result2.breakdown);
    });
  });

  describe('type sanity', () => {
    it('returns result with correct type shape', () => {
      const rider = makeRider();
      const driver = makeDriver();
      const config = makeConfig();
      const result = calculateMatchScore(rider, driver, config);
      expect(result).toHaveProperty('score');
      expect(result).toHaveProperty('breakdown');
      expect(result).toHaveProperty('originDistanceKm');
      expect(result).toHaveProperty('destinationDistanceKm');
      expect(result).toHaveProperty('timeDifferenceMinutes');
      expect(result).toHaveProperty('directionLabel');
      expect(typeof result.score).toBe('number');
    });
  });
});