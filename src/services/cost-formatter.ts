/**
 * Price formatting utilities for ride cost display
 */

export interface CostDisplayInfo {
  distanceLabel: string;
  costPerKmLabel: string;
  estimatedRevenueLabel: string;
  vehicleInfoLabel: string;
  efficiencyScoreLabel: string;
}

export interface CostDisplayOptions {
  includeDistance: boolean;
  includeVehicleInfo: boolean;
  includeEfficiency: boolean;
  format: 'simple' | 'detailed';
}

const DEFAULT_OPTIONS: CostDisplayOptions = {
  includeDistance: true,
  includeVehicleInfo: true,
  includeEfficiency: false,
  format: 'simple',
};

export function formatCostDisplay(
  distanceMeters: number,
  costPerKm: number | null,
  estimatedRevenue: number | null,
  vehicleMake: string | null,
  _vehicleModel: string | null,
  _vehiclePlate: string | null,
  efficiencyScore: number | null,
  options: Partial<CostDisplayOptions> = {},
): CostDisplayInfo {
  const displayOptions = { ...DEFAULT_OPTIONS, ...options };

  const distanceKm = distanceMeters / 1000;
  const kmLabel = costPerKm ? `₹${costPerKm.toFixed(2)}/km` : 'Free';
  const revenueLabel = estimatedRevenue ? `Estimated: ₹${estimatedRevenue.toFixed(2)}` : '';
  const vehicleLabel = displayOptions.includeVehicleInfo && vehicleMake ? `${vehicleMake}` : '';
  const efficiencyLabel =
    displayOptions.includeEfficiency && efficiencyScore ? `Efficiency: ${efficiencyScore}/10` : '';

  const result: CostDisplayInfo = {
    distanceLabel:
      distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`,
    costPerKmLabel: kmLabel,
    estimatedRevenueLabel: revenueLabel,
    vehicleInfoLabel: vehicleLabel,
    efficiencyScoreLabel: efficiencyLabel,
  };

  if (displayOptions.format === 'detailed') {
    return result;
  }

  return {
    distanceLabel: displayOptions.includeDistance ? result.distanceLabel : '',
    costPerKmLabel: result.costPerKmLabel,
    estimatedRevenueLabel: result.estimatedRevenueLabel,
    vehicleInfoLabel: result.vehicleInfoLabel,
    efficiencyScoreLabel: result.efficiencyScoreLabel,
  };
}

export function formatTotalRideCost(
  distanceKm: number,
  costPerKm: number | null,
): { formattedCost: string; amountInRupees: number } {
  if (!costPerKm) {
    return {
      formattedCost: 'Free ride',
      amountInRupees: 0,
    };
  }

  const totalCost = distanceKm * costPerKm;
  return {
    formattedCost: `₹${totalCost.toFixed(2)}`,
    amountInRupees: totalCost,
  };
}

export function calculateCostPercentage(costPerKm: number | null, standardRate: number): number {
  if (!costPerKm || standardRate === 0) return 100;
  return ((costPerKm - standardRate) / standardRate) * 100;
}

export function getCostStatus(
  costPerKm: number | null,
  standardRate: number,
): 'low' | 'fair' | 'high' {
  const percentage = calculateCostPercentage(costPerKm, standardRate);

  if (percentage < -10) return 'low';
  if (percentage > 20) return 'high';
  return 'fair';
}

export function formatEfficiencyScore(score: number): string {
  const emojis: Record<number, string> = {
    1: '🪨 Very Low',
    2: '🟡 Low',
    3: '🟡 Fair',
    4: '🟢 Good',
    5: '🟢 Good',
    6: '🟢 Good',
    7: '🔵 Very Good',
    8: '🔵 Excellent',
    9: '🟣 Excellent',
    10: '🌟 Outstanding',
  };

  return emojis[score] || `${score}/10`;
}
