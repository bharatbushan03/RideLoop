import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { theme } from '@/constants/theme';
import { LoadingState } from '@/components/ui/LoadingState';
import {
  usePushRegistration,
  useRevokePushOnSignOut,
  useUpcomingRideReminders,
} from '@/hooks/use-notifications';
import { usePilotAccess } from '@/hooks/use-pilot';
import { useAuth } from '@/lib/auth-provider';
import { performanceEvent } from '@/lib/performance';
import type {
  EditRideParams,
  RequestSeatParams,
  RideDraftParams,
  RideSearchResultsParams,
  RideSuccessParams,
} from '@/types/rides';
import type { RateRideParams } from '@/types/ratings';
import type { SafetyCenterParams } from '@/types/safety';

// Import navigators
import { AuthNavigator } from './AuthNavigator';
import type { TabParamList } from './TabNavigator';

function lazyScreen<P extends object>(factory: () => Promise<{ default: ComponentType<P> }>) {
  const startedAt = Date.now();
  const Loaded = lazy(factory);
  let logged = false;
  return function SuspendedScreen(props: P) {
    if (!logged) {
      logged = true;
      // #region agent log
      fetch('http://127.0.0.1:7481/ingest/26053023-63b9-4b60-b9de-cb0303756969',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'a957be'},body:JSON.stringify({sessionId:'a957be',hypothesisId:'B',location:'RootNavigator.tsx:lazyScreen',message:'lazy screen visible',data:{sinceCreateMs:Date.now()-startedAt},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
    }
    return (
      <Suspense fallback={<LoadingState fullScreen message="Opening…" />}>
        <Loaded {...props} />
      </Suspense>
    );
  };
}

const TabNavigator = lazyScreen(async () => ({
  default: (await import('./TabNavigator')).TabNavigator,
}));
const RidePreviewScreen = lazyScreen(() => import('@/app/rides/preview'));
const SearchResultsScreen = lazyScreen(() => import('@/app/rides/search-results'));
const RideSuccessScreen = lazyScreen(() => import('@/app/rides/success'));
const EditRideScreen = lazyScreen(() => import('@/app/rides/edit'));
const RequestSeatScreen = lazyScreen(() => import('@/app/rides/request'));
const RateRideScreen = lazyScreen(() => import('@/app/rides/rate'));
const SafetyCenterScreen = lazyScreen(() => import('@/app/safety'));
const DriverVerificationScreen = lazyScreen(() => import('@/app/driver-verification'));
const PilotAccessScreen = lazyScreen(() => import('@/app/pilot-access'));
const EditProfileScreen = lazyScreen(() => import('@/app/edit-profile'));
const ActiveRideScreen = lazyScreen(() => import('@/app/rides/active'));
const NotificationsScreen = lazyScreen(() => import('@/app/notifications'));

export type RootStackParamList = {
  Auth: undefined;
  Main: NavigatorScreenParams<TabParamList> | undefined;
  PilotAccess: undefined;
  RidePreview: RideDraftParams;
  SearchResults: RideSearchResultsParams;
  RideSuccess: RideSuccessParams;
  EditRide: EditRideParams;
  RequestSeat: RequestSeatParams;
  RateRide: RateRideParams;
  SafetyCenter: SafetyCenterParams;
  DriverVerification: undefined;
  AdminDashboard: undefined;
  EditProfile: undefined;
  ActiveRide: { rideId: string };
  Notifications: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { isLoading, isAuthenticated } = useAuth();
  // Server-validated pilot membership. Fail-closed: while pending, the gate
  // shows a loader and access stays denied.
  const { isPilot, isPending: pilotAccessPending } = usePilotAccess();
  const [pilotWaitExpired, setPilotWaitExpired] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !pilotAccessPending) {
      setPilotWaitExpired(false);
      return undefined;
    }
    const timer = setTimeout(() => setPilotWaitExpired(true), 8000);
    return () => clearTimeout(timer);
  }, [isAuthenticated, pilotAccessPending]);

  // Push lifecycle: register while signed in, nudge server-side reminders,
  // revoke the device token when the user signs out.
  usePushRegistration();
  useUpcomingRideReminders();
  useRevokePushOnSignOut();

  if (isLoading) {
    return <LoadingState fullScreen message="Starting GreenCommute…" />;
  }

  if (isAuthenticated && pilotAccessPending && !pilotWaitExpired) {
    return <LoadingState fullScreen message="Checking pilot access…" />;
  }

  const canAccessPilot = isAuthenticated && isPilot;

  return (
      <NavigationContainer
        onReady={() => performanceEvent('navigation.ready')}
        linking={{
          prefixes: ['greencommute://'],
          config: { screens: { ActiveRide: 'ride/:rideId' } },
        }}
      >
        <Stack.Navigator
          key={isAuthenticated ? 'authenticated' : 'guest'}
          screenOptions={{
            headerShown: false,
            contentStyle: {
              backgroundColor: theme.colors.background.DEFAULT,
            },
          }}
        >
          {!isAuthenticated ? (
            <Stack.Screen name="Auth" component={AuthNavigator} />
          ) : (
            <>
              {canAccessPilot ? (
                <Stack.Screen name="Main" component={TabNavigator} />
              ) : (
                <Stack.Screen name="PilotAccess" component={PilotAccessScreen} />
              )}
              <Stack.Screen
                name="EditProfile"
                component={EditProfileScreen}
                options={{
                  headerShown: true,
                  title: 'Edit profile',
                  headerBackTitle: 'Back',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="ActiveRide"
                component={ActiveRideScreen}
                options={{
                  headerShown: false,
                  gestureEnabled: false,
                }}
              />
              <Stack.Screen
                name="Notifications"
                component={NotificationsScreen}
                options={{
                  headerShown: false,
                }}
              />
              <Stack.Screen
                name="SearchResults"
                component={SearchResultsScreen}
                options={{
                  headerShown: true,
                  title: 'Available rides',
                  headerBackTitle: 'Search',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="RidePreview"
                component={RidePreviewScreen}
                options={{
                  headerShown: true,
                  title: 'Preview ride',
                  headerBackTitle: 'Edit',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="RideSuccess"
                component={RideSuccessScreen}
                options={{
                  headerShown: true,
                  title: 'Ride published',
                  headerBackVisible: false,
                  gestureEnabled: false,
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="EditRide"
                component={EditRideScreen}
                options={{
                  headerShown: true,
                  title: 'Edit ride',
                  headerBackTitle: 'Back',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="RequestSeat"
                component={RequestSeatScreen}
                options={{
                  headerShown: true,
                  title: 'Request a seat',
                  headerBackTitle: 'Back',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="RateRide"
                component={RateRideScreen}
                options={{
                  headerShown: true,
                  title: 'Rate your trip',
                  headerBackTitle: 'Back',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="SafetyCenter"
                component={SafetyCenterScreen}
                options={{
                  headerShown: true,
                  title: 'Safety Center',
                  headerBackTitle: 'Back',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
              <Stack.Screen
                name="DriverVerification"
                component={DriverVerificationScreen}
                options={{
                  headerShown: true,
                  title: 'Offer ride documents',
                  headerBackTitle: 'Back',
                  headerTintColor: theme.colors.primary.DEFAULT,
                  headerStyle: {
                    backgroundColor: theme.colors.surface.containerLowest,
                  },
                  headerTitleStyle: {
                    ...theme.typography.headline.sm,
                  },
                }}
              />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
  );
}
