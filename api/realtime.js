import { isUuid } from './map.js';

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function validateLocationInput(body = {}) {
  const latitude = finiteNumber(body.latitude);
  const longitude = finiteNumber(body.longitude);
  const accuracyM = finiteNumber(body.accuracyM);
  const speedMps = body.speedMps == null ? null : finiteNumber(body.speedMps);
  const headingDeg = body.headingDeg == null ? null : finiteNumber(body.headingDeg);
  const sequenceNo = Number.isSafeInteger(body.sequenceNo) ? body.sequenceNo : null;
  const recordedAt = typeof body.recordedAt === 'string' ? new Date(body.recordedAt) : null;

  if (latitude == null || latitude < -90 || latitude > 90) {
    return { error: 'Latitude is invalid.' };
  }
  if (longitude == null || longitude < -180 || longitude > 180) {
    return { error: 'Longitude is invalid.' };
  }
  if (accuracyM == null || accuracyM < 0 || accuracyM > 10000) {
    return { error: 'GPS accuracy is invalid.' };
  }
  if (speedMps != null && (speedMps < 0 || speedMps > 150)) {
    return { error: 'GPS speed is invalid.' };
  }
  if (headingDeg != null && (headingDeg < 0 || headingDeg >= 360)) {
    return { error: 'GPS heading is invalid.' };
  }
  if (sequenceNo == null || sequenceNo < 0) {
    return { error: 'Location sequence is required.' };
  }
  if (!recordedAt || Number.isNaN(recordedAt.getTime())) {
    return { error: 'A valid location timestamp is required.' };
  }

  return {
    value: {
      latitude,
      longitude,
      accuracyM,
      speedMps,
      headingDeg,
      sequenceNo,
      recordedAt: recordedAt.toISOString(),
    },
  };
}

export function assertRideId(value) {
  if (!isUuid(value)) {
    const error = new Error('Ride id is invalid.');
    error.status = 400;
    throw error;
  }
}
