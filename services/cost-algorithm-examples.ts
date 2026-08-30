/**
 * Usage examples for the RideCost Algorithm
 *
 * This file demonstrates how to use the cost calculation algorithm
 * in different scenarios throughout the application.
 */

import { calculateDriverRideCost } from '@/services/rides/cost-algorithm';
import {
  formatCostDisplay,
  formatTotalRideCost,
} from '@/services/cost-formatter';
import type { CreateRideInput } from '@/types/rides';
import type { SelectedLocation } from '@/types/location';

/**
 * Example 1: Creating a new ride with automatic cost calculation
 */
async function exampleCreateRideWithCost() {
  const input: CreateRideInput = {
    startLabel: 'Central Station',
    startLat: 40.7128,
    startLng: -74.0060,
    endLabel: 'JFK Airport Terminal 4',
    endLat: 40.6413,
    endLng: -73.7781,
    departureTime: new Date(Date.now() + 3600000).toISOString(),
    seatsAvailable: 2,
    isFree: false,
    pricePerKm: null, // Will be automatically calculated
  };

  const driverId = 'user-uuid-here';

  try {
    const { createRide } = await import('@/services/rides/db');

    const ride = await createRide(driverId, input);

    console.log('Ride created with automatic cost calculation');
    console.log(`Estimated revenue: ₹${ride.estimated_revenue?.toFixed(2)}`);
    console.log(`Cost per km: ₹${ride.cost_per_km?.toFixed(2)}`);
    console.log(`Vehicle: ${ride.vehicle_make}`);
    console.log(`Distance: ${ride.avg_distance_km?.toFixed(1)} km`);
  } catch (error) {
    console.error('Error creating ride:', error);
  }
}

/**
 * Example 2: Calculating cost without creating a ride
 */
async function exampleCalculateCostOnly() {
  const start: SelectedLocation = {
    latitude: 40.7128,
    longitude: -74.0060,
  };

  const end: SelectedLocation = {
    latitude: 40.6413,
    longitude: -73.7781,
  };

  const driverId = 'user-uuid-here';

  try {
    const costResult = await calculateDriverRideCost(
      start,
      end,
      driverId,
      null // distanceKm will be calculated automatically
    );

    console.log('Cost Calculation Result:');
    console.log(`  Distance: ${costResult.distanceLabel}`);
    console.log(`  Vehicle: ${costResult.vehicleMake}`);
    console.log(`  Base Cost: ₹${costResult.baseCostPerKm.toFixed(2)}/km`);
    console.log(`  Average Cost: ₹${costResult.averageDriverCostPerKm.toFixed(2)}/km`);
    console.log(`  Estimated Revenue: ₹${costResult.estimatedDriverRevenue.toFixed(2)}`);
    console.log(`  Efficiency Score: ${costResult.efficiencyScore}/10`);

    return costResult;
  } catch (error) {
    console.error('Error calculating cost:', error);
    return null;
  }
}

/**
 * Example 3: Displaying cost information to drivers
 */
async function exampleDisplayDriverCostInfo() {
  const start: SelectedLocation = {
    latitude: 40.7128,
    longitude: -74.0060,
  };

  const end: SelectedLocation = {
    latitude: 40.6413,
    longitude: -73.7781,
  };

  const driverId = 'user-uuid-here';

  try {
    const costResult = await calculateDriverRideCost(
      start,
      end,
      driverId,
      null
    );

    const options = {
      includeDistance: true,
      includeVehicleInfo: true,
      includeEfficiency: true,
      format: 'detailed',
    };

    const displayInfo = formatCostDisplay(
      costResult.distanceMeters,
      costResult.averageDriverCostPerKm,
      costResult.estimatedDriverRevenue,
      costResult.vehicleMake,
      costResult.vehicleModel,
      costResult.vehiclePlate,
      costResult.efficiencyScore,
      options
    );

    console.log('Driver Cost Display:');
    console.log(`  Route: ${displayInfo.distanceLabel} from ${costResult.startLabel || ''} to ${costResult.endLabel || ''}`);
    console.log(`  ${displayInfo.costPerKmLabel} per km`);
    console.log(`  ${displayInfo.estimatedRevenueLabel}`);
    console.log(`  Vehicle: ${displayInfo.vehicleInfoLabel}`);
    console.log(`  ${displayInfo.efficiencyScoreLabel}`);
  } catch (error) {
    console.error('Error displaying cost info:', error);
  }
}

/**
 * Example 4: Comparing costs across different routes
 */
async function exampleCompareRideCosts() {
  const routes = [
    {
      name: 'Route A',
      start: { latitude: 40.7128, longitude: -74.0060 } as SelectedLocation,
      end: { latitude: 40.6413, longitude: -73.7781 } as SelectedLocation,
    },
    {
      name: 'Route B',
      start: { latitude: 40.7128, longitude: -74.0060 } as SelectedLocation,
      end: { latitude: 40.6565, longitude: -73.7562 } as SelectedLocation,
    },
  ];

  const driverId = 'user-uuid-here';
  const results = [];

  for (const route of routes) {
    const costResult = await calculateDriverRideCost(
      route.start,
      route.end,
      driverId,
      null
    );

    results.push({
      route: route.name,
      distance: costResult.distanceKm,
      costPerKm: costResult.averageDriverCostPerKm,
      estimatedRevenue: costResult.estimatedDriverRevenue,
      efficiency: costResult.efficiencyScore,
    });

    console.log(`\n${route.name}:`);
    console.log(`  Distance: ${costResult.distanceKm.toFixed(1)} km`);
    console.log(`  Cost: ₹${costResult.averageDriverCostPerKm.toFixed(2)}/km`);
    console.log(`  Estimated Revenue: ₹${costResult.estimatedDriverRevenue.toFixed(2)}`);
  }

  return results;
}

/**
 * Example 5: Using precomputed distance
 */
async function exampleWithPrecomputedDistance() {
  const start: SelectedLocation = {
    latitude: 40.7128,
    longitude: -74.0060,
  };

  const end: SelectedLocation = {
    latitude: 40.6413,
    longitude: -73.7781,
  };

  const driverId = 'user-uuid-here';

  const distanceKm = 15.5; // Precomputed or cached

  try {
    const costResult = await calculateDriverRideCost(
      start,
      end,
      driverId,
      distanceKm
    );

    console.log('Cost with precomputed distance:');
    console.log(`Distance: ${costResult.distanceKm.toFixed(1)} km (precomputed)`);
    console.log(`Estimated Revenue: ₹${costResult.estimatedDriverRevenue.toFixed(2)}`);

    return costResult;
  } catch (error) {
    console.error('Error calculating cost:', error);
    return null;
  }
}

/**
 * Example 6: Updating an existing ride with cost recalculation
 */
async function exampleUpdateRideWithCost() {
  const rideId = 'ride-uuid-here';
  const driverId = 'user-uuid-here';
  const updatedInput: Partial<CreateRideInput> = {
    startLabel: 'New Location A',
    startLat: 40.7128,
    startLng: -74.0060,
    endLabel: 'New Location B',
    endLat: 40.6413,
    endLng: -73.7781,
    departureTime: new Date(Date.now() + 3600000).toISOString(),
    seatsAvailable: 3,
  };

  try {
    const { updateRide } = await import('@/services/rides/db');

    const updatedRide = await updateRide(driverId, rideId, updatedInput as CreateRideInput);

    console.log('Ride updated with new cost calculation:');
    console.log(`New Estimated Revenue: ₹${updatedRide.estimated_revenue?.toFixed(2)}`);
    console.log(`New Vehicle Info: ${updatedRide.vehicle_make}`);
    console.log(`New Distance: ${updatedRide.avg_distance_km?.toFixed(1)} km`);

    return updatedRide;
  } catch (error) {
    console.error('Error updating ride:', error);
    return null;
  }
}

/**
 * Example 7: Detecting unusual pricing
 */
async function exampleAnalyzePricing() {
  const driverId = 'user-uuid-here';
  const start: SelectedLocation = {
    latitude: 40.7128,
    longitude: -74.0060,
  };

  const end: SelectedLocation = {
    latitude: 40.6413,
    longitude: -73.7781,
  };

  try {
    const costResult = await calculateDriverRideCost(
      start,
      end,
      driverId,
      null
    );

    const standardRates: Record<string, number> = {
      economy: 6,
      midsize: 7.5,
      suv: 9,
      luxury: 12,
    };

    const vehicleTypes = Object.keys(costResult.vehicleMake?.toLowerCase().split(' ') || []);
    const applicableRate = standardRates[vehicleTypes[0]] || 8;

    const percentageDiff = (
      ((costResult.averageDriverCostPerKm - applicableRate) / applicableRate) * 100
    ).toFixed(1);

    console.log('Pricing Analysis:');
    console.log(`  Standard rate: ₹${applicableRate}/km`);
    console.log(`  Your rate: ₹${costResult.averageDriverCostPerKm.toFixed(2)}/km`);
    console.log(`  Difference: ${percentageDiff}%`);

    if ( parseFloat(percentageDiff) < -20 ) {
      console.warn('⚠️  Rate significantly below standard - may not be competitive');
    }

    if ( parseFloat(percentageDiff) > 50 ) {
      console.warn('⚠️  Rate significantly above standard - may deter riders');
    }

    return {
      standardRate: applicableRate,
      currentRate: costResult.averageDriverCostPerKm,
      percentageDiff: parseFloat(percentageDiff),
    };
  } catch (error) {
    console.error('Error analyzing pricing:', error);
    return null;
  }
}

/**
 * export these functions in a demo service
 */
export const exampleUsage = {
  createRideWithCost: exampleCreateRideWithCost,
  calculateCostOnly: exampleCalculateCostOnly,
  displayDriverCostInfo: exampleDisplayDriverCostInfo,
  compareRideCosts: exampleCompareRideCosts,
  withPrecomputedDistance: exampleWithPrecomputedDistance,
  updateRideWithCost: exampleUpdateRideWithCost,
  analyzePricing: exampleAnalyzePricing,
};;

if (require.main === module) {
  console.log('Ride Cost Algorithm Examples');
  console.log('=============================');
  console.log('\nExample functions available:');
  console.log('  1. createRideWithCost() - Create ride with automatic cost');
  console.log('  2. calculateCostOnly() - Get cost without ride creation');
  console.log('  3. displayDriverCostInfo() - Format cost for display');
  console.log('  4. compareRideCosts() - Compare multiple routes');
  console.log('  5. withPrecomputedDistance() - Use saved distance');
  console.log('  6. updateRideWithCost() - Update existing ride');
  console.log('  7. analyzePricing() - Check pricing competitiveness');
  console.log('\nReplace user-uuid-here with actual driver IDs to run');
}