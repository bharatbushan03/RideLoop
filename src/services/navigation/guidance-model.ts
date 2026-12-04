import { angleDelta, bearingDegrees, distanceMeters, type LatLng } from './geo';

export type TurnKind =
  | 'straight'
  | 'slight-left'
  | 'left'
  | 'sharp-left'
  | 'slight-right'
  | 'right'
  | 'sharp-right'
  | 'u-turn'
  | 'arrive';

export type RouteManeuver = LatLng & {
  pointIndex: number;
  kind: TurnKind;
  message: string;
  distanceAlongMeters: number;
};

export type DrivingGuidance = {
  points: LatLng[];
  maneuvers: RouteManeuver[];
};

export type TurnCue = {
  kind: TurnKind;
  message: string;
  distanceMeters: number;
  /** Negative means the aim point is to the left of the vehicle heading. */
  relativeBearing: number;
  source: 'route' | 'direct';
};

type AzurePoint = { latitude?: unknown; longitude?: unknown };

function asPoint(value: AzurePoint | undefined): LatLng | null {
  if (!value || typeof value.latitude !== 'number' || typeof value.longitude !== 'number')
    return null;
  if (!Number.isFinite(value.latitude) || !Number.isFinite(value.longitude)) return null;
  return { latitude: value.latitude, longitude: value.longitude };
}

export function turnKindFromManeuver(maneuver: string): TurnKind {
  const name = maneuver.toUpperCase();
  if (name.includes('U_TURN') || name.includes('UTURN')) return 'u-turn';
  if (name.includes('ARRIV')) return 'arrive';
  if (name.includes('SHARP') && name.includes('LEFT')) return 'sharp-left';
  if (name.includes('SHARP') && name.includes('RIGHT')) return 'sharp-right';
  if (
    (name.includes('BEAR') || name.includes('SLIGHT') || name.includes('KEEP')) &&
    name.includes('LEFT')
  ) {
    return 'slight-left';
  }
  if (
    (name.includes('BEAR') || name.includes('SLIGHT') || name.includes('KEEP')) &&
    name.includes('RIGHT')
  ) {
    return 'slight-right';
  }
  if (name.includes('LEFT')) return 'left';
  if (name.includes('RIGHT')) return 'right';
  return 'straight';
}

function kindFromDelta(delta: number): TurnKind {
  const magnitude = Math.abs(delta);
  const left = delta < 0;
  if (magnitude < 18) return 'straight';
  if (magnitude < 45) return left ? 'slight-left' : 'slight-right';
  if (magnitude < 140) return left ? 'left' : 'right';
  return 'u-turn';
}

function fallbackBearing(kind: TurnKind | undefined): number {
  switch (kind) {
    case 'slight-left':
      return -28;
    case 'left':
    case 'sharp-left':
      return -55;
    case 'slight-right':
      return 28;
    case 'right':
    case 'sharp-right':
      return 55;
    case 'u-turn':
      return 170;
    default:
      return 0;
  }
}

const ROUTE_CELL = 4_000;

export function routeCellKey(origin: LatLng, destination: LatLng): string {
  const round = (value: number) => Math.round(value * ROUTE_CELL) / ROUTE_CELL;
  return `${round(origin.latitude)},${round(origin.longitude)}:${round(destination.latitude)},${round(destination.longitude)}`;
}

export type StoredRoute = {
  origin: LatLng;
  destination: LatLng;
  guidance: DrivingGuidance;
};

/** Reuse a route calculated for this street cell, or one the vehicle is still on. */
export function cachedRouteForPosition(
  routes: StoredRoute[],
  origin: LatLng,
  destination: LatLng,
): DrivingGuidance | null {
  const wanted = routeCellKey(origin, destination);
  const exact = routes.find(
    (route) =>
      routeCellKey(route.origin, route.destination) === wanted && route.guidance.points.length >= 2,
  );
  if (exact) return exact.guidance;

  let best: StoredRoute | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const route of routes) {
    if (distanceMeters(route.destination, destination) > 40) continue;
    if (route.guidance.points.length < 2) continue;
    if (distanceToRouteMeters(route.guidance.points, origin) > 45) continue;
    const originGap = distanceMeters(route.origin, origin);
    if (originGap < bestDistance) {
      best = route;
      bestDistance = originGap;
    }
  }
  return best?.guidance ?? null;
}

type RouteProjection = {
  index: number;
  fraction: number;
  distanceMeters: number;
  point: LatLng;
};

function projectOntoRoute(points: LatLng[], position: LatLng): RouteProjection | null {
  if (points.length < 2) return null;

  const radiansPerDegree = Math.PI / 180;
  const metersPerLatitudeDegree = 6_371_000 * radiansPerDegree;
  const metersPerLongitudeDegree =
    metersPerLatitudeDegree * Math.cos(position.latitude * radiansPerDegree);
  let bestIndex = 0;
  let bestFraction = 0;
  let bestDistanceSquared = Number.POSITIVE_INFINITY;

  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) continue;

    const startX = (start.longitude - position.longitude) * metersPerLongitudeDegree;
    const startY = (start.latitude - position.latitude) * metersPerLatitudeDegree;
    const segmentX = (end.longitude - start.longitude) * metersPerLongitudeDegree;
    const segmentY = (end.latitude - start.latitude) * metersPerLatitudeDegree;
    const segmentLengthSquared = segmentX ** 2 + segmentY ** 2;
    const fraction =
      segmentLengthSquared === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, -(startX * segmentX + startY * segmentY) / segmentLengthSquared),
          );
    const projectedX = startX + fraction * segmentX;
    const projectedY = startY + fraction * segmentY;
    const distanceSquared = projectedX ** 2 + projectedY ** 2;

    if (distanceSquared < bestDistanceSquared) {
      bestIndex = index;
      bestFraction = fraction;
      bestDistanceSquared = distanceSquared;
    }
  }

  const start = points[bestIndex];
  const end = points[bestIndex + 1];
  if (!start || !end) return null;

  return {
    index: bestIndex,
    fraction: bestFraction,
    distanceMeters: Math.sqrt(bestDistanceSquared),
    point: {
      latitude: start.latitude + bestFraction * (end.latitude - start.latitude),
      longitude: start.longitude + bestFraction * (end.longitude - start.longitude),
    },
  };
}

export function distanceToRouteMeters(points: LatLng[], position: LatLng): number {
  if (points.length === 0) return Number.POSITIVE_INFINITY;
  if (points.length === 1) {
    const only = points[0];
    return only ? distanceMeters(position, only) : Number.POSITIVE_INFINITY;
  }
  return projectOntoRoute(points, position)?.distanceMeters ?? Number.POSITIVE_INFINITY;
}

function closestPointIndex(points: LatLng[], origin: LatLng): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (!point) continue;
    const distance = distanceMeters(origin, point);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

/** Keep the native map line short enough that a full road path does not stall or crash the view. */
export function displayRoutePoints(points: LatLng[], maxPoints = 120): LatLng[] {
  const finite = points.filter(
    (point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude),
  );
  if (finite.length <= maxPoints) return finite;
  const step = (finite.length - 1) / (maxPoints - 1);
  const sampled: LatLng[] = [];
  for (let index = 0; index < maxPoints; index += 1) {
    const point = finite[Math.round(index * step)];
    if (point) sampled.push(point);
  }
  const last = finite[finite.length - 1];
  if (last) sampled[sampled.length - 1] = last;
  return sampled;
}

export function remainingRoutePoints(points: LatLng[], position: LatLng): LatLng[] {
  const projection = projectOntoRoute(points, position);
  if (!projection) return points;

  const remaining = points.slice(projection.index + 1);
  const next = remaining[0];
  if (next && distanceMeters(projection.point, next) < 0.5) return remaining;
  return [projection.point, ...remaining];
}

function pointAhead(points: LatLng[], startIndex: number, meters: number): LatLng {
  const last = points[points.length - 1];
  if (!last) return { latitude: 0, longitude: 0 };
  let walked = 0;
  for (let index = startIndex + 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (!previous || !current) continue;
    walked += distanceMeters(previous, current);
    if (walked >= meters) return current;
  }
  return last;
}

function readInstruction(entry: Record<string, unknown>): {
  point: LatLng;
  pointIndex: number;
  maneuver: string;
  message: string;
  distanceAlongMeters: number;
} | null {
  const nested =
    entry.instruction && typeof entry.instruction === 'object'
      ? (entry.instruction as Record<string, unknown>)
      : entry;
  const point =
    asPoint(entry.point as AzurePoint | undefined) ??
    asPoint(nested.point as AzurePoint | undefined);
  if (!point) return null;
  const maneuver = typeof nested.maneuver === 'string' ? nested.maneuver : '';
  const message =
    typeof nested.message === 'string' && nested.message.trim()
      ? nested.message.trim()
      : maneuver.replace(/_/g, ' ').toLowerCase() || 'Continue';
  const pointIndex =
    typeof entry.pointIndex === 'number'
      ? entry.pointIndex
      : typeof nested.pointIndex === 'number'
        ? nested.pointIndex
        : 0;
  const distanceAlongMeters =
    typeof entry.routeOffsetInMeters === 'number' ? entry.routeOffsetInMeters : 0;
  return { point, pointIndex, maneuver, message, distanceAlongMeters };
}

export function parseAzureRoute(payload: unknown): DrivingGuidance | null {
  if (!payload || typeof payload !== 'object') return null;
  const routes = (payload as { routes?: unknown }).routes;
  if (!Array.isArray(routes) || !routes[0] || typeof routes[0] !== 'object') return null;
  const route = routes[0] as {
    legs?: unknown;
    guidance?: { instructions?: unknown };
  };

  const points: LatLng[] = [];
  if (Array.isArray(route.legs)) {
    for (const leg of route.legs) {
      if (!leg || typeof leg !== 'object') continue;
      const legPoints = (leg as { points?: unknown }).points;
      if (!Array.isArray(legPoints)) continue;
      for (const raw of legPoints) {
        const point = asPoint(raw as AzurePoint);
        if (point) points.push(point);
      }
    }
  }

  const maneuvers: RouteManeuver[] = [];
  const instructions = route.guidance?.instructions;
  if (Array.isArray(instructions)) {
    for (const entry of instructions) {
      if (!entry || typeof entry !== 'object') continue;
      const instruction = readInstruction(entry as Record<string, unknown>);
      if (!instruction) continue;
      if (instruction.maneuver.toUpperCase() === 'DEPART') continue;
      maneuvers.push({
        ...instruction.point,
        pointIndex: instruction.pointIndex,
        kind: turnKindFromManeuver(instruction.maneuver),
        message: instruction.message,
        distanceAlongMeters: instruction.distanceAlongMeters,
      });
    }
  }

  if (points.length < 2 && maneuvers.length === 0) return null;
  return { points, maneuvers };
}

export function pickTurnCue(input: {
  guidance: DrivingGuidance | null;
  position: LatLng;
  heading: number | null;
  target: LatLng;
}): TurnCue {
  const { guidance, position, heading, target } = input;
  const directDistance = distanceMeters(position, target);
  const directBearing = bearingDegrees(position, target);
  const directRelative = heading == null ? 0 : angleDelta(heading, directBearing);

  if (!guidance || (guidance.points.length < 2 && guidance.maneuvers.length === 0)) {
    return {
      kind: heading == null ? 'straight' : kindFromDelta(directRelative),
      message: 'Head toward the next stop',
      distanceMeters: directDistance,
      relativeBearing: directRelative,
      source: 'direct',
    };
  }

  const points = guidance.points.length >= 2 ? guidance.points : [position, target];
  const index = closestPointIndex(points, position);
  const ahead = guidance.maneuvers.filter((maneuver) => distanceMeters(position, maneuver) > 12);
  const upcomingTurn = ahead.find(
    (maneuver) =>
      maneuver.kind !== 'straight' &&
      maneuver.kind !== 'arrive' &&
      distanceMeters(position, maneuver) <= 400,
  );
  const chosen = upcomingTurn ?? ahead[0];

  if (!chosen) {
    const aim = pointAhead(points, index, 45);
    const relative = heading == null ? 0 : angleDelta(heading, bearingDegrees(position, aim));
    return {
      kind: 'straight',
      message: 'Continue on this road',
      distanceMeters: directDistance,
      relativeBearing: relative,
      source: 'route',
    };
  }

  const distance = distanceMeters(position, chosen);
  const aim = distance <= 220 ? chosen : pointAhead(points, index, 45);
  const relative =
    heading == null
      ? fallbackBearing(chosen.kind)
      : angleDelta(heading, bearingDegrees(position, aim));

  return {
    kind: chosen.kind,
    message: chosen.message,
    distanceMeters: distance,
    relativeBearing: relative,
    source: 'route',
  };
}
