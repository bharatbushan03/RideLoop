export type GreenImpactSummary = {
  methodologyVersion: string;
  trips: number;
  passengerKm: number;
  vehicleTripsAvoided: number;
  grossFuelSavedLitres: number;
  detourFuelLitres: number;
  netFuelSavedLitres: number;
  grossAvoidedCo2eKg: number;
  detourCo2eKg: number;
  netAvoidedCo2eKg: number;
  estimated: boolean;
  labels: {
    fuel: string;
    co2e: string;
    uncertainty?: string;
  };
};
