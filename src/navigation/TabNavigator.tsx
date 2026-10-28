import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useIsFocused } from '@react-navigation/native';
import { useState } from 'react';
import { StyleSheet, Text, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/constants/colors';
import { tabBarItemStyle, tabBarStyle } from '@/constants/tab-bar';
import { typography } from '@/constants/typography';
import { ScrollAwareTabBar } from '@/navigation/ScrollAwareTabBar';
import { tabBarHidden, tabBarHiddenTarget } from '@/navigation/tab-bar-scroll';
import { RideLoopAssistant } from '@/features/assistant/RideLoopAssistant';
import { ASSISTANT_CLEARANCE, AssistantClearanceContext, assistantAvailableOnTab } from '@/features/assistant/assistant-layout';
import { useAuth } from '@/lib/auth-provider';

// Import tab screens
import HomeScreen from '@/app/(tabs)/index';
import FindScreen from '@/app/(tabs)/find';
import OfferScreen from '@/app/(tabs)/offer';
import MyRidesScreen from '@/app/(tabs)/my-rides';
import ProfileScreen from '@/app/(tabs)/profile';
import AccountScreen from '@/app/(tabs)/account';

export type TabParamList = {
  Home: undefined;
  Find: undefined;
  Offer: { reset?: boolean } | undefined;
  MyRides: undefined;
  Profile: undefined;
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
  const focused = useIsFocused();
  const { session, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const [tabHeight, setTabHeight] = useState(56 + insets.bottom);
  return (
    <AssistantClearanceContext.Provider value={ASSISTANT_CLEARANCE}>
    <Tab.Navigator
      tabBar={(props) => (
        <>
          <ScrollAwareTabBar {...props} onHeightChange={setTabHeight} />
          <RideLoopAssistant
            key={`${session?.user.id}:${profile?.organization_id}`}
            visible={focused && assistantAvailableOnTab(props.state.routes[props.state.index]?.name ?? '')}
            tabBarHeight={tabHeight}
          />
        </>
      )}
      screenListeners={{
        focus: () => {
          tabBarHidden.value = 0;
          tabBarHiddenTarget.value = 0;
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand.primary,
        tabBarInactiveTintColor: colors.text.tertiary,
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          fontFamily: typography.fontFamily.sansMedium,
          fontSize: typography.size.xxs,
          marginTop: 1,
        },
        tabBarStyle,
        tabBarItemStyle,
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
          tabBarLabel: 'Find',
          tabBarAccessibilityLabel: 'Find Ride tab',
          tabBarIcon: ({ color }) => <TabIcon glyph="⌕" color={color} />,
        }}
      />
      <Tab.Screen
        name="Offer"
        component={OfferScreen}
        options={{
          title: 'Offer Ride',
          tabBarLabel: 'Offer',
          tabBarAccessibilityLabel: 'Offer Ride tab',
          tabBarIcon: ({ color }) => <TabIcon glyph="▷" color={color} />,
        }}
      />
      <Tab.Screen
        name="MyRides"
        component={MyRidesScreen}
        options={{
          title: 'My Rides',
          tabBarLabel: 'Rides',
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
        name="Account"
        component={AccountScreen}
        options={{
          tabBarButton: () => null,
          tabBarItemStyle: { display: 'none' },
        }}
      />
    </Tab.Navigator>
    </AssistantClearanceContext.Provider>
  );
}

const styles = StyleSheet.create({
  icon: {
    fontSize: 18,
    fontFamily: typography.fontFamily.sansSemiBold,
  },
});
