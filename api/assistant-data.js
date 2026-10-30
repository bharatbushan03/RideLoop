function missingTable(error) {
  return Boolean(
    error &&
      (['PGRST116', 'PGRST205', '42P01'].includes(error.code) ||
        /organization_mobility_config/i.test(error.message ?? '')),
  );
}

async function expect(result) {
  if (result.error) throw result.error;
  return result.data;
}

export function createAssistantData(client) {
  return {
    async pilotAllowed(userId) {
      const { data, error } = await client.rpc('is_user_pilot_allowed', { p_user_id: userId });
      if (error) return false;
      return data === true;
    },
    async organization(organizationId) {
      const organization = await expect(
        await client
          .from('organizations')
          .select('id, name, transport_hub')
          .eq('id', organizationId)
          .maybeSingle(),
      );
      let mobility = null;
      const mobilityResult = await client
        .from('organization_mobility_config')
        .select('timezone, matching_weights, allowed_vehicle_categories, direction_rules')
        .eq('organization_id', organizationId)
        .maybeSingle();
      if (mobilityResult.error && !missingTable(mobilityResult.error)) throw mobilityResult.error;
      if (!mobilityResult.error) mobility = mobilityResult.data;
      return {
        id: organization?.id ?? organizationId,
        name: organization?.name ?? 'Your organization',
        transportHub: organization?.transport_hub ?? null,
        timezone: mobility?.timezone ?? null,
        assistantWeights: mobility?.matching_weights?.assistant ?? null,
        allowedVehicleCategories: mobility?.allowed_vehicle_categories ?? null,
        directionRules: mobility?.direction_rules ?? null,
      };
    },
    async searchRides(params) {
      return expect(
        await client.rpc('search_rides', {
          p_start_lat: params.startLat,
          p_start_lng: params.startLng,
          p_end_lat: params.endLat,
          p_end_lng: params.endLng,
          p_start_radius_km: params.startRadiusKm,
          p_end_radius_km: params.endRadiusKm,
          p_departure_from: params.departureFrom,
          p_departure_to: params.departureTo,
          p_verified_driver_only: false,
          p_sort: 'route',
          p_direction: params.direction ?? null,
          p_organization_filter: true,
        }),
      );
    },
    async drivers(ids) {
      const unique = [...new Set((ids ?? []).filter(Boolean))];
      if (unique.length === 0) return new Map();
      const rows = await expect(
        await client
          .from('public_profiles')
          .select('id, full_name, avatar_url, role_hint, rating_avg, rating_count, identity_verified')
          .in('id', unique),
      );
      return new Map((rows ?? []).filter((row) => row?.id).map((row) => [row.id, row]));
    },
    async loadRide(rideId) {
      return expect(
        await client
          .from('rides')
          .select(
            'id, driver_id, organization_id, status, seats_available, departure_time, start_label, end_label, start_lat, start_lng, end_lat, end_lng, is_free, price_per_km, direction',
          )
          .eq('id', rideId)
          .maybeSingle(),
      );
    },
    async findActiveRequest(userId, rideId) {
      return expect(
        await client
          .from('ride_requests')
          .select('id, ride_id, rider_id, status')
          .eq('rider_id', userId)
          .eq('ride_id', rideId)
          .in('status', ['pending', 'accepted'])
          .maybeSingle(),
      );
    },
    async requestRide(rideId) {
      return expect(await client.rpc('request_ride', { p_ride_id: rideId }));
    },
    async listRequests(userId) {
      const rows = await expect(
        await client
          .from('ride_requests')
          .select('id, status, created_at, ride:rides!inner(id, organization_id, start_label, end_label, departure_time, status)')
          .eq('rider_id', userId)
          .order('created_at', { ascending: false })
          .limit(8),
      );
      return (rows ?? []).filter((row) => row.ride);
    },
    async cancelRequest(requestId) {
      return expect(await client.rpc('cancel_ride_request', { p_request_id: requestId }));
    },
  };
}
