import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet, Text, type ColorValue } from 'react-native';
import { colors } from '@/constants/colors';
import { typography } from '@/constants/typography';

// Import tab screens
import HomeScreen from '@/app/(tabs)/index';
import FindScreen from '@/app/(tabs)/find';
import OfferScreen from '@/app/(tabs)/offer';
import MyRidesScreen from '@/app/(tabs)/my-rides';
import ProfileScreen from '@/app/(tabs)/profile';
import VerificationScreen from '@/app/(tabs)/verification';
import AdminReviewScreen from '@/app/(tabs)/admin-review';
import AccountScreen from '@/app/(tabs)/account';

export type TabParamList = {
  Home: undefined;
  Find: undefined;
  Offer: { reset?: boolean } | undefined;
  MyRides: undefined;
  Profile: undefined;
  Verification: undefined;
  AdminReview: undefined;
  Account: undefined;
};

const Tab = createBottomTabNavigator<TabParamList>();

function TabIcon({ glyph, color }: { glyph: string; color: ColorValue }) {
  return (
    <Text
      style={[styles.icon, { color }]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {glyph}
    </Text>
  );
}

export function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand.primary,
        tabBarInactiveTintColor: colors.text.tertiary,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: styles.tabBar,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home tab',
          tabBarIcon: ({ color }) => <TabIcon glyph="⌂" color={color} />,
        }}
      />
      <Tab.Screen
        name="Find"
        component={FindScreen}
        options={{
          title: 'Find Ride',
          tabBarAccessibilityLabel: 'Find Ride tab',
          tabBarIcon: ({ color }) => <TabIcon glyph="⌕" color={color} />,
        }}
      />
      <Tab.Screen
        name="Offer"
        component={OfferScreen}
        options={{
          title: 'Offer Ride',
          tabBarAccessibilityLabel: 'Offer Ride tab',
          tabBarIcon: ({ color }) => <TabIcon glyph="▷" color={color} />,
        }}
      />
      <Tab.Screen
        name="MyRides"
        component={MyRidesScreen}
        options={{
          title: 'My Rides',
          tabBarAccessibilityLabel: 'My Rides tab',
          tabBarIcon: ({ color }) => <TabIcon glyph="☰" color={color} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Profile tab',
          tabBarIcon: ({ color }) => <TabIcon glyph="☺" color={color} />,
        }}
      />
      <Tab.Screen
        name="Verification"
        component={VerificationScreen}
        options={{
          tabBarButton: () => null,
        }}
      />
      <Tab.Screen
        name="AdminReview"
        component={AdminReviewScreen}
        options={{
          tabBarButton: () => null,
        }}
      />
      <Tab.Screen
        name="Account"
        component={AccountScreen}
        options={{
          tabBarButton: () => null,
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  icon: {
    fontSize: 18,
    fontFamily: typography.fontFamily.sansSemiBold,
  },
  tabLabel: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: 11,
  },
  tabBar: {
    backgroundColor: colors.surface.backgroundElevated,
    borderTopColor: colors.surface.border,
    minHeight: 68,
    paddingTop: 6,
    paddingBottom: 6,
  },
});
