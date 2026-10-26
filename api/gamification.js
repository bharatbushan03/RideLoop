export const DEFAULT_POINT_RULES = Object.freeze({
  completed_shared_ride: 10,
  completed_shared_commute_milestone: 25,
});

export const DEFAULT_BADGES = Object.freeze([
  { code: 'first_shared_ride', name: 'First shared ride', threshold: 1 },
  { code: 'shared_commuter_5', name: 'Shared commuter', threshold: 5 },
  { code: 'shared_commuter_25', name: 'Carpool champion', threshold: 25 },
]);

export function qualifyingParticipants({ driverId, acceptedRiderIds = [], rideStatus }) {
  if (rideStatus !== 'completed' || !driverId) return [];
  return [...new Set([driverId, ...acceptedRiderIds.filter(Boolean)])];
}

export function pointEventForCompletedRide({ rideId, organizationId, driverId, acceptedRiderIds }) {
  const participants = qualifyingParticipants({
    driverId,
    acceptedRiderIds,
    rideStatus: 'completed',
  });
  if (!rideId || !organizationId || participants.length < 2) return [];
  return participants.map((userId) => ({
    userId,
    organizationId,
    eventType: 'completed_shared_ride',
    sourceId: rideId,
    idempotencyKey: `completed_shared_ride:${rideId}:${userId}`,
    points: DEFAULT_POINT_RULES.completed_shared_ride,
  }));
}

export function shouldAwardBadge({ badge, completedSharedRides }) {
  return Boolean(badge && completedSharedRides >= badge.threshold);
}

export function leaderboardRows(rows = [], { limit = 20, organizationId = null } = {}) {
  const totals = new Map();
  for (const row of rows) {
    if (!row?.user_id || !row.organization_id) continue;
    if (organizationId && row.organization_id !== organizationId) continue;
    const key = `${row.organization_id}:${row.user_id}`;
    const current = totals.get(key) ?? {
      user_id: row.user_id,
      organization_id: row.organization_id,
      points: 0,
      display_name: row.display_name || 'GreenCommute member',
    };
    current.points += Number.isFinite(row.points) ? row.points : 0;
    totals.set(key, current);
  }
  return [...totals.values()]
    .sort((a, b) => b.points - a.points || a.user_id.localeCompare(b.user_id))
    .slice(0, limit)
    .map((row, index) => ({ ...row, rank: index + 1 }));
}
