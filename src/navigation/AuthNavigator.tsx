import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '@/constants/colors';

// Import auth screens
import WelcomeScreen from '@/app/(auth)/welcome';
import SignInScreen from '@/app/(auth)/sign-in';
import EnterOtpScreen from '@/app/(auth)/enter-otp';
import CreateProfileScreen from '@/app/(auth)/create-profile';

import { useAuth } from '@/lib/auth-provider';

export type AuthStackParamList = {
  Welcome: undefined;
  SignIn: { mode?: 'invite' | 'password' } | undefined;
  EnterOtp: { phoneOrEmail: string; method: 'phone' | 'email' };
  CreateProfile: undefined;
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  const { session, isProfileComplete } = useAuth();

  // Decide where to land if the user is already signed in but has no profile
  const initialRoute = session && !isProfileComplete ? 'CreateProfile' : 'Welcome';

  return (
    <Stack.Navigator
      initialRouteName={initialRoute}
      screenOptions={{
        headerShown: true,
        headerBackTitle: 'Back',
        headerTintColor: colors.brand.primary,
        headerTitleStyle: {
          fontFamily: 'Outfit_600SemiBold',
        },
        contentStyle: {
          backgroundColor: colors.surface.background,
        },
      }}
    >
      <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="SignIn" component={SignInScreen} options={{ title: 'Sign in' }} />
      <Stack.Screen name="EnterOtp" component={EnterOtpScreen} options={{ title: 'Enter code' }} />
      <Stack.Screen
        name="CreateProfile"
        component={CreateProfileScreen}
        options={{
          title: 'Create profile',
          headerBackVisible: false,
          gestureEnabled: false,
        }}
      />
    </Stack.Navigator>
  );
}
