import { Tabs } from 'expo-router/tabs';

import { Icon } from '@/components/icon';
import { colors, fonts } from '@/lib/theme';

/** Onglets de l'hôte : capteurs en direct, compte. */
export default function HostTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.cream2 },
        tabBarActiveTintColor: colors.terracotta,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.sand },
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 13 },
      }}>
      <Tabs.Screen
        name="sensors"
        options={{
          title: 'Capteurs',
          tabBarAccessibilityLabel: 'Capteurs en direct',
          tabBarIcon: ({ color }) => <Icon name="sensors" color={color} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Compte',
          tabBarAccessibilityLabel: 'Mon compte',
          tabBarIcon: ({ color }) => <Icon name="account" color={color} />,
        }}
      />
    </Tabs>
  );
}
