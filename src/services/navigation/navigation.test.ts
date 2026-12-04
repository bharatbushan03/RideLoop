import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { angleDelta, bearingDegrees } from './geo.ts';
import {
  cachedRouteForPosition,
  distanceToRouteMeters,
  parseAzureRoute,
  pickTurnCue,
  remainingRoutePoints,
  routeCellKey,
  turnKindFromManeuver,
} from './guidance-model.ts';
import { detectPotholesInLuma } from './pothole-detector.ts';

function paint(width: number, height: number, value: number): Uint8Array {
  return new Uint8Array(width * height).fill(value);
}

describe('pothole detector', () => {
  it('marks a dark compact patch in the road and ignores a plain road', () => {
    const width = 40;
    const height = 70;
    const road = paint(width, height, 140);
    for (let y = 46; y < 52; y += 1) {
      for (let x = 16; x < 22; x += 1) road[y * width + x] = 40;
    }

    const hits = detectPotholesInLuma(road, width, height);
    assert.equal(hits.length, 1);
    const hit = hits[0];
    assert.ok(hit);
    assert.ok(hit.confidence >= 0.55);
    assert.ok(hit.x < 16 / width);
    assert.ok(hit.x + hit.width > 22 / width);
    assert.ok(hit.y < 46 / height);
    assert.ok(hit.y + hit.height > 52 / height);
    assert.deepEqual(detectPotholesInLuma(paint(width, height, 140), width, height), []);
  });

  it('does not treat a dark line across the road as a pothole', () => {
    const width = 40;
    const height = 70;
    const road = paint(width, height, 140);
    for (let x = 2; x < 38; x += 1) road[50 * width + x] = 30;
    assert.deepEqual(detectPotholesInLuma(road, width, height), []);
  });
});

describe('turn guidance', () => {
  it('keeps only the route ahead of the live GPS position', () => {
    const points = [
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 0.01 },
      { latitude: 0.01, longitude: 0.01 },
    ];
    const remaining = remainingRoutePoints(points, { latitude: 0.00005, longitude: 0.005 });

    assert.equal(remaining.length, 3);
    assert.ok(remaining[0]);
    assert.ok(Math.abs(remaining[0].latitude) < 0.000001);
    assert.ok(Math.abs(remaining[0].longitude - 0.005) < 0.000001);
    assert.deepEqual(remaining.slice(1), points.slice(1));
    assert.ok(distanceToRouteMeters(points, { latitude: 0.00005, longitude: 0.005 }) < 8);
    assert.ok(distanceToRouteMeters(points, { latitude: 0.01, longitude: 0.005 }) > 500);
  });

  it('reuses a cached road path for the same street cell and drops one the vehicle has left', () => {
    const guidance = {
      points: [
        { latitude: 32.7266, longitude: 74.857 },
        { latitude: 32.7276, longitude: 74.857 },
      ],
      maneuvers: [],
    };
    const stored = [
      {
        origin: { latitude: 32.7266, longitude: 74.857 },
        destination: { latitude: 32.7276, longitude: 74.857 },
        guidance,
      },
    ];
    const nearby = { latitude: 32.72661, longitude: 74.85701 };
    assert.equal(routeCellKey(guidance.points[0], guidance.points[1]), routeCellKey(nearby, guidance.points[1]));
    assert.equal(
      cachedRouteForPosition(stored, nearby, guidance.points[1]),
      guidance,
    );
    assert.equal(
      cachedRouteForPosition(stored, { latitude: 32.74, longitude: 74.87 }, guidance.points[1]),
      null,
    );
  });

  it('reads a right turn from an Azure route and aims the cue at it', () => {
    assert.equal(turnKindFromManeuver('TURN_RIGHT'), 'right');
    assert.equal(turnKindFromManeuver('BEAR_LEFT'), 'slight-left');

    const guidance = parseAzureRoute({
      routes: [
        {
          legs: [
            {
              points: [
                { latitude: 0, longitude: 0 },
                { latitude: 0, longitude: 0.001 },
                { latitude: 0, longitude: 0.002 },
              ],
            },
          ],
          guidance: {
            instructions: [
              {
                point: { latitude: 0, longitude: 0 },
                pointIndex: 0,
                instruction: { maneuver: 'DEPART', message: 'Leave', pointIndex: 0 },
              },
              {
                routeOffsetInMeters: 110,
                point: { latitude: 0, longitude: 0.001 },
                pointIndex: 1,
                instruction: {
                  maneuver: 'TURN_RIGHT',
                  message: 'Turn right onto Canal Road',
                  point: { latitude: 0, longitude: 0.001 },
                  pointIndex: 1,
                },
              },
            ],
          },
        },
      ],
    });

    assert.ok(guidance);
    assert.equal(guidance.maneuvers.length, 1);
    const cue = pickTurnCue({
      guidance,
      position: { latitude: 0, longitude: 0 },
      heading: 90,
      target: { latitude: 0, longitude: 0.002 },
    });
    assert.equal(cue.source, 'route');
    assert.equal(cue.kind, 'right');
    assert.equal(cue.message, 'Turn right onto Canal Road');
    assert.ok(cue.distanceMeters > 80 && cue.distanceMeters < 150);
    assert.ok(Math.abs(cue.relativeBearing) < 25);
  });

  it('points toward the next stop when the route is missing', () => {
    const cue = pickTurnCue({
      guidance: null,
      position: { latitude: 32.73, longitude: 74.86 },
      heading: bearingDegrees(
        { latitude: 32.73, longitude: 74.86 },
        { latitude: 32.73, longitude: 74.87 },
      ),
      target: { latitude: 32.73, longitude: 74.87 },
    });
    assert.equal(cue.source, 'direct');
    assert.equal(cue.kind, 'straight');
    assert.ok(
      Math.abs(
        angleDelta(
          90,
          bearingDegrees(
            { latitude: 32.7266, longitude: 74.857 },
            { latitude: 32.7266, longitude: 74.867 },
          ),
        ) - 0,
      ) < 8,
    );
  });
});
