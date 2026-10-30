export type AssistantRideCard = {
  index: number;
  driverName: string;
  pickup: string;
  destination: string;
  departure: string;
  seats: number;
  priceLabel: string;
  status: string;
  match: string;
  ratingLabel: string | null;
  verified: boolean;
  pickupDistanceKm: number | null;
  routeLabel: string | null;
};

export type AssistantLocationRequest = {
  field: 'pickup' | 'destination';
  reason: string;
};

export type AssistantConfirmation = {
  kind: 'booking' | 'cancel' | 'date';
  summary: string;
};

export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  failed?: boolean;
  rides?: AssistantRideCard[];
  locationRequest?: AssistantLocationRequest | null;
  confirmation?: AssistantConfirmation | null;
  booking?: { status: string; summary: string } | null;
};

export type AssistantPlace = {
  role: 'pickup' | 'destination';
  label: string;
  latitude: number;
  longitude: number;
};

export type AssistantLocation = {
  latitude: number;
  longitude: number;
  label: string;
  source: 'device' | 'manual';
  authorized: true;
};

export type AssistantInput = {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  includeRideStatus: boolean;
  timezone?: string;
  sessionGeneration?: number;
  location?: AssistantLocation | null;
  locationIntent?: 'pickup' | 'destination' | null;
  resolvedPlaces?: AssistantPlace[];
};

export type AssistantReply = {
  message: string;
  createdAt: string;
  rides?: AssistantRideCard[];
  locationRequest?: AssistantLocationRequest | null;
  confirmation?: AssistantConfirmation | null;
  booking?: { status: string; summary: string } | null;
};
