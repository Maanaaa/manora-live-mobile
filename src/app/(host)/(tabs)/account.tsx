import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { HostHeader } from '@/components/host/host-header';
import { API_URL, isApiConfigured } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useHost } from '@/lib/host-context';
import { registerForPush, type PushRegistration } from '@/lib/push';
import { colors, fonts, radius } from '@/lib/theme';

const PUSH_TEXT: Record<PushRegistration, string> = {
  registered: 'Notifications activées : les alertes des règles arriveront sur ce téléphone.',
  denied: 'Notifications refusées. Autorisez-les dans les réglages du téléphone pour recevoir les alertes.',
  unavailable: 'Notifications indisponibles sur cet appareil (simulateur, navigateur ou build sans Firebase).',
};

/** Compte de l'hôte : identité, notifications et déconnexion. */
export default function AccountScreen() {
  const { session, logout } = useHost();
  const [push, setPush] = useState<PushRegistration | null>(null);
  const [checking, setChecking] = useState(false);

  const onLogout = async () => {
    const ok = await confirm('Se déconnecter ?', 'Vous quitterez l’espace organisateur sur ce téléphone.', 'Se déconnecter');
    if (ok) logout();
  };

  const checkPush = async () => {
    setChecking(true);
    setPush(await registerForPush(session.token).catch(() => 'unavailable' as const));
    setChecking(false);
  };

  return (
    <View style={styles.screen}>
      <HostHeader title="Mon compte" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.name}>{session.user.name}</Text>
          <Text style={styles.meta}>{session.user.email}</Text>
          <Text style={styles.role}>{session.user.role === 'admin' ? 'Administrateur' : 'Organisateur'}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label} accessibilityRole="header">
            Alertes des capteurs
          </Text>
          <Text style={styles.meta}>
            Les règles définies par Manora (appui sur le bouton, lumière restée allumée…) envoient une notification sur ce téléphone.
            La toucher ouvre la liste des capteurs.
          </Text>
          {push ? (
            <Text style={[styles.meta, push !== 'registered' && styles.alert]} accessibilityLiveRegion="polite">
              {PUSH_TEXT[push]}
            </Text>
          ) : null}
          <Button
            label={checking ? 'Vérification…' : 'Vérifier les notifications'}
            variant="secondary"
            onPress={checkPush}
            disabled={checking}
          />
        </View>

        <Text style={styles.server}>Serveur : {isApiConfigured ? API_URL : 'non configuré'}</Text>

        <Button label="Se déconnecter" accessibilityLabel="Se déconnecter de l’espace organisateur" onPress={onLogout} />
        <Button
          label="Réglages de l’appareil"
          variant="ghost"
          accessibilityLabel="Ouvrir les réglages"
          onPress={() => router.push('/settings')}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { padding: 20, gap: 8, borderRadius: radius.md, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.sand },
  name: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.ink },
  label: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink },
  meta: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.muted },
  alert: { color: colors.terracottaDark },
  role: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.cream, fontFamily: fonts.bold, fontSize: 13, color: colors.ink, overflow: 'hidden' },
  server: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
});
