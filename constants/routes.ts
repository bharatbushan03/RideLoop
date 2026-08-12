import type { Href } from 'expo-router';

export const routes = {
  root: '/' as Href,
  welcome: '/(auth)/welcome' as Href,
  signIn: '/(auth)/sign-in' as Href,
  enterOtp: '/(auth)/enter-otp' as Href,
  createProfile: '/(auth)/create-profile' as Href,
  tabs: '/(tabs)' as Href,
  home: '/(tabs)' as Href,
  findRide: '/(tabs)/find' as Href,
  offerRide: '/(tabs)/offer' as Href,
  myRides: '/(tabs)/my-rides' as Href,
  profile: '/(tabs)/profile' as Href,
  /** @deprecated Use routes.profile */
  account: '/(tabs)/profile' as Href,
  verification: '/(tabs)/verification' as Href,
  adminReview: '/(tabs)/admin-review' as Href,
} as const;
