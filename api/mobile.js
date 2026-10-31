import { createClient } from '@supabase/supabase-js';

import { isUuid } from './map.js';
import { normalizeEmail, validEmail } from './members.js';
import {
  aggregateReliabilitySignals,
  MATCHING_MODEL_VERSION,
  modelInfo,
  trainLearningModel,
  coldStartLearningModel,
  rankMatches,
} from './matching.js';
import { impactSummaryForRides, unwrapImpactQuery } from './impact-service.js';
import { leaderboardRows } from './gamification.js';
import { assertRideId, validateLocationInput } from './realtime.js';
import { instrumentedFetch } from './performance.js';
import { registerChatbotRoutes } from './chatbot.js';
import { TRANSLATOR_LANGUAGES } from './translator-languages.js';
import { registerTranslatorRoutes } from './translator.js';

const ROLE_HINTS = new Set(['rider', 'driver', 'both']);
const DIRECTIONS = new Set(['to_miet', 'from_miet']);
const SORTS = new Set(['departure', 'route', 'price', 'rating']);
const MAX_SEATS = 8;
const MATCH_FEEDBACK_LABELS = new Set([
  'useful',
  'not_useful',
  'requested',
  'accepted',
  'completed',
]);
const MATCHING_MODEL_CACHE_MS = 60_000;
const matchingModelCache = new Map();
const locationRateWindows = new Map();
const NATIVE_LANGUAGE_CODES = new Set(TRANSLATOR_LANGUAGES.map((language) => language.code));
const PROFILE_SELECT =
  'id, full_name, phone, email, avatar_url, role_hint, verification_status, rating_avg, rating_count, account_status, pilot_cohort, vehicle_make, vehicle_model, vehicle_color, vehicle_plate, native_language, organization_id, created_at, updated_at';
const AUTH_PROFILE_SELECT = 'id, full_name, phone, email, account_status, organization_id';
const ORGANIZATION_SELECT =
  'id, name, status, transport_hub, transport_hub_lat, transport_hub_lng, config, created_at, updated_at';
const MOBILITY_CONFIG_SELECT =
  'organization_id, timezone, locale, distance_unit, currency, matching_weights, direction_rules, allowed_vehicle_categories, cancellation_policy, green_factors, languages, ride_notification_config, updated_at';
const MOBILE_RIDE_SELECT =
  'id, driver_id, organization_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, price_per_km, is_free, status, direction, created_at, updated_at, cost_per_km, estimated_revenue, vehicle_make, vehicle_model, vehicle_plate, avg_distance_km, efficiency_score, distance_routing_method, duration_seconds, rating_multiplier, vehicle_category, estimated_distance_km, estimated_detour_km, departure_timezone, planned_departure_time, started_at, completed_at';
const LIVE_RIDE_SELECT =
  'id, driver_id, organization_id, start_lat, start_lng, start_label, end_lat, end_lng, end_label, departure_time, seats_available, is_free, status, direction, planned_departure_time, started_at, completed_at, updated_at';
const IMPACT_RIDE_SELECT =
  'id, organization_id, status, start_lat, start_lng, end_lat, end_lng, vehicle_category, estimated_distance_km, estimated_detour_km';
export const MOBILE_MEMBER_ACCESS_ERROR =
  'Only active members of a registered organization can use the mobile app.';

export function isMissingMobilityConfigError(error) {
  return Boolean(
    error &&
    (['PGRST116', 'PGRST205', '42P01'].includes(error.code) ||
      /organization_mobility_config.*schema cache/i.test(error.message ?? '')),
  );
}

export function isEligibleMobileMember(profile, staffRole, organization) {
  return Boolean(
    profile &&
    profile.account_status === 'active' &&
    staffRole === 'user' &&
    profile.organization_id &&
    organization?.id === profile.organization_id &&
    organization.status === 'active',
  );
}

export function normalizePhone(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  const defaultCountryCode = process.env.DEFAULT_PHONE_COUNTRY_CODE?.trim() || '+1';
  return trimmed.startsWith('+') ? `+${digits}` : `${defaultCountryCode}${digits}`;
}

export function validPhone(value) {
  return /^\+\d{10,15}$/.test(normalizePhone(value));
}

export function validateAuthContact(channel, contact) {
  if (channel !== 'email' && channel !== 'phone') {
    return { error: "Channel must be 'email' or 'phone'." };
  }
  if (typeof contact !== 'string' || !contact.trim()) {
    return { error: 'A contact is required.' };
  }

  if (channel === 'email') {
    const email = normalizeEmail(contact);
    return validEmail(email) ? { value: email } : { error: 'Enter a valid email address.' };
  }

  const phone = normalizePhone(contact);
  return validPhone(phone)
    ? { value: phone }
    : { error: 'Enter a valid phone number with country code.' };
}

export function validateProfileInput(body = {}) {
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const roleHint = typeof body.roleHint === 'string' ? body.roleHint.trim().toLowerCase() : '';
  const hasPhone = body.phone != null && body.phone !== '';
  const hasEmail = body.email != null && body.email !== '';
  const hasAvatar = body.avatarUrl != null && body.avatarUrl !== '';
  const phone = hasPhone && typeof body.phone === 'string' ? normalizePhone(body.phone) : null;
  const email = hasEmail && typeof body.email === 'string' ? normalizeEmail(body.email) : null;
  const avatarUrl = hasAvatar && typeof body.avatarUrl === 'string' ? body.avatarUrl.trim() : null;

  if (!fullName || fullName.length > 200) {
    return { error: 'Full name is required and must be at most 200 characters.' };
  }
  if (!ROLE_HINTS.has(roleHint)) {
    return { error: 'Role hint must be rider, driver, or both.' };
  }
  if (hasPhone && (typeof body.phone !== 'string' || !phone || !validPhone(phone))) {
    return { error: 'Enter a valid phone number with country code.' };
  }
  if (hasEmail && (typeof body.email !== 'string' || !email || !validEmail(email))) {
    return { error: 'Enter a valid email address.' };
  }
  if (hasAvatar && (!avatarUrl || !/^https?:\/\//i.test(avatarUrl) || avatarUrl.length > 2000)) {
    return { error: 'Avatar URL must be a valid HTTP or HTTPS URL.' };
  }
  if (body.organizationId != null && !isUuid(body.organizationId)) {
    return { error: 'Organization id is invalid.' };
  }

  return {
    value: {
      fullName,
      phone,
      email,
      roleHint,
      organizationId: body.organizationId ?? null,
      avatarUrl,
    },
  };
}

export function validateNativeLanguage(body = {}) {
  const nativeLanguage = typeof body.nativeLanguage === 'string' ? body.nativeLanguage.trim() : '';
  if (!NATIVE_LANGUAGE_CODES.has(nativeLanguage)) {
    return { error: 'Choose a supported native language for realtime translation.' };
  }
  return { value: nativeLanguage };
}

function numberValue(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function allowLocationUpdate(userId, rideId) {
  const key = `${userId}:${rideId}`;
  const now = Date.now();
  const window = locationRateWindows.get(key);
  if (!window || now - window.startedAt >= 10_000) {
    if (locationRateWindows.size > 10_000) locationRateWindows.clear();
    locationRateWindows.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (window.count >= 6) return false;
  window.count += 1;
  return true;
}

function dateValue(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : value;
}

function coordinate(value, min, max) {
  const number = numberValue(value);
  return number != null && number >= min && number <= max ? number : null;
}

export function validateSearchInput(body = {}) {
  const filters = body.filters && typeof body.filters === 'object' ? body.filters : body;
  const startLat = coordinate(filters.startLat, -90, 90);
  const startLng = coordinate(filters.startLng, -180, 180);
  const endLat = coordinate(filters.endLat, -90, 90);
  const endLng = coordinate(filters.endLng, -180, 180);
  const startRadiusKm = numberValue(filters.startRadiusKm ?? 10);
  const endRadiusKm = numberValue(filters.endRadiusKm ?? 10);
  const departureFrom = dateValue(filters.departureFrom);
  const departureTo = filters.departureTo == null ? null : dateValue(filters.departureTo);
  const sortBy = filters.sortBy ?? 'departure';
  const direction = body.direction ?? filters.direction ?? null;

  if (startLat == null || startLng == null || endLat == null || endLng == null) {
    return { error: 'Start and destination coordinates are required and must be valid.' };
  }
  if (
    startRadiusKm == null ||
    endRadiusKm == null ||
    startRadiusKm <= 0 ||
    endRadiusKm <= 0 ||
    startRadiusKm > 500 ||
    endRadiusKm > 500
  ) {
    return { error: 'Search radii must be greater than 0 and at most 500 km.' };
  }
  if (!departureFrom || (filters.departureTo != null && !departureTo)) {
    return { error: 'A valid departure time window is required.' };
  }
  if (departureTo && new Date(departureTo).getTime() < new Date(departureFrom).getTime()) {
    return { error: 'Departure end must be after departure start.' };
  }
  if (!SORTS.has(sortBy)) {
    return { error: 'Sort must be departure, route, price, or rating.' };
  }
  if (direction != null && !DIRECTIONS.has(direction)) {
    return { error: 'Direction must be to or from your organization.' };
  }

  return {
    value: {
      startLat,
      startLng,
      endLat,
      endLng,
      startRadiusKm,
      endRadiusKm,
      departureFrom,
      departureTo,
      sortBy,
      direction,
    },
  };
}

export function scopeCandidateRows(rows, organizationId) {
  return (rows ?? []).map((row) => ({
    ...row,
    organization_id: row.organization_id ?? organizationId,
  }));
}

export function validateRideInput(body = {}, { partial = false } = {}) {
  const fields = [
    'startLabel',
    'startLat',
    'startLng',
    'endLabel',
    'endLat',
    'endLng',
    'departureTime',
    'seatsAvailable',
    'isFree',
    'pricePerKm',
    'direction',
    'vehicleCategory',
  ];
  const hasField = (field) => Object.prototype.hasOwnProperty.call(body, field);

  if (partial && !fields.some(hasField)) {
    return { error: 'At least one route field is required.' };
  }

  const value = {
    startLabel: body.startLabel,
    startLat: body.startLat,
    startLng: body.startLng,
    endLabel: body.endLabel,
    endLat: body.endLat,
    endLng: body.endLng,
    departureTime: body.departureTime,
    seatsAvailable: body.seatsAvailable,
    isFree: body.isFree,
    pricePerKm: body.pricePerKm ?? null,
    direction: body.direction,
    vehicleCategory: body.vehicleCategory ?? 'car',
  };

  if (partial) return { value };

  if (
    typeof value.startLabel !== 'string' ||
    !value.startLabel.trim() ||
    value.startLabel.trim().length > 200 ||
    typeof value.endLabel !== 'string' ||
    !value.endLabel.trim() ||
    value.endLabel.trim().length > 200
  ) {
    return { error: 'Start and destination labels are required.' };
  }
  if (
    coordinate(value.startLat, -90, 90) == null ||
    coordinate(value.startLng, -180, 180) == null ||
    coordinate(value.endLat, -90, 90) == null ||
    coordinate(value.endLng, -180, 180) == null
  ) {
    return { error: 'Start and destination coordinates must be valid.' };
  }
  if (!dateValue(value.departureTime) || new Date(value.departureTime).getTime() <= Date.now()) {
    return { error: 'Departure time must be a valid future time.' };
  }
  if (
    !Number.isInteger(value.seatsAvailable) ||
    value.seatsAvailable < 1 ||
    value.seatsAvailable > MAX_SEATS
  ) {
    return { error: `Seats available must be a whole number between 1 and ${MAX_SEATS}.` };
  }
  if (typeof value.isFree !== 'boolean') {
    return { error: 'isFree must be a boolean.' };
  }
  if (!DIRECTIONS.has(value.direction)) {
    return { error: 'Direction must be to or from your organization.' };
  }
  if (
    typeof value.vehicleCategory !== 'string' ||
    !/^[a-z][a-z0-9_-]{1,40}$/.test(value.vehicleCategory)
  ) {
    return { error: 'Vehicle category is invalid.' };
  }
  if (value.isFree) {
    if (value.pricePerKm != null) return { error: 'Free rides cannot have a price per km.' };
  } else if (
    typeof value.pricePerKm !== 'number' ||
    !Number.isFinite(value.pricePerKm) ||
    value.pricePerKm < 0
  ) {
    return { error: 'Price per km must be a non-negative number.' };
  }

  return {
    value: {
      ...value,
      startLabel: value.startLabel.trim(),
      endLabel: value.endLabel.trim(),
      startLat: Number(value.startLat),
      startLng: Number(value.startLng),
      endLat: Number(value.endLat),
      endLng: Number(value.endLng),
      pricePerKm: value.isFree ? null : value.pricePerKm,
      vehicleCategory: value.vehicleCategory,
    },
  };
}

function bearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

function errorText(error) {
  return String(error?.message || error || '').toLowerCase();
}

export function errorStatus(error) {
  if (error?.status === 401 || error?.statusCode === 401) return 401;
  if (error?.status === 403 || error?.statusCode === 403) return 403;
  if (error?.status === 404 || error?.statusCode === 404 || error?.code === 'PGRST116') return 404;
  if (['42501'].includes(error?.code)) return 403;
  if (['P0002', '23503'].includes(error?.code)) return 404;

  const message = errorText(error);
  if (message.includes('not found') || message.includes('no rows')) return 404;
  if (
    message.includes('only the') ||
    message.includes('not allowed') ||
    message.includes('outside') ||
    message.includes('disabled') ||
    message.includes('blocked') ||
    message.includes('permission')
  ) {
    return 403;
  }
  return 400;
}

function errorMessage(error) {
  if (error?.code === 'PGRST116') return 'Resource not found.';
  return error?.message || 'Request failed.';
}

function sendError(res, error) {
  const status = errorStatus(error);
  res.status(status).json({ error: errorMessage(error) });
}

function asyncRoute(handler) {
  return (req, res) => {
    Promise.resolve(handler(req, res)).catch((error) => sendError(res, error));
  };
}

function unwrap(result) {
  if (result.error) throw result.error;
  return result.data;
}

function publicProfileSelect() {
  return 'id, full_name, avatar_url, role_hint, rating_avg, rating_count, identity_verified';
}

async function fetchPublicProfiles(client, ids) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();
  const { data, error } = await client
    .from('public_profiles')
    .select(publicProfileSelect())
    .in('id', uniqueIds);
  if (error) throw error;
  return new Map((data ?? []).filter((row) => row.id).map((row) => [row.id, row]));
}

function withDriver(row, drivers) {
  return { ...row, driver: drivers.get(row.driver_id) ?? null };
}

function mapSearchRow(row, drivers, organizationId) {
  const {
    match_start_km: matchStartKm,
    match_end_km: matchEndKm,
    match_score: matchScore,
    ...ride
  } = row;
  return {
    ...ride,
    organization_id: row.organization_id ?? organizationId ?? null,
    cost_per_km: null,
    estimated_revenue: null,
    vehicle_make: null,
    vehicle_model: null,
    vehicle_plate: null,
    avg_distance_km: null,
    efficiency_score: null,
    distance_routing_method: null,
    duration_seconds: null,
    rating_multiplier: null,
    direction: row.direction || 'to_miet',
    match_start_km: matchStartKm ?? null,
    match_end_km: matchEndKm ?? null,
    match_score: matchScore ?? null,
    driver: drivers.get(row.driver_id) ?? null,
    match: {
      startKm: matchStartKm ?? null,
      endKm: matchEndKm ?? null,
      score:
        typeof matchScore === 'number' && Number.isFinite(matchScore)
          ? Math.max(0, Math.min(1, 1 - matchScore))
          : null,
    },
  };
}

function mapRecommendedRow(row, drivers, organizationId, match, outcomeId = null) {
  const mapped = mapSearchRow(row, drivers, organizationId);
  return {
    ...mapped,
    match_start_km: match.startDistanceKm,
    match_end_km: match.endDistanceKm,
    match_score: match.score,
    match: {
      score: match.score,
      outcomeId,
      startKm: match.startDistanceKm,
      endKm: match.endDistanceKm,
      estimatedDetourKm: match.estimatedDetourKm,
      detourEstimateLabel: match.detourEstimateLabel,
      reasons: match.reasons,
      breakdown: match.breakdown,
      heuristicScore: match.heuristicScore,
      learnedProbability: match.learnedProbability,
      learningBlend: match.learningBlend,
      learningModel: match.learningModel,
      modelVersion: match.modelVersion,
    },
  };
}

async function organizationForProfile(client, organizationId) {
  if (!organizationId) return null;
  const [organizationResult, mobilityResult] = await Promise.all([
    client
      .from('organizations')
      .select(ORGANIZATION_SELECT)
      .eq('id', organizationId)
      .maybeSingle(),
    client
      .from('organization_mobility_config')
      .select(MOBILITY_CONFIG_SELECT)
      .eq('organization_id', organizationId)
      .maybeSingle(),
  ]);
  const { data, error } = organizationResult;
  if (error) throw error;
  if (!data) return null;
  const { data: mobilityConfig, error: mobilityError } = mobilityResult;
  if (mobilityError && !isMissingMobilityConfigError(mobilityError)) throw mobilityError;
  return { ...data, mobilityConfig: mobilityConfig ?? null };
}

async function loadMatchingLearningModel(serviceSupabase, organizationId) {
  if (!serviceSupabase || !organizationId) return coldStartLearningModel();
  const cached = matchingModelCache.get(organizationId);
  if (cached && cached.expiresAt > Date.now()) return cached.model;

  try {
    const [outcomesResult, feedbackResult] = await Promise.all([
      serviceSupabase
        .from('matching_outcomes')
        .select('id, breakdown')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(2000),
      serviceSupabase
        .from('matching_feedback')
        .select('outcome_id, label')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(4000),
    ]);
    if (outcomesResult.error || feedbackResult.error) return coldStartLearningModel();
    const model = trainLearningModel(outcomesResult.data ?? [], feedbackResult.data ?? []);
    matchingModelCache.set(organizationId, {
      model,
      expiresAt: Date.now() + MATCHING_MODEL_CACHE_MS,
    });
    return model;
  } catch {
    // Matching must remain available when the optional learning telemetry is
    // absent during a staged migration or when the telemetry table is down.
    return coldStartLearningModel();
  }
}

async function loadReliabilitySignals(serviceSupabase, organizationId, driverIds) {
  const ids = [...new Set(driverIds.filter(Boolean))];
  if (!serviceSupabase || !organizationId || ids.length === 0) return new Map();

  try {
    const { data, error } = await serviceSupabase
      .from('reliability_events')
      .select('user_id, event_type, verified, confidence')
      .eq('organization_id', organizationId)
      .in('user_id', ids)
      .limit(5000);
    if (error) return new Map();
    return aggregateReliabilitySignals(data ?? []);
  } catch {
    return new Map();
  }
}

async function recordImplicitMatchFeedback(req, rideId, label) {
  const organizationId = req.user.profile.organization_id;
  if (!organizationId || !MATCH_FEEDBACK_LABELS.has(label)) return;

  try {
    const { data: outcome } = await req.user.client
      .from('matching_outcomes')
      .select('id, organization_id')
      .eq('user_id', req.user.id)
      .eq('organization_id', organizationId)
      .eq('ride_id', rideId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!outcome?.id) return;
    await req.user.client.from('matching_feedback').upsert(
      {
        outcome_id: outcome.id,
        user_id: req.user.id,
        organization_id: organizationId,
        label,
      },
      { onConflict: 'outcome_id,user_id,label' },
    );
    matchingModelCache.delete(organizationId);
  } catch {
    // Feedback is a learning signal, never a reason to fail a ride request.
  }
}

async function loadOwnProfile(client, userId, select = PROFILE_SELECT) {
  const { data, error } = await client
    .from('profiles')
    .select(select)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function createRequireUser({ supabase, serviceSupabase = supabase, supabaseUrl, anonKey }) {
  return async function requireUser(req, res, next) {
    const token = bearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }

    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        res.status(401).json({ error: 'Sign in required.' });
        return;
      }

      const client = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: instrumentedFetch, headers: { Authorization: `Bearer ${token}` } },
      });
      const profile = await loadOwnProfile(
        client,
        data.user.id,
        req.originalUrl.split('?')[0] === '/api/mobile/me'
          ? PROFILE_SELECT
          : AUTH_PROFILE_SELECT,
      );
      if (!profile) {
        res.status(403).json({ error: 'Complete your profile before using the mobile API.' });
        return;
      }
      if (profile.account_status === 'suspended' || profile.account_status === 'banned') {
        res.status(403).json({ error: 'This account is disabled.' });
        return;
      }

      const [roleResult, organizationResult] = await Promise.all([
        serviceSupabase
          .from('user_roles')
          .select('role')
          .eq('user_id', data.user.id)
          .maybeSingle(),
        profile.organization_id
          ? serviceSupabase
              .from('organizations')
              .select('id, status')
              .eq('id', profile.organization_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (roleResult.error) throw roleResult.error;
      if (organizationResult.error) throw organizationResult.error;

      const staffRole = roleResult.data?.role ?? 'user';
      const organization = organizationResult.data;

      if (!isEligibleMobileMember(profile, staffRole, organization)) {
        res.status(403).json({ error: MOBILE_MEMBER_ACCESS_ERROR });
        return;
      }

      req.user = { id: data.user.id, authUser: data.user, profile, client, token, staffRole };
      req.metricsOrg = profile.organization_id ?? null;
      next();
    } catch (error) {
      sendError(res, error);
    }
  };
}

function createRequirePilot() {
  return async function requirePilot(req, res, next) {
    try {
      const { data, error } = await req.user.client.rpc('is_user_pilot_allowed', {
        p_user_id: req.user.id,
      });
      if (error) throw error;
      if (data !== true) {
        res.status(403).json({ error: 'Your account is awaiting pilot approval.' });
        return;
      }
      next();
    } catch (error) {
      sendError(res, error);
    }
  };
}

async function completeProfile(req, res) {
  const parsed = validateProfileInput(req.body ?? {});
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const input = parsed.value;
  const currentOrg = req.user.profile.organization_id ?? null;

  if (input.organizationId && currentOrg && input.organizationId !== currentOrg) {
    res.status(403).json({ error: 'Your organization cannot be changed from this account.' });
    return;
  }

  if (input.organizationId && !currentOrg) {
    const { data: organization, error } = await req.user.client
      .from('organizations')
      .select('id, name, status')
      .eq('id', input.organizationId)
      .eq('status', 'active')
      .maybeSingle();
    if (error) throw error;
    if (!organization) {
      res.status(404).json({ error: 'Active organization not found.' });
      return;
    }
  }

  const lockedName = req.user.profile.full_name?.trim();
  const lockedPhone = req.user.profile.phone?.trim();
  const lockedEmail = req.user.profile.email?.trim();
  const { error: rpcError } = await req.user.client.rpc('complete_pilot_profile', {
    p_full_name: lockedName || input.fullName,
    p_phone: lockedPhone || input.phone,
    p_email: lockedEmail || input.email,
    p_avatar_url: input.avatarUrl,
    p_role_hint: input.roleHint,
  });
  if (rpcError) throw rpcError;

  if (input.organizationId && !currentOrg) {
    const { error } = await req.user.client
      .from('profiles')
      .update({ organization_id: input.organizationId })
      .eq('id', req.user.id);
    if (error) throw error;
  }

  const profile = await loadOwnProfile(req.user.client, req.user.id);
  const organization = await organizationForProfile(
    req.user.client,
    profile?.organization_id ?? null,
  );
  res.json({ profile, organization });
}

async function setNativeLanguage(req, res) {
  const parsed = validateNativeLanguage(req.body ?? {});
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const { error } = await req.user.client
    .from('profiles')
    .update({ native_language: parsed.value })
    .eq('id', req.user.id);
  if (error) throw error;
  const profile = await loadOwnProfile(req.user.client, req.user.id);
  res.json({ profile });
}

async function pilotAccess(req, res) {
  const { data, error } = await req.user.client.rpc('is_user_pilot_allowed', {
    p_user_id: req.user.id,
  });
  if (error) throw error;
  res.json({ allowed: data === true });
}

async function redeemInvitation(req, res) {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!code || code.length > 100) {
    res.status(400).json({ error: 'Invitation code is required.' });
    return;
  }
  res.json(unwrap(await req.user.client.rpc('redeem_invitation', { p_code: code.toUpperCase() })));
}

async function listOrganizations(req, res) {
  const { data, error } = await req.user.client
    .from('organizations')
    .select('*')
    .eq('status', 'active')
    .order('name', { ascending: true });
  if (error) throw error;
  res.json({ rows: data ?? [] });
}

async function searchRides(req, res) {
  const parsed = validateSearchInput(req.body ?? {});
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const filters = parsed.value;
  const verification = await req.user.client.rpc('driver_verification_required');
  const { data, error } = await req.user.client.rpc('search_rides', {
    p_start_lat: filters.startLat,
    p_start_lng: filters.startLng,
    p_end_lat: filters.endLat,
    p_end_lng: filters.endLng,
    p_start_radius_km: filters.startRadiusKm,
    p_end_radius_km: filters.endRadiusKm,
    p_departure_from: filters.departureFrom,
    p_departure_to: filters.departureTo,
    p_verified_driver_only: verification.error ? true : Boolean(verification.data),
    p_sort: filters.sortBy,
    p_direction: filters.direction,
    // Scope is always derived from the authenticated profile inside the RPC.
    p_organization_filter: true,
  });
  if (error) throw error;
  const rows = data ?? [];
  const drivers = await fetchPublicProfiles(
    req.user.client,
    rows.map((row) => row.driver_id),
  );
  res.json({
    rows: rows.map((row) => mapSearchRow(row, drivers, req.user.profile.organization_id)),
  });
}

async function recommendRides(req, res, serviceSupabase) {
  const parsed = validateSearchInput(req.body ?? {});
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  const filters = parsed.value;
  const organizationId = req.user.profile.organization_id;
  if (!organizationId) {
    res.status(403).json({ error: 'Join an active organization before searching for matches.' });
    return;
  }
  const [organization, verification] = await Promise.all([
    organizationForProfile(req.user.client, organizationId),
    req.user.client.rpc('driver_verification_required'),
  ]);
  const { data, error } = await req.user.client.rpc('search_rides', {
    p_start_lat: filters.startLat,
    p_start_lng: filters.startLng,
    p_end_lat: filters.endLat,
    p_end_lng: filters.endLng,
    p_start_radius_km: filters.startRadiusKm,
    p_end_radius_km: filters.endRadiusKm,
    p_departure_from: filters.departureFrom,
    p_departure_to: filters.departureTo,
    p_verified_driver_only: verification.error ? true : Boolean(verification.data),
    p_sort: 'route',
    p_direction: filters.direction,
    p_organization_filter: true,
  });
  if (error) throw error;
  const rows = data ?? [];
  const [drivers, reliabilitySignals, learningModel] = await Promise.all([
    fetchPublicProfiles(
      req.user.client,
      rows.map((row) => row.driver_id),
    ),
    loadReliabilitySignals(
      serviceSupabase,
      organizationId,
      rows.map((row) => row.driver_id),
    ),
    loadMatchingLearningModel(serviceSupabase, organizationId),
  ]);
  const ranked = rankMatches({
    request: {
      ...filters,
      freeOnly: req.body?.preferences?.freeOnly === true,
      pricedOnly: req.body?.preferences?.pricedOnly === true,
      vehicleCategories: Array.isArray(req.body?.preferences?.vehicleCategories)
        ? req.body.preferences.vehicleCategories
        : undefined,
      organizationConfig: {
        ...(organization?.config && typeof organization.config === 'object'
          ? organization.config
          : {}),
        ...(organization?.mobilityConfig ?? {}),
      },
    },
    // The RPC is tenant-scoped, but older deployed search_rides functions do
    // not return organization_id. Add the authenticated tenant as a safe
    // fallback so hard eligibility never drops every otherwise valid result.
    rides: scopeCandidateRows(rows, organizationId),
    drivers,
    reliabilitySignals,
    organizationId,
    model: learningModel,
  });

  const outcomes = ranked.map(({ ride, match }) => ({
    user_id: req.user.id,
    organization_id: organizationId,
    ride_id: ride.id,
    model_version: MATCHING_MODEL_VERSION,
    score: match.score,
    breakdown: {
      ...match.breakdown,
      features: match.features,
      heuristicScore: match.heuristicScore,
      learnedProbability: match.learnedProbability,
      learningBlend: match.learningBlend,
      learningModel: match.learningModel,
    },
    explanation: match.reasons,
    request_context: {
      direction: filters.direction,
      startRadiusKm: filters.startRadiusKm,
      endRadiusKm: filters.endRadiusKm,
      departureFrom: filters.departureFrom,
      departureTo: filters.departureTo,
    },
  }));
  let outcomeIds = new Map();
  if (outcomes.length > 0) {
    try {
      const { data: insertedOutcomes } = await req.user.client
        .from('matching_outcomes')
        .insert(outcomes)
        .select('id, ride_id');
      outcomeIds = new Map((insertedOutcomes ?? []).map((row) => [row.ride_id, row.id]));
    } catch {
      // A telemetry write must not turn an otherwise valid recommendation into
      // a failure. The result remains deterministic and explainable.
    }
  }

  res.json({
    modelVersion: MATCHING_MODEL_VERSION,
    model: modelInfo(learningModel),
    rows: ranked.map(({ ride, match }) =>
      mapRecommendedRow(ride, drivers, organizationId, match, outcomeIds.get(ride.id) ?? null),
    ),
  });
}

function plateKey(value) {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function rideInsert(input, organizationId, userId, vehicle) {
  return {
    driver_id: userId,
    organization_id: organizationId,
    start_lat: input.startLat,
    start_lng: input.startLng,
    start_label: input.startLabel,
    end_lat: input.endLat,
    end_lng: input.endLng,
    end_label: input.endLabel,
    departure_time: input.departureTime,
    planned_departure_time: input.departureTime,
    seats_available: input.seatsAvailable,
    is_free: input.isFree,
    price_per_km: input.pricePerKm,
    direction: input.direction,
    vehicle_category: input.vehicleCategory,
    vehicle_make: vehicle.make,
    vehicle_model: vehicle.model,
    vehicle_plate: vehicle.plate_number,
    status: 'active',
  };
}

async function createRide(req, res) {
  const organizationId = req.user.profile.organization_id;
  if (!organizationId) {
    res.status(403).json({ error: 'Join an active organization before offering a ride.' });
    return;
  }
  const parsed = validateRideInput(req.body ?? {});
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  // The chosen vehicle must have an approved RC. A rejected RC stays hidden
  // in the app and is refused here even if another vehicle is approved.
  const requestedPlate = typeof req.body?.vehiclePlate === 'string' ? req.body.vehiclePlate : '';
  const { data: vehicleRows, error: vehicleError } = await req.user.client
    .from('user_vehicles')
    .select('make, model, plate_number, verification_status')
    .eq('user_id', req.user.id);
  if (vehicleError) throw vehicleError;
  const vehicle = (vehicleRows ?? []).find(
    (row) => plateKey(row.plate_number) === plateKey(requestedPlate),
  );
  if (!vehicle || vehicle.verification_status !== 'verified') {
    res.status(403).json({
      error:
        vehicle?.verification_status === 'rejected'
          ? 'This vehicle RC was rejected, so it cannot be used to offer a ride.'
          : 'Choose a vehicle with an approved RC before offering a ride.',
    });
    return;
  }

  const { data: vehicleAllowed, error: verificationError } = await req.user.client.rpc(
    'can_offer_with_vehicle',
    { p_user_id: req.user.id, p_plate: vehicle.plate_number },
  );
  if (verificationError) throw verificationError;
  if (vehicleAllowed !== true) {
    const { data: insurance, error: insuranceError } = await req.user.client
      .from('driver_verifications')
      .select('status, expires_at')
      .eq('user_id', req.user.id)
      .eq('verification_type', 'insurance')
      .maybeSingle();
    if (insuranceError) throw insuranceError;
    const insuranceCurrent =
      insurance?.status === 'verified' &&
      (insurance.expires_at == null || new Date(insurance.expires_at).getTime() > Date.now());
    let insuranceMessage =
      'Submit your insurance document and wait for admin approval before offering a ride. This vehicle RC is already approved.';
    if (insurance?.status === 'pending') {
      insuranceMessage =
        'Your insurance document is still waiting for admin approval. This vehicle RC is already approved.';
    } else if (insurance?.status === 'rejected') {
      insuranceMessage =
        'Your insurance document was rejected. Submit it again before offering a ride.';
    } else if (
      insurance?.status === 'expired' ||
      (insurance?.status === 'verified' && !insuranceCurrent)
    ) {
      insuranceMessage =
        'Your insurance document has expired. Submit a current policy before offering a ride.';
    } else if (insuranceCurrent) {
      insuranceMessage = 'This vehicle cannot be used to offer a ride.';
    }
    res.status(403).json({ error: insuranceMessage });
    return;
  }

  const { data, error } = await req.user.client
    .from('rides')
    .insert(rideInsert(parsed.value, organizationId, req.user.id, vehicle))
    .select('*')
    .single();
  if (error) throw error;
  res.status(201).json(data);
}

async function updateRide(req, res) {
  if (!isUuid(req.params.id)) {
    res.status(400).json({ error: 'Ride id is invalid.' });
    return;
  }
  const organizationId = req.user.profile.organization_id;
  if (!organizationId) {
    res.status(403).json({ error: 'Your account is not assigned to an organization.' });
    return;
  }

  const parsedPatch = validateRideInput(req.body ?? {}, { partial: true });
  if (parsedPatch.error) {
    res.status(400).json({ error: parsedPatch.error });
    return;
  }
  const { data: existing, error: existingError } = await req.user.client
    .from('rides')
    .select('*')
    .eq('id', req.params.id)
    .eq('driver_id', req.user.id)
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .maybeSingle();
  if (existingError) throw existingError;
  if (!existing) {
    res.status(404).json({ error: 'Active ride not found.' });
    return;
  }

  const patch = parsedPatch.value;
  const merged = {
    startLabel: patch.startLabel ?? existing.start_label,
    startLat: patch.startLat ?? existing.start_lat,
    startLng: patch.startLng ?? existing.start_lng,
    endLabel: patch.endLabel ?? existing.end_label,
    endLat: patch.endLat ?? existing.end_lat,
    endLng: patch.endLng ?? existing.end_lng,
    departureTime: patch.departureTime ?? existing.departure_time,
    seatsAvailable: patch.seatsAvailable ?? existing.seats_available,
    isFree: patch.isFree ?? existing.is_free,
    pricePerKm: patch.pricePerKm ?? existing.price_per_km,
    direction: patch.direction ?? existing.direction,
    vehicleCategory: patch.vehicleCategory ?? existing.vehicle_category ?? 'car',
  };
  if (merged.isFree) merged.pricePerKm = null;
  const validated = validateRideInput(merged);
  if (validated.error) {
    res.status(400).json({ error: validated.error });
    return;
  }

  const { data, error } = await req.user.client
    .from('rides')
    .update({
      start_lat: validated.value.startLat,
      start_lng: validated.value.startLng,
      start_label: validated.value.startLabel,
      end_lat: validated.value.endLat,
      end_lng: validated.value.endLng,
      end_label: validated.value.endLabel,
      departure_time: validated.value.departureTime,
      planned_departure_time: existing.planned_departure_time ?? validated.value.departureTime,
      seats_available: validated.value.seatsAvailable,
      is_free: validated.value.isFree,
      price_per_km: validated.value.pricePerKm,
      direction: validated.value.direction,
      vehicle_category: validated.value.vehicleCategory,
    })
    .eq('id', req.params.id)
    .eq('driver_id', req.user.id)
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    res.status(404).json({ error: 'Active ride not found.' });
    return;
  }
  res.json(data);
}

async function drivingRides(req, res) {
  const { data, error } = await req.user.client
    .from('rides')
    .select(MOBILE_RIDE_SELECT)
    .eq('driver_id', req.user.id)
    .order('departure_time', { ascending: false });
  if (error) throw error;
  const rows = data ?? [];
  const drivers = await fetchPublicProfiles(
    req.user.client,
    rows.map((row) => row.driver_id),
  );
  res.json({ rows: rows.map((row) => withDriver(row, drivers)) });
}

async function drivingRideItems(req, res) {
  const { data: rides, error: ridesError } = await req.user.client
    .from('rides')
    .select(MOBILE_RIDE_SELECT)
    .eq('driver_id', req.user.id)
    .order('departure_time', { ascending: false });
  if (ridesError) throw ridesError;
  const rideRows = rides ?? [];
  if (rideRows.length === 0) {
    res.json({ rows: [] });
    return;
  }

  const rideIds = rideRows.map((ride) => ride.id);
  const [acceptedResult, pickupResult] = await Promise.all([
    req.user.client
      .from('ride_requests')
      .select('id, ride_id, rider_id')
      .in('ride_id', rideIds)
      .eq('status', 'accepted'),
    req.user.client
      .from('ride_pickup_points')
      .select('*')
      .in('ride_id', rideIds)
      .order('scheduled_pickup_at', { ascending: true }),
  ]);
  if (acceptedResult.error) throw acceptedResult.error;
  if (pickupResult.error) throw pickupResult.error;
  const requestRows = acceptedResult.data ?? [];
  const pickupsByRide = new Map();
  for (const pickup of pickupResult.data ?? []) {
    const rows = pickupsByRide.get(pickup.ride_id) ?? [];
    rows.push(pickup);
    pickupsByRide.set(pickup.ride_id, rows);
  }
  const [drivers, riders] = await Promise.all([
    fetchPublicProfiles(
      req.user.client,
      rideRows.map((ride) => ride.driver_id),
    ),
    fetchPublicProfiles(
      req.user.client,
      requestRows.map((request) => request.rider_id),
    ),
  ]);
  const passengersByRide = new Map();
  for (const request of requestRows) {
    const rider = riders.get(request.rider_id);
    if (!rider) continue;
    const passengers = passengersByRide.get(request.ride_id) ?? [];
    passengers.push({ ...rider, requestId: request.id });
    passengersByRide.set(request.ride_id, passengers);
  }

  res.json({
    rows: rideRows.map((ride) => ({
      ...withDriver(ride, drivers),
      passengers: passengersByRide.get(ride.id) ?? [],
      pickupPoints: pickupsByRide.get(ride.id) ?? [],
    })),
  });
}

async function requestedRides(req, res) {
  const { data, error } = await req.user.client
    .from('ride_requests')
    .select(`*, ride:rides!inner(${MOBILE_RIDE_SELECT})`)
    .eq('rider_id', req.user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []).filter((row) => row.ride);
  const requestIds = rows.map((row) => row.id).filter(Boolean);
  const [pickupResult, drivers] = await Promise.all([
    requestIds.length
      ? req.user.client
          .from('ride_pickup_points')
          .select('*')
          .in('request_id', requestIds)
      : Promise.resolve({ data: [], error: null }),
    fetchPublicProfiles(
      req.user.client,
      rows.map((row) => row.ride?.driver_id),
    ),
  ]);
  if (pickupResult.error) throw pickupResult.error;
  const pickupByRequest = new Map(
    (pickupResult.data ?? []).map((pickup) => [pickup.request_id, pickup]),
  );
  res.json({
    rows: rows.map((row) => ({
      ...row,
      driver: drivers.get(row.ride.driver_id) ?? null,
      pickupPoint: pickupByRequest.get(row.id) ?? null,
    })),
  });
}

async function upcomingRide(req, res) {
  const now = new Date().toISOString();
  const [drivingResult, requestedResult] = await Promise.all([
    req.user.client
      .from('rides')
      .select(MOBILE_RIDE_SELECT)
      .eq('driver_id', req.user.id)
      .eq('status', 'active')
      .gte('departure_time', now)
      .order('departure_time', { ascending: true })
      .limit(1)
      .maybeSingle(),
    req.user.client
      .from('ride_requests')
      .select(`status, ride:rides!inner(${MOBILE_RIDE_SELECT})`)
      .eq('rider_id', req.user.id)
      .in('status', ['pending', 'accepted'])
      .eq('ride.status', 'active')
      .gte('ride.departure_time', now)
      .order('created_at', { ascending: false }),
  ]);
  if (drivingResult.error) throw drivingResult.error;
  if (requestedResult.error) throw requestedResult.error;

  const riderRow = (requestedResult.data ?? [])
    .filter((row) => row.ride && row.ride.status === 'active' && row.ride.departure_time >= now)
    .sort((a, b) => a.ride.departure_time.localeCompare(b.ride.departure_time))[0];
  const driverIds = [drivingResult.data?.driver_id, riderRow?.ride?.driver_id].filter(Boolean);
  const drivers = await fetchPublicProfiles(req.user.client, driverIds);
  const driving = drivingResult.data
    ? { role: 'driver', ride: withDriver(drivingResult.data, drivers) }
    : null;
  const rider = riderRow
    ? {
        role: 'rider',
        ride: withDriver(riderRow.ride, drivers),
        requestStatus: riderRow.status,
      }
    : null;

  let result = null;
  if (driving && rider) {
    result =
      new Date(driving.ride.departure_time).getTime() <=
      new Date(rider.ride.departure_time).getTime()
        ? driving
        : rider;
  } else {
    result = driving || rider;
  }
  res.json(result);
}

async function loadAuthorizedLiveRide(req, serviceSupabase, rideId) {
  assertRideId(rideId);
  const ride = unwrap(
    await serviceSupabase.from('rides').select(LIVE_RIDE_SELECT).eq('id', rideId).maybeSingle(),
  );
  if (!ride) {
    const error = new Error('Ride not found.');
    error.status = 404;
    throw error;
  }

  if (ride.driver_id === req.user.id) {
    return { ride, role: 'driver', riderId: null };
  }

  const request = unwrap(
    await serviceSupabase
      .from('ride_requests')
      .select('id, rider_id, status')
      .eq('ride_id', rideId)
      .eq('rider_id', req.user.id)
      .eq('status', 'accepted')
      .maybeSingle(),
  );
  if (!request) {
    const error = new Error('Only the assigned driver and accepted riders can view live ride data.');
    error.status = 403;
    throw error;
  }
  return { ride, role: 'rider', riderId: request.rider_id };
}

async function liveRide(req, res, serviceSupabase) {
  const access = await loadAuthorizedLiveRide(req, serviceSupabase, req.params.id);
  let pickupsQuery = serviceSupabase
    .from('ride_pickup_points')
    .select('*')
    .eq('ride_id', access.ride.id)
    .order('scheduled_pickup_at', { ascending: true });
  if (access.role === 'rider') pickupsQuery = pickupsQuery.eq('rider_id', access.riderId);

  const [pickups, location] = await Promise.all([
    pickupsQuery,
    serviceSupabase
      .from('ride_live_locations')
      .select('*')
      .eq('ride_id', access.ride.id)
      .maybeSingle(),
  ]);
  if (pickups.error) throw pickups.error;
  if (location.error) throw location.error;

  res.json({
    ride: access.ride,
    role: access.role,
    pickupPoints: pickups.data ?? [],
    liveLocation: location.data ?? null,
    serverTime: new Date().toISOString(),
  });
}

async function publishDriverLocation(req, res, serviceSupabase) {
  const access = await loadAuthorizedLiveRide(req, serviceSupabase, req.params.id);
  if (access.role !== 'driver') {
    res.status(403).json({ error: 'Only the assigned driver can publish location.' });
    return;
  }
  if (!allowLocationUpdate(req.user.id, access.ride.id)) {
    res.status(429).json({ error: 'Location updates are arriving too quickly. Try again shortly.' });
    return;
  }
  const parsed = validateLocationInput(req.body ?? {});
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const { data, error } = await serviceSupabase.rpc('record_driver_location', {
    p_ride_id: access.ride.id,
    p_driver_id: req.user.id,
    p_latitude: parsed.value.latitude,
    p_longitude: parsed.value.longitude,
    p_recorded_at: parsed.value.recordedAt,
    p_accuracy_m: parsed.value.accuracyM,
    p_speed_mps: parsed.value.speedMps,
    p_heading_deg: parsed.value.headingDeg,
    p_sequence_no: parsed.value.sequenceNo,
  });
  if (error) throw error;
  res.status(202).json(data);
}

async function confirmPickup(req, res) {
  requireUuidParam(req.params.pickupId, 'Pickup id');
  const { data, error } = await req.user.client.rpc('confirm_ride_pickup', {
    p_pickup_point_id: req.params.pickupId,
  });
  if (error) throw error;
  res.json(data);
}

async function setRequestPickup(req, res) {
  requireUuidParam(req.params.id, 'Request id');
  const latitude = typeof req.body?.latitude === 'number' ? req.body.latitude : null;
  const longitude = typeof req.body?.longitude === 'number' ? req.body.longitude : null;
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
  const scheduledPickupAt = req.body?.scheduledPickupAt ?? null;
  if (
    !label ||
    latitude == null ||
    longitude == null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    res.status(400).json({ error: 'Pickup label, latitude, and longitude are required.' });
    return;
  }
  if (scheduledPickupAt != null) {
    const scheduledDate = new Date(scheduledPickupAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      res.status(400).json({ error: 'scheduledPickupAt must be a valid UTC timestamp.' });
      return;
    }
  }
  const { data, error } = await req.user.client.rpc('set_ride_request_pickup', {
    p_request_id: req.params.id,
    p_pickup_label: label,
    p_pickup_lat: latitude,
    p_pickup_lng: longitude,
    p_scheduled_pickup_at: scheduledPickupAt,
  });
  if (error) throw error;
  res.json(data);
}

async function rideNotifications(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  const { data, error } = await req.user.client
    .from('app_notifications')
    .select('*')
    .eq('user_id', req.user.id)
    .eq('ride_id', req.params.id)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  res.json({ rows: data ?? [] });
}

async function driverRequests(req, res) {
  const { data, error } = await req.user.client
    .from('ride_requests')
    .select('*, ride:rides!inner(*)')
    .eq('ride.driver_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  const rows = data ?? [];
  const riders = await fetchPublicProfiles(
    req.user.client,
    rows.map((row) => row.rider_id),
  );
  res.json({
    rows: rows.map((row) => ({ ...row, rider: riders.get(row.rider_id) ?? null })),
  });
}

async function notifications(req, res) {
  const { data, error } = await req.user.client
    .from('app_notifications')
    .select('*')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  res.json({ rows: data ?? [] });
}

async function markNotificationsRead(req, res) {
  const { error } = await req.user.client
    .from('app_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', req.user.id)
    .is('read_at', null);
  if (error) throw error;
  res.json({ ok: true });
}

function requireUuidParam(value, label) {
  if (!isUuid(value)) {
    const error = new Error(`${label} is invalid.`);
    error.status = 400;
    throw error;
  }
}

async function personalImpact(req, res, serviceSupabase) {
  const organizationId = req.user.profile.organization_id;
  if (!organizationId) {
    res.json({
      methodologyVersion: 'greencommute-baseline-2026-01',
      trips: 0,
      passengerKm: 0,
      vehicleTripsAvoided: 0,
      grossFuelSavedLitres: 0,
      detourFuelLitres: 0,
      netFuelSavedLitres: 0,
      grossAvoidedCo2eKg: 0,
      detourCo2eKg: 0,
      netAvoidedCo2eKg: 0,
      estimated: true,
      labels: { fuel: 'Estimated fuel saved', co2e: 'Estimated CO2e avoided' },
    });
    return;
  }

  const [driving, requests] = await Promise.all([
    unwrapImpactQuery(
      serviceSupabase
        .from('rides')
        .select(IMPACT_RIDE_SELECT)
        .eq('organization_id', organizationId)
        .eq('driver_id', req.user.id)
        .eq('status', 'completed')
        .order('departure_time', { ascending: false })
        .limit(500),
    ),
    unwrapImpactQuery(
      serviceSupabase
        .from('ride_requests')
        .select('ride_id')
        .eq('rider_id', req.user.id)
        .eq('status', 'accepted')
        .limit(500),
    ),
  ]);
  const riderRideIds = requests.map((row) => row.ride_id).filter(Boolean);
  const riding = riderRideIds.length
    ? await unwrapImpactQuery(
        serviceSupabase
          .from('rides')
          .select(IMPACT_RIDE_SELECT)
          .eq('organization_id', organizationId)
          .eq('status', 'completed')
          .in('id', riderRideIds)
          .limit(500),
      )
    : [];
  const rides = [...new Map([...driving, ...riding].map((ride) => [ride.id, ride])).values()];
  res.json(await impactSummaryForRides(serviceSupabase, rides));
}

async function achievements(req, res, serviceSupabase) {
  const organizationId = req.user.profile.organization_id;
  if (!organizationId) {
    res.json({ points: 0, badges: [], leaderboard: [] });
    return;
  }
  const [ledger, badges] = await Promise.all([
    unwrapImpactQuery(
      serviceSupabase
        .from('point_ledger')
        .select('user_id, organization_id, points, event_type, created_at')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId)
        .limit(1000),
    ),
    unwrapImpactQuery(
      serviceSupabase
        .from('user_badges')
        .select('badge_code, earned_at, badges(name, description)')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId)
        .order('earned_at', { ascending: false }),
    ),
  ]);
  res.json({
    points: ledger.reduce((sum, row) => sum + (Number.isFinite(row.points) ? row.points : 0), 0),
    badges,
  });
}

async function leaderboard(req, res, serviceSupabase) {
  const organizationId = req.user.profile.organization_id;
  if (!organizationId) {
    res.json({ rows: [] });
    return;
  }
  const rows = await unwrapImpactQuery(
    serviceSupabase
      .from('point_ledger')
      .select('user_id, organization_id, points')
      .eq('organization_id', organizationId)
      .limit(5000),
  );
  const ranked = leaderboardRows(rows, { limit: 20, organizationId });
  res.json({
    rows: ranked.map((row, index) => ({
      rank: row.rank,
      displayName: `GreenCommute member ${index + 1}`,
      points: row.points,
      isSelf: row.user_id === req.user.id,
    })),
    privacy: 'pseudonymous organization-scoped leaderboard',
  });
}

async function openNoShowDispute(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  const subjectUserId = req.body?.subjectUserId;
  requireUuidParam(subjectUserId, 'Subject user id');
  const evidence =
    req.body?.evidence && typeof req.body.evidence === 'object' ? req.body.evidence : {};
  res.status(201).json(
    unwrap(
      await req.user.client.rpc('open_no_show_dispute', {
        p_ride_id: req.params.id,
        p_subject_user_id: subjectUserId,
        p_evidence: evidence,
      }),
    ),
  );
}

async function recordCompletionEvidence(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  const evidenceType = req.body?.evidenceType;
  const evidence =
    req.body?.evidence && typeof req.body.evidence === 'object' ? req.body.evidence : {};
  res.status(201).json(
    unwrap(
      await req.user.client.rpc('record_trip_completion_evidence', {
        p_ride_id: req.params.id,
        p_evidence_type: evidenceType,
        p_evidence: evidence,
      }),
    ),
  );
}

async function requestRide(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  const request = unwrap(await req.user.client.rpc('request_ride', { p_ride_id: req.params.id }));
  void recordImplicitMatchFeedback(req, req.params.id, 'requested');
  res.json(request);
}

async function recordMatchFeedback(req, res) {
  const outcomeId = req.body?.outcomeId;
  const label = req.body?.label;
  if (!isUuid(outcomeId) || !MATCH_FEEDBACK_LABELS.has(label)) {
    res.status(400).json({
      error:
        'A valid outcomeId and one of useful, not_useful, requested, accepted, or completed is required.',
    });
    return;
  }

  const organizationId = req.user.profile.organization_id;
  const { data: outcome, error: outcomeError } = await req.user.client
    .from('matching_outcomes')
    .select('id, organization_id')
    .eq('id', outcomeId)
    .eq('user_id', req.user.id)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (outcomeError) throw outcomeError;
  if (!outcome) {
    res.status(404).json({ error: 'Matching outcome not found.' });
    return;
  }

  const comment =
    typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 500) : null;
  const { data, error } = await req.user.client
    .from('matching_feedback')
    .upsert(
      {
        outcome_id: outcome.id,
        user_id: req.user.id,
        organization_id: organizationId,
        label,
        comment,
      },
      { onConflict: 'outcome_id,user_id,label' },
    )
    .select('*')
    .single();
  if (error) throw error;
  matchingModelCache.delete(organizationId);
  res.status(201).json(data);
}

async function respondRideRequest(req, res) {
  requireUuidParam(req.params.id, 'Request id');
  const decision = req.body?.decision;
  if (decision !== 'accepted' && decision !== 'rejected') {
    res.status(400).json({ error: 'Decision must be accepted or rejected.' });
    return;
  }
  res.json(
    unwrap(
      await req.user.client.rpc('respond_ride_request', {
        p_request_id: req.params.id,
        p_decision: decision,
      }),
    ),
  );
}

async function cancelRequest(req, res) {
  requireUuidParam(req.params.id, 'Request id');
  res.json(
    unwrap(await req.user.client.rpc('cancel_ride_request', { p_request_id: req.params.id })),
  );
}

async function cancelRide(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  res.json(unwrap(await req.user.client.rpc('cancel_ride', { p_ride_id: req.params.id })));
}

async function startRide(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  res.json(unwrap(await req.user.client.rpc('start_ride', { p_ride_id: req.params.id })));
}

async function completeRide(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  res.json(unwrap(await req.user.client.rpc('complete_ride', { p_ride_id: req.params.id })));
}

async function contact(req, res) {
  requireUuidParam(req.params.id, 'Ride id');
  const riderId = req.body?.riderId ?? null;
  if (riderId != null && !isUuid(riderId)) {
    res.status(400).json({ error: 'Rider id is invalid.' });
    return;
  }
  const rows = unwrap(
    await req.user.client.rpc('reveal_ride_contact', {
      p_ride_id: req.params.id,
      p_rider_id: riderId,
    }),
  );
  res.json({ contact: rows?.[0] ?? null });
}

export function registerMobileRoutes(app, options) {
  const requireUser = createRequireUser(options);
  const requirePilot = createRequirePilot();
  const serviceSupabase = options.serviceSupabase ?? options.supabase;
  app.use('/api/mobile', requireUser);
  app.use(
    [
      '/api/mobile/rides',
      '/api/mobile/requests',
      '/api/mobile/notifications',
      '/api/mobile/achievements',
      '/api/mobile/leaderboard',
    ],
    requirePilot,
  );

  registerChatbotRoutes(app);
  registerTranslatorRoutes(app, { serviceSupabase });

  app.get(
    '/api/mobile/me',
    asyncRoute(async (req, res) => {
      const profile = req.user.profile;
      const [organization, pilotResult] = await Promise.all([
        organizationForProfile(req.user.client, profile?.organization_id ?? null),
        req.user.client.rpc('is_user_pilot_allowed', { p_user_id: req.user.id }),
      ]);
      res.json({
        profile,
        organization,
        pilotAllowed: pilotResult.error ? null : pilotResult.data === true,
      });
    }),
  );
  app.get('/api/mobile/access', asyncRoute(pilotAccess));
  app.get(
    '/api/mobile/impact',
    asyncRoute((req, res) => personalImpact(req, res, serviceSupabase)),
  );
  app.get(
    '/api/mobile/achievements',
    asyncRoute((req, res) => achievements(req, res, serviceSupabase)),
  );
  app.get(
    '/api/mobile/leaderboard',
    asyncRoute((req, res) => leaderboard(req, res, serviceSupabase)),
  );
  app.get('/api/mobile/organizations', asyncRoute(listOrganizations));
  app.post('/api/mobile/profile', asyncRoute(completeProfile));
  app.post('/api/mobile/profile/native-language', asyncRoute(setNativeLanguage));
  app.post('/api/mobile/invitation/redeem', asyncRoute(redeemInvitation));

  app.post('/api/mobile/rides/search', asyncRoute(searchRides));
  app.post(
    '/api/mobile/rides/recommendations',
    asyncRoute((req, res) => recommendRides(req, res, serviceSupabase)),
  );
  app.post('/api/mobile/rides', asyncRoute(createRide));
  app.patch('/api/mobile/rides/:id', asyncRoute(updateRide));
  app.get('/api/mobile/rides/driving', asyncRoute(drivingRides));
  app.get('/api/mobile/rides/driving-items', asyncRoute(drivingRideItems));
  app.get('/api/mobile/rides/requested', asyncRoute(requestedRides));
  app.get('/api/mobile/rides/upcoming', asyncRoute(upcomingRide));
  app.get('/api/mobile/rides/requests', asyncRoute(driverRequests));
  app.get(
    '/api/mobile/rides/:id/live',
    asyncRoute((req, res) => liveRide(req, res, serviceSupabase)),
  );
  app.post(
    '/api/mobile/rides/:id/location',
    asyncRoute((req, res) => publishDriverLocation(req, res, serviceSupabase)),
  );
  app.get('/api/mobile/rides/:id/notifications', asyncRoute(rideNotifications));

  app.get('/api/mobile/notifications', asyncRoute(notifications));
  app.patch('/api/mobile/notifications/read', asyncRoute(markNotificationsRead));

  app.post('/api/mobile/rides/:id/request', asyncRoute(requestRide));
  app.post('/api/mobile/rides/match-feedback', asyncRoute(recordMatchFeedback));
  app.post('/api/mobile/requests/:id/respond', asyncRoute(respondRideRequest));
  app.post('/api/mobile/requests/:id/cancel', asyncRoute(cancelRequest));
  app.patch('/api/mobile/requests/:id/pickup', asyncRoute(setRequestPickup));
  app.post('/api/mobile/pickups/:pickupId/confirm', asyncRoute(confirmPickup));
  app.post('/api/mobile/rides/:id/cancel', asyncRoute(cancelRide));
  app.post('/api/mobile/rides/:id/start', asyncRoute(startRide));
  app.post('/api/mobile/rides/:id/complete', asyncRoute(completeRide));
  app.post('/api/mobile/rides/:id/contact', asyncRoute(contact));
  app.post('/api/mobile/rides/:id/no-show-dispute', asyncRoute(openNoShowDispute));
  app.post('/api/mobile/rides/:id/completion-evidence', asyncRoute(recordCompletionEvidence));
}
