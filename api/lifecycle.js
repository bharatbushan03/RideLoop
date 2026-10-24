export const RIDE_LIFECYCLE = Object.freeze([
  'active',
  'in_progress',
  'completed',
  'cancelled',
]);

export const CANCELLATION_POLICY_VERSION = 'default-notice-v1';

export function cancellationDecision({
  actor,
  rideStatus,
  departureTime,
  now = new Date(),
  policy = {},
}) {
  if (!['driver', 'rider'].includes(actor)) return { allowed: false, reason: 'invalid_actor' };
  if (!['active', 'in_progress'].includes(rideStatus)) {
    return { allowed: false, reason: 'ride_not_cancellable' };
  }
  if (actor === 'rider' && rideStatus === 'in_progress') {
    return { allowed: false, reason: 'ride_started' };
  }
  const departure = new Date(departureTime).getTime();
  if (!Number.isFinite(departure)) return { allowed: false, reason: 'invalid_departure' };
  const noticeMinutes = Math.max(0, Number(policy.noticeMinutes ?? 0));
  const minutesUntilDeparture = (departure - now.getTime()) / 60000;
  return {
    allowed: true,
    policyVersion: policy.version || CANCELLATION_POLICY_VERSION,
    nearDeparture: minutesUntilDeparture <= noticeMinutes,
    minutesUntilDeparture,
    reason: minutesUntilDeparture <= noticeMinutes ? 'near_departure' : 'before_notice_window',
  };
}

export function reliabilitySummary(events = []) {
  const verified = events.filter((event) => event?.verified === true);
  const positive = verified.filter((event) => event.outcome === 'completed' || event.outcome === 'on_time').length;
  const negative = verified.filter((event) => event.outcome === 'confirmed_no_show' || event.outcome === 'late_cancel').length;
  const sampleSize = positive + negative;
  if (sampleSize === 0) return { score: null, confidence: 0, sampleSize: 0, newUser: true };
  const confidence = Math.min(1, sampleSize / 10);
  const observed = positive / sampleSize;
  return {
    score: Math.round((0.5 + 0.5 * observed * confidence) * 100) / 100,
    confidence,
    sampleSize,
    newUser: false,
  };
}
