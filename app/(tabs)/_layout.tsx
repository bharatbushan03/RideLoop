import { Redirect, Tabs } from 'expo-router';
import { StyleSheet, Text, type ColorValue } from 'react-native';

import { LoadingState } from '@/components/ui/LoadingState';
import { colors } from '@/constants/colors';
import { routes } from '@/constants/routes';
import { typography } from '@/constants/typography';
import { useAuth } from '@/lib/auth-provider';

function TabLabel({ glyph, color }: { glyph: string; color: ColorValue }) {
  return (
    <Text style={[styles.icon, { color }]} accessibilityElementsHidden importantForAccessibility="no">
      {glyph}
    </Text>
  );
}

export default function TabsLayout() {
  const { isLoading, isAuthenticated, isProfileComplete } = useAuth();

  if (isLoading) {
    return <LoadingState fullScreen message="Loading your account…" />;
  }

  if (!isAuthenticated) {
    return <Redirect href={routes.welcome} />;
  }

  if (!isProfileComplete) {
    return <Redirect href={routes.createProfile} />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand.primary,
        tabBarInactiveTintColor: colors.text.tertiary,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: styles.tabBar,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home tab',
          tabBarIcon: ({ color }) => <TabLabel glyph="⌂" color={color} />,
        }}
      />
      <Tabs.Screen
        name="find"
        options={{
          title: 'Find Ride',
          tabBarAccessibilityLabel: 'Find Ride tab',
          tabBarIcon: ({ color }) => <TabLabel glyph="⌕" color={color} />,
        }}
      />
      <Tabs.Screen
        name="offer"
        options={{
          title: 'Offer Ride',
          tabBarAccessibilityLabel: 'Offer Ride tab',
          tabBarIcon: ({ color }) => <TabLabel glyph="▷" color={color} />,
        }}
      />
      <Tabs.Screen
        name="my-rides"
        options={{
          title: 'My Rides',
          tabBarAccessibilityLabel: 'My Rides tab',
          tabBarIcon: ({ color }) => <TabLabel glyph="☰" color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Profile tab',
          tabBarIcon: ({ color }) => <TabLabel glyph="☺" color={color} />,
        }}
      />
      <Tabs.Screen
        name="verification"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="admin-review"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          href: null,
        }}
      />
    </Tabs>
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
    minHeight: 56,
  },
});
