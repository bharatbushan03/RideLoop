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
import type {
  EditRideParams,
  RequestSeatParams,
  RideDraftParams,
  RideSuccessParams,
} from '@/types/rides';
import type { RateRideParams } from '@/types/ratings';
import type { SafetyCenterParams } from '@/types/safety';

// Import navigators
import { AuthNavigator } from './AuthNavigator';
import { TabNavigator } from './TabNavigator';
import type { TabParamList } from './TabNavigator';

// Import offer-a-ride flow screens
import RidePreviewScreen from '@/app/rides/preview';
import RideSuccessScreen from '@/app/rides/success';
import EditRideScreen from '@/app/rides/edit';
import RequestSeatScreen from '@/app/rides/request';
import RateRideScreen from '@/app/rides/rate';
import SafetyCenterScreen from '@/app/safety';
import DriverVerificationScreen from '@/app/driver-verification';
import DriverDocumentsScreen from '@/app/driver-documents';
import AdminDashboardScreen from '@/app/admin';
import PilotAccessScreen from '@/app/pilot-access';
import EditProfileScreen from '@/app/edit-profile';
import ActiveRideScreen from '@/app/rides/active';
import NotificationsScreen from '@/app/notifications';

export type RootStackParamList = {
  Auth: undefined;
  Main: NavigatorScreenParams<TabParamList> | undefined;
  PilotAccess: undefined;
  RidePreview: RideDraftParams;
  RideSuccess: RideSuccessParams;
  EditRide: EditRideParams;
  RequestSeat: RequestSeatParams;
  RateRide: RateRideParams;
  SafetyCenter: SafetyCenterParams;
  DriverVerification: undefined;
  DriverDocuments: undefined;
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

  // Push lifecycle: register while signed in, nudge server-side reminders,
  // revoke the device token when the user signs out.
  usePushRegistration();
  useUpcomingRideReminders();
  useRevokePushOnSignOut();

  if (isLoading) {
    return <LoadingState fullScreen message="Starting GreenCommute…" />;
  }

  if (isAuthenticated && pilotAccessPending) {
    return <LoadingState fullScreen message="Checking pilot access…" />;
  }

  const canAccessPilot = isAuthenticated && isPilot;

  return (
    <NavigationContainer
      linking={{
        prefixes: ['greencommute://'],
        config: { screens: { ActiveRide: 'ride/:rideId' } },
      }}
    >
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: theme.colors.background.DEFAULT,
          },
        }}
      >
        {!isAuthenticated ? (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        ) : canAccessPilot ? (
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
            title: 'Driver verification',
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
          name="DriverDocuments"
          component={DriverDocumentsScreen}
          options={{
            headerShown: true,
            title: 'Driver documents',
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
          name="AdminDashboard"
          component={AdminDashboardScreen}
          options={{
            headerShown: true,
            title: 'Admin dashboard',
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
      </Stack.Navigator>
    </NavigationContainer>
  );
}
