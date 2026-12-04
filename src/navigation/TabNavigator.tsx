import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useIsFocused } from '@react-navigation/native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeGlyph, ListGlyph, PersonGlyph, PlusGlyph, SearchGlyph } from '@/components/ui/Glyph';
import { colors } from '@/constants/colors';
import { tabBarItemStyle, tabBarStyle } from '@/constants/tab-bar';
import { typography } from '@/constants/typography';
import { ScrollAwareTabBar } from '@/navigation/ScrollAwareTabBar';
import { RideLoopAssistant } from '@/features/assistant/RideLoopAssistant';
import {
  ASSISTANT_CLEARANCE,
  AssistantClearanceContext,
  assistantAvailableOnTab,
} from '@/features/assistant/assistant-layout';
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

function TabIcon({ focused, children }: { focused: boolean; children: ReactNode }) {
  return (
    <View style={[styles.iconWrap, focused && styles.iconWrapActive]} accessibilityElementsHidden>
      {children}
    </View>
  );
}

export function TabNavigator() {
  const navigatorFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const [tabHeight, setTabHeight] = useState(56 + insets.bottom);
  return (
    <AssistantClearanceContext.Provider value={ASSISTANT_CLEARANCE}>
      <Tab.Navigator
        tabBar={(props) => (
          <>
            <ScrollAwareTabBar {...props} onHeightChange={setTabHeight} />
            <RideLoopAssistant
              key={`${session?.user.id}:${profile?.organization_id}`}
              visible={
                navigatorFocused &&
                assistantAvailableOnTab(props.state.routes[props.state.index]?.name ?? '')
              }
              tabBarHeight={tabHeight}
            />
          </>
        )}
        safeAreaInsets={{ bottom: 8 }}
        screenOptions={{
          headerShown: false,
          freezeOnBlur: false,
          tabBarActiveTintColor: colors.brand.primary,
          tabBarInactiveTintColor: colors.text.tertiary,
          tabBarShowLabel: true,
          tabBarLabelStyle: {
            fontFamily: typography.fontFamily.sansSemiBold,
            fontSize: typography.size.xs,
            letterSpacing: 0.1,
            marginTop: 1,
          },
          tabBarStyle: {
            ...tabBarStyle,
            marginBottom: Math.max(insets.bottom, 8),
          },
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
            tabBarIcon: ({ color, focused }) => (
              <TabIcon focused={focused}>
                <HomeGlyph color={String(color)} />
              </TabIcon>
            ),
          }}
        />
        <Tab.Screen
          name="Find"
          component={FindScreen}
          options={{
            title: 'Find Ride',
            tabBarLabel: 'Find',
            tabBarAccessibilityLabel: 'Find Ride tab',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon focused={focused}>
                <SearchGlyph color={String(color)} />
              </TabIcon>
            ),
          }}
        />
        <Tab.Screen
          name="Offer"
          component={OfferScreen}
          options={{
            title: 'Offer Ride',
            tabBarLabel: 'Offer',
            tabBarAccessibilityLabel: 'Offer Ride tab',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon focused={focused}>
                <PlusGlyph color={String(color)} />
              </TabIcon>
            ),
          }}
        />
        <Tab.Screen
          name="MyRides"
          component={MyRidesScreen}
          options={{
            title: 'My Rides',
            tabBarLabel: 'Rides',
            tabBarAccessibilityLabel: 'My Rides tab',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon focused={focused}>
                <ListGlyph color={String(color)} />
              </TabIcon>
            ),
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          options={{
            title: 'Profile',
            tabBarAccessibilityLabel: 'Profile tab',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon focused={focused}>
                <PersonGlyph color={String(color)} />
              </TabIcon>
            ),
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
  iconWrap: {
    width: 36,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.brand.primarySoft,
  },
});
