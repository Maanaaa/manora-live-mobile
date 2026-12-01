import { Redirect, router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ApiError, fetchMe } from '@/lib/api';
import { HostProvider } from '@/lib/host-context';
import { registerForPush } from '@/lib/push';
import { getHostSession, setHostSession, type HostSession } from '@/lib/settings';
import { colors } from '@/lib/theme';

/** Mode hôte : il faut être connecté (jeton JWT host ou admin dans expo-secure-store). */
export default function HostLayout() {
  const [session, setSession] = useState<HostSession | null | undefined>(undefined);

  useEffect(() => {
    getHostSession().then(setSession);
  }, []);

  const authToken = session?.token;
  useEffect(() => {
    if (!authToken) return;
    // Session expirée ou compte supprimé : retour à la connexion. Hors ligne, on garde la session.
    fetchMe(authToken).catch((err) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setHostSession(null).then(() => router.replace({ pathname: '/host-login', params: { expired: '1' } }));
      }
    });
    // Alertes des règles (action « notifier ») : l'API ne les envoie qu'aux jetons push des hôtes et administrateurs.
    registerForPush(authToken).catch(() => {});
  }, [authToken]);

  if (session === undefined) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream2 }}>
        <ActivityIndicator color={colors.terracotta} accessibilityLabel="Chargement" />
      </View>
    );
  }

  if (!session) return <Redirect href="/host-login" />;

  return (
    <HostProvider session={session}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream2 } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="sensor/[id]" />
      </Stack>
    </HostProvider>
  );
}
