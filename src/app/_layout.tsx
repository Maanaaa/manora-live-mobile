import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { UpdateBanner } from '@/components/update-banner';
import { useNotificationRouting } from '@/lib/push';
import { initSentry } from '@/lib/sentry';
import { colors } from '@/lib/theme';

initSentry();
SplashScreen.preventAutoHideAsync();

function RootLayout() {
  useNotificationRouting();
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream2 } }}>
        <Stack.Screen name="kiosk" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen
          name="settings"
          options={{
            headerShown: true,
            title: 'Réglages',
            presentation: 'modal',
            headerStyle: { backgroundColor: colors.cream2 },
            headerTintColor: colors.ink,
          }}
        />
      </Stack>
      <UpdateBanner />
    </>
  );
}

export default Sentry.wrap(RootLayout);
