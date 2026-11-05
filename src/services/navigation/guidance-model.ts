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
  if (!value || typeof value.latitude !== 'number' || typeof value.longitude !== 'number') return null;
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
    asPoint(entry.point as AzurePoint | undefined) ?? asPoint(nested.point as AzurePoint | undefined);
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
  const ahead = guidance.maneuvers.filter(
    (maneuver) => distanceMeters(position, maneuver) > 12,
  );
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
    heading == null ? fallbackBearing(chosen.kind) : angleDelta(heading, bearingDegrees(position, aim));

  return {
    kind: chosen.kind,
    message: chosen.message,
    distanceMeters: distance,
    relativeBearing: relative,
    source: 'route',
  };
}
