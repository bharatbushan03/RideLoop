import { detourRatio } from './assistant-geocode.js';
import { rankAgentRides } from './assistant-rank.js';
import { isExplicitConfirmation } from './assistant-intent.js';

export const RIDE_TOOL_DEFINITIONS = [
  { type: 'function', function: { name: 'get_user_context', description: 'Read the signed-in member profile fields this user is allowed to see.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'get_current_location', description: 'Read a location the user explicitly shared for this message. Never assume it.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'geocode_location', description: 'Resolve a place the user named into coordinates.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false } } },
  { type: 'function', function: { name: 'search_available_rides', description: 'Search this user organization for available rides.', parameters: { type: 'object', properties: { pickupQuery: { type: 'string' }, destinationQuery: { type: 'string' } }, additionalProperties: false } } },
  { type: 'function', function: { name: 'get_ride_details', description: 'Read one ride from the latest search by its result number.', parameters: { type: 'object', properties: { rideIndex: { type: 'integer' } }, required: ['rideIndex'], additionalProperties: false } } },
  { type: 'function', function: { name: 'check_ride_eligibility', description: 'Re-check whether the signed-in user can request a numbered search result.', parameters: { type: 'object', properties: { rideIndex: { type: 'integer' } }, required: ['rideIndex'], additionalProperties: false } } },
  { type: 'function', function: { name: 'create_ride_request', description: 'Submit a seat request only after the user explicitly confirmed on a later message.', parameters: { type: 'object', properties: { rideIndex: { type: 'integer' } }, required: ['rideIndex'], additionalProperties: false } } },
  { type: 'function', function: { name: 'get_booking_status', description: 'Read this user ride requests.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'cancel_ride_request', description: 'Cancel one of this user requests after an explicit later confirmation.', parameters: { type: 'object', properties: { requestIndex: { type: 'integer' } }, required: ['requestIndex'], additionalProperties: false } } },
];

function sanitize(value, max = 160) {
  return String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function indexOf(value) {
  const index = Number(value);
  return Number.isInteger(index) && index >= 1 && index <= 20 ? index : null;
}

function requestedIndex(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback ?? null;
  return indexOf(value);
}

function coordinate(value, min, max) {
  const number = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

function priceLabel(ride) {
  if (ride?.is_free) return 'Free';
  const amount = Number(ride?.price_per_km);
  return Number.isFinite(amount) ? `₹${amount}/km` : 'Price not listed';
}

function formatWhen(iso, timeZone) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Time unavailable';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
}

function ratingLabel(driver) {
  const count = Number(driver?.rating_count);
  const average = Number(driver?.rating_avg);
  if (!(count > 0) || !Number.isFinite(average)) return null;
  return `${average.toFixed(1)} (${count})`;
}

export function publicRide(ride) {
  if (!ride) return null;
  return {
    index: ride.index,
    driverName: ride.driverName,
    pickup: ride.pickup,
    destination: ride.destination,
    departure: ride.departure,
    seats: ride.seats,
    priceLabel: ride.priceLabel,
    status: ride.status,
    match: ride.match,
    ratingLabel: ride.ratingLabel,
    verified: ride.verified === true,
    pickupDistanceKm: ride.pickupDistanceKm,
    routeLabel: ride.routeLabel,
  };
}

function queryAllowed(ctx, query) {
  const needle = sanitize(query, 120).toLowerCase();
  if (needle.length < 2) return false;
  const haystacks = [ctx.input.message, ctx.slots?.pickupQuery, ctx.slots?.destinationQuery]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());
  return haystacks.some((value) => value.includes(needle) || needle.includes(value));
}

function assistantWeightsFromEnv(env = process.env) {
  const raw = env.ASSISTANT_MATCH_WEIGHTS?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function audit(ctx, tool, ok, code) {
  ctx.log?.({ event: 'assistant.agent', tool, ok: Boolean(ok), code: code || null });
}

async function dataOf(ctx) {
  if (!ctx.data) ctx.data = ctx.dataFor(ctx.user.client);
  return ctx.data;
}

function toCard(entry, index, timeZone) {
  const ride = entry.ride;
  const driver = entry.driver || {};
  return {
    index,
    rideId: ride.id,
    driverName: sanitize(driver.full_name || 'Driver', 80) || 'Driver',
    pickup: sanitize(ride.start_label, 120),
    destination: sanitize(ride.end_label, 120),
    departure: formatWhen(ride.departure_time, timeZone),
    seats: ride.seats_available,
    priceLabel: priceLabel(ride),
    status: ride.status === 'active' ? 'Available' : sanitize(ride.status, 40),
    match: sanitize(entry.agent.explanation, 400),
    ratingLabel: ratingLabel(driver),
    verified: driver.identity_verified === true,
    pickupDistanceKm: typeof entry.agent.pickupDistanceKm === 'number'
      ? Math.round(entry.agent.pickupDistanceKm * 10) / 10
      : null,
    routeLabel: entry.agent.routeMethod === 'driving-route'
      ? 'Driving-route compatibility'
      : 'Endpoint proximity; driving route unavailable',
  };
}

async function resolveEndpoint(ctx, role, query) {
  const supplied = (ctx.input.resolvedPlaces || []).find((place) => place.role === role);
  if (supplied) {
    const point = {
      label: sanitize(supplied.label, 120),
      latitude: supplied.latitude,
      longitude: supplied.longitude,
      source: 'manual',
    };
    ctx.session.points[role] = point;
    return point;
  }
  const shared = ctx.input.location;
  const useShared = shared?.authorized === true && (
    ctx.input.locationIntent === role
    || (!ctx.input.locationIntent && role === 'pickup' && ctx.intent?.useCurrentLocation)
  );
  if (useShared) {
    const latitude = coordinate(shared.latitude, -90, 90);
    const longitude = coordinate(shared.longitude, -180, 180);
    if (latitude == null || longitude == null) return { error: 'LOCATION_INVALID' };
    const point = {
      label: sanitize(shared.label || 'Current location', 120) || 'Current location',
      latitude,
      longitude,
      source: shared.source,
    };
    ctx.session.points[role] = point;
    return point;
  }
  const text = sanitize(query, 120);
  if (text) {
    if (!queryAllowed(ctx, text) && text !== ctx.slots?.pickupQuery && text !== ctx.slots?.destinationQuery) {
      return { error: 'LOCATION_NOT_REQUESTED' };
    }
    try {
      const found = await ctx.geocode.geocode(text);
      if (!found) return { error: 'PLACE_NOT_FOUND', query: text };
      const point = {
        label: sanitize(found.label || text, 120),
        latitude: found.latitude,
        longitude: found.longitude,
        source: 'geocode',
      };
      ctx.session.points[role] = point;
      return point;
    } catch (error) {
      return { error: error.code || 'GEOCODE_UNAVAILABLE', query: text };
    }
  }
  return ctx.session.points[role] || null;
}

async function revalidate(ctx, saved) {
  const data = await dataOf(ctx);
  const ride = await data.loadRide(saved.rideId);
  const seatsNeeded = Math.max(1, Number(ctx.slots?.seats) || 1);
  if (!ride || ride.organization_id !== ctx.user.profile.organization_id) {
    return { ok: false, code: 'NOT_AUTHORIZED' };
  }
  if (ride.driver_id === ctx.user.id) return { ok: false, code: 'OWN_RIDE' };
  if (ride.status !== 'active' || new Date(ride.departure_time).getTime() <= ctx.now.getTime()) {
    return { ok: false, code: 'RIDE_UNAVAILABLE' };
  }
  if (Number(ride.seats_available) < 1 || Number(ride.seats_available) < seatsNeeded) {
    return { ok: false, code: 'SEATS_UNAVAILABLE' };
  }
  saved.seats = ride.seats_available;
  saved.priceLabel = priceLabel(ride);
  saved.departure = formatWhen(ride.departure_time, ctx.timeZone);
  return { ok: true, ride };
}

function bookingSummary(saved, seatsNeeded) {
  const seatNote = seatsNeeded > 1
    ? ` You asked for ${seatsNeeded} seats. This ride lists ${saved.seats}, but the existing request flow reserves one seat.`
    : '';
  return `You selected ${saved.driverName}'s ride, departing ${saved.departure} from ${saved.pickup} to ${saved.destination}. The listed price is ${saved.priceLabel}.${seatNote} Would you like me to send the ride request?`;
}

export function createRideTools({ dataFor, geocode }) {
  return {
    async get_user_context(ctx) {
      const data = await dataOf(ctx);
      const organization = await data.organization(ctx.user.profile.organization_id);
      const result = {
        ok: true,
        displayName: sanitize(ctx.user.profile.full_name || 'Member', 80) || 'Member',
        organization: sanitize(organization?.name || 'Your organization', 80),
        transportHub: organization?.transportHub ? sanitize(organization.transportHub, 120) : null,
      };
      audit(ctx, 'get_user_context', true);
      return result;
    },
    async get_current_location(ctx) {
      const shared = ctx.input.location;
      if (shared?.authorized !== true) {
        audit(ctx, 'get_current_location', false, 'LOCATION_NOT_SHARED');
        return { ok: false, code: 'LOCATION_NOT_SHARED' };
      }
      const latitude = coordinate(shared.latitude, -90, 90);
      const longitude = coordinate(shared.longitude, -180, 180);
      if (latitude == null || longitude == null) {
        audit(ctx, 'get_current_location', false, 'LOCATION_INVALID');
        return { ok: false, code: 'LOCATION_INVALID' };
      }
      audit(ctx, 'get_current_location', true);
      return {
        ok: true,
        label: sanitize(shared.label || 'Current location', 120) || 'Current location',
        latitude,
        longitude,
        source: shared.source,
        tracked: false,
      };
    },
    async geocode_location(ctx, args = {}) {
      const query = sanitize(args.query, 120);
      if (!queryAllowed(ctx, query)) {
        audit(ctx, 'geocode_location', false, 'LOCATION_NOT_REQUESTED');
        return { ok: false, code: 'LOCATION_NOT_REQUESTED' };
      }
      try {
        const found = await geocode.geocode(query);
        audit(ctx, 'geocode_location', Boolean(found), found ? null : 'PLACE_NOT_FOUND');
        return found ? { ok: true, label: sanitize(found.label || query, 120), latitude: found.latitude, longitude: found.longitude } : { ok: false, code: 'PLACE_NOT_FOUND' };
      } catch (error) {
        audit(ctx, 'geocode_location', false, error.code || 'GEOCODE_UNAVAILABLE');
        return { ok: false, code: error.code || 'GEOCODE_UNAVAILABLE' };
      }
    },
    async search_available_rides(ctx) {
      const data = await dataOf(ctx);
      if (!(await data.pilotAllowed(ctx.user.id))) {
        audit(ctx, 'search_available_rides', false, 'PILOT_REQUIRED');
        return { ok: false, code: 'PILOT_REQUIRED' };
      }
      const schedule = ctx.slots?.schedule;
      if (!schedule || schedule.missing) {
        audit(ctx, 'search_available_rides', false, 'SCHEDULE_REQUIRED');
        return { ok: false, code: 'SCHEDULE_REQUIRED', reason: schedule?.reason || 'date' };
      }
      if (schedule.expired) {
        audit(ctx, 'search_available_rides', false, 'TIME_PASSED');
        return { ok: false, code: 'TIME_PASSED' };
      }
      if (schedule.ambiguous && ctx.session.dateConfirmed !== true) {
        audit(ctx, 'search_available_rides', false, 'DATE_CONFIRMATION_REQUIRED');
        return { ok: false, code: 'DATE_CONFIRMATION_REQUIRED', label: schedule.label };
      }
      const pickup = await resolveEndpoint(ctx, 'pickup', ctx.slots?.pickupQuery);
      const destination = await resolveEndpoint(ctx, 'destination', ctx.slots?.destinationQuery);
      if (!pickup || pickup.error || !destination || destination.error) {
        const missing = !pickup || pickup.error ? 'pickup' : 'destination';
        const code = (pickup && pickup.error) || (destination && destination.error) || 'LOCATION_REQUIRED';
        audit(ctx, 'search_available_rides', false, code);
        return { ok: false, code, missing };
      }
      const organization = await data.organization(ctx.user.profile.organization_id);
      const radius = 15;
      const rows = (await data.searchRides({
        startLat: pickup.latitude,
        startLng: pickup.longitude,
        endLat: destination.latitude,
        endLng: destination.longitude,
        startRadiusKm: radius,
        endRadiusKm: radius,
        departureFrom: schedule.from.toISOString(),
        departureTo: schedule.to.toISOString(),
        direction: null,
      })) ?? [];
      const visible = rows.filter((ride) => !ride.organization_id || ride.organization_id === ctx.user.profile.organization_id);
      const drivers = await data.drivers(visible.map((ride) => ride.driver_id));
      const request = {
        startLat: pickup.latitude,
        startLng: pickup.longitude,
        endLat: destination.latitude,
        endLng: destination.longitude,
        startRadiusKm: radius,
        endRadiusKm: radius,
        departureFrom: schedule.from.toISOString(),
        departureTo: schedule.to.toISOString(),
        flexibilityMinutes: Math.max(30, Math.round((schedule.to.getTime() - schedule.from.getTime()) / 60000)),
        cheapest: ctx.slots?.preferences?.cheapest === true,
        freeOnly: ctx.slots?.preferences?.freeOnly === true,
        verifiedOnly: ctx.slots?.preferences?.verifiedOnly === true,
        organizationConfig: {
          allowed_vehicle_categories: organization?.allowedVehicleCategories || ['car'],
          ...(organization?.directionRules ? { direction_rules: organization.directionRules } : {}),
        },
      };
      const weights = organization?.assistantWeights || assistantWeightsFromEnv();
      let ranked = rankAgentRides({
        request,
        rides: visible,
        drivers,
        organizationId: ctx.user.profile.organization_id,
        now: ctx.now,
        weights,
        seatsNeeded: ctx.slots?.seats || 1,
        limit: 8,
      });
      if (typeof geocode.routeMeters === 'function' && geocode.isConfigured?.() !== false) {
        const detours = new Map();
        for (const entry of ranked.slice(0, 5)) {
          try {
            const rideStart = { latitude: entry.ride.start_lat, longitude: entry.ride.start_lng };
            const rideEnd = { latitude: entry.ride.end_lat, longitude: entry.ride.end_lng };
            const direct = await geocode.routeMeters([rideStart, rideEnd]);
            const via = await geocode.routeMeters([rideStart, pickup, destination, rideEnd]);
            const ratio = detourRatio(direct, via);
            if (ratio != null) detours.set(entry.ride.id, { ratio });
          } catch {
            // Keep the endpoint score when the route provider cannot answer.
          }
        }
        if (detours.size > 0) {
          ranked = rankAgentRides({
            request, rides: ranked.map((entry) => entry.ride), drivers, organizationId: ctx.user.profile.organization_id,
            now: ctx.now, weights, detours, seatsNeeded: ctx.slots?.seats || 1, limit: 5,
          });
        }
      }
      const cards = ranked.slice(0, 5).map((entry, offset) => toCard(entry, offset + 1, ctx.timeZone));
      ctx.session.results = cards;
      if (ctx.session.pending?.kind === 'booking') ctx.session.pending = null;
      ctx.session.placeLabels = { pickup: pickup.label, destination: destination.label };
      audit(ctx, 'search_available_rides', true, cards.length ? 'MATCHES' : 'NO_MATCHES');
      return {
        ok: true,
        code: cards.length ? 'MATCHES' : 'NO_MATCHES',
        rides: cards.map(publicRide),
        pickup: pickup.label,
        destination: destination.label,
        when: schedule.label,
      };
    },
    async get_ride_details(ctx, args = {}) {
      const saved = ctx.session.results.find((ride) => ride.index === indexOf(args.rideIndex));
      if (!saved) {
        audit(ctx, 'get_ride_details', false, 'RIDE_NOT_IN_RESULTS');
        return { ok: false, code: 'RIDE_NOT_IN_RESULTS' };
      }
      const live = await revalidate(ctx, saved);
      audit(ctx, 'get_ride_details', live.ok, live.ok ? null : live.code);
      return live.ok ? { ok: true, ride: publicRide(saved) } : live;
    },
    async check_ride_eligibility(ctx, args = {}) {
      const saved = ctx.session.results.find((ride) => ride.index === indexOf(args.rideIndex));
      if (!saved) return { ok: false, code: 'RIDE_NOT_IN_RESULTS' };
      const data = await dataOf(ctx);
      if (!(await data.pilotAllowed(ctx.user.id))) return { ok: false, code: 'PILOT_REQUIRED' };
      const live = await revalidate(ctx, saved);
      if (!live.ok) return live;
      const existing = await data.findActiveRequest(ctx.user.id, saved.rideId);
      audit(ctx, 'check_ride_eligibility', !existing, existing ? 'DUPLICATE' : null);
      return existing
        ? { ok: false, code: 'DUPLICATE', status: existing.status, ride: publicRide(saved) }
        : { ok: true, ride: publicRide(saved) };
    },
    async create_ride_request(ctx, args = {}) {
      const data = await dataOf(ctx);
      if (!(await data.pilotAllowed(ctx.user.id))) {
        audit(ctx, 'create_ride_request', false, 'PILOT_REQUIRED');
        return { ok: false, code: 'PILOT_REQUIRED' };
      }
      const rideIndex = requestedIndex(args.rideIndex, ctx.session.pending?.rideIndex);
      const saved = ctx.session.results.find((ride) => ride.index === rideIndex);
      if (!saved) {
        audit(ctx, 'create_ride_request', false, 'RIDE_NOT_IN_RESULTS');
        return { ok: false, code: 'RIDE_NOT_IN_RESULTS' };
      }
      const live = await revalidate(ctx, saved);
      if (!live.ok) {
        ctx.session.pending = null;
        audit(ctx, 'create_ride_request', false, live.code);
        return live;
      }
      const summary = bookingSummary(saved, ctx.slots?.seats || 1);
      const confirmed = ctx.session.pending?.kind === 'booking'
        && ctx.session.pending.rideId === saved.rideId
        && ctx.session.pending.turnId !== ctx.turnId
        && isExplicitConfirmation(ctx.input.message);
      if (!confirmed) {
        ctx.session.pending = { kind: 'booking', rideIndex: saved.index, rideId: saved.rideId, turnId: ctx.turnId, summary };
        audit(ctx, 'create_ride_request', false, 'CONFIRMATION_REQUIRED');
        return { ok: false, code: 'CONFIRMATION_REQUIRED', summary, ride: publicRide(saved) };
      }
      const existing = await data.findActiveRequest(ctx.user.id, saved.rideId);
      if (existing) {
        ctx.session.pending = null;
        audit(ctx, 'create_ride_request', true, 'DUPLICATE');
        return { ok: true, duplicate: true, status: existing.status, ride: publicRide(saved) };
      }
      try {
        const request = await data.requestRide(saved.rideId);
        ctx.session.pending = null;
        audit(ctx, 'create_ride_request', true, request?.status || 'pending');
        return { ok: true, duplicate: false, status: request?.status || 'pending', ride: publicRide(saved) };
      } catch (error) {
        const message = String(error?.message || '');
        if (/no seats/i.test(message)) {
          audit(ctx, 'create_ride_request', false, 'SEATS_UNAVAILABLE');
          return { ok: false, code: 'SEATS_UNAVAILABLE' };
        }
        if (/already have an active request/i.test(message)) {
          audit(ctx, 'create_ride_request', true, 'DUPLICATE');
          return { ok: true, duplicate: true, status: 'pending', ride: publicRide(saved) };
        }
        if (/cannot request|blocked|not allowed|own ride/i.test(message)) {
          audit(ctx, 'create_ride_request', false, 'NOT_AUTHORIZED');
          return { ok: false, code: 'NOT_AUTHORIZED' };
        }
        audit(ctx, 'create_ride_request', false, 'REQUEST_FAILED');
        return { ok: false, code: 'REQUEST_FAILED' };
      }
    },
    async get_booking_status(ctx) {
      const data = await dataOf(ctx);
      if (!(await data.pilotAllowed(ctx.user.id))) return { ok: false, code: 'PILOT_REQUIRED' };
      const rows = await data.listRequests(ctx.user.id);
      const requests = rows
        .filter((row) => !row.ride?.organization_id || row.ride.organization_id === ctx.user.profile.organization_id)
        .slice(0, 5)
        .map((row, offset) => ({
          index: offset + 1,
          requestId: row.id,
          status: row.status,
          pickup: sanitize(row.ride.start_label, 120),
          destination: sanitize(row.ride.end_label, 120),
          departure: formatWhen(row.ride.departure_time, ctx.timeZone),
          rideStatus: row.ride.status,
        }));
      ctx.session.requests = requests;
      audit(ctx, 'get_booking_status', true);
      return {
        ok: true,
        requests: requests.map(({ requestId, ...request }) => request),
      };
    },
    async cancel_ride_request(ctx, args = {}) {
      const data = await dataOf(ctx);
      if (!(await data.pilotAllowed(ctx.user.id))) return { ok: false, code: 'PILOT_REQUIRED' };
      if (!ctx.session.requests?.length) await this.get_booking_status(ctx);
      const requestIndex = requestedIndex(args.requestIndex, ctx.session.pending?.requestIndex);
      const saved = ctx.session.requests.find((request) => request.index === requestIndex);
      if (!saved) return { ok: false, code: 'REQUEST_NOT_FOUND' };
      if (!['pending', 'accepted'].includes(saved.status)) return { ok: false, code: 'NOT_CANCELLABLE' };
      const summary = `Cancel your ${saved.status} request from ${saved.pickup} to ${saved.destination} at ${saved.departure}?`;
      const confirmed = ctx.session.pending?.kind === 'cancel'
        && ctx.session.pending.requestId === saved.requestId
        && ctx.session.pending.turnId !== ctx.turnId
        && isExplicitConfirmation(ctx.input.message);
      if (!confirmed) {
        ctx.session.pending = { kind: 'cancel', requestIndex: saved.index, requestId: saved.requestId, turnId: ctx.turnId, summary };
        audit(ctx, 'cancel_ride_request', false, 'CONFIRMATION_REQUIRED');
        return { ok: false, code: 'CONFIRMATION_REQUIRED', summary };
      }
      try {
        const result = await data.cancelRequest(saved.requestId);
        ctx.session.pending = null;
        audit(ctx, 'cancel_ride_request', true, 'cancelled');
        return { ok: true, status: result?.status || 'cancelled' };
      } catch (error) {
        const message = String(error?.message || '');
        audit(ctx, 'cancel_ride_request', false, 'NOT_CANCELLABLE');
        return { ok: false, code: /active/i.test(message) ? 'NOT_CANCELLABLE' : 'REQUEST_FAILED' };
      }
    },
  };
}
