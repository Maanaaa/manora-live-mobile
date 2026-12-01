import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { StateView } from '@/components/guest/state-view';
import { DeviceCard } from '@/components/host/device-card';
import { HostHeader } from '@/components/host/host-header';
import { isApiConfigured } from '@/lib/api';
import { useHost } from '@/lib/host-context';
import { colors, fonts } from '@/lib/theme';

/** Capteurs de la borne, mis à jour en temps réel sans rafraîchir (WebSocket `device.reading` / `device.status`). */
export default function SensorsScreen() {
  const { devices, status, error, refreshing, refresh, retry, live } = useHost();

  let body;
  if (!isApiConfigured) {
    body = (
      <StateView
        icon="cloud"
        title="Capteurs indisponibles"
        message="Le serveur Manora Live n’est pas encore configuré sur cette app."
      />
    );
  } else if (status === 'loading') {
    body = <StateView loading title="Chargement des capteurs…" />;
  } else if (status === 'error') {
    body = (
      <StateView
        icon={error?.offline ? 'offline' : 'warning'}
        title={error?.offline ? 'Vous êtes hors ligne' : 'Impossible d’afficher les capteurs'}
        message={error?.message}
        actionLabel="Réessayer"
        onAction={retry}
      />
    );
  } else {
    const offline = devices.filter((d) => !d.online).length;
    body = (
      <FlatList
        data={devices}
        keyExtractor={(d) => d.id}
        renderItem={({ item }) => <DeviceCard device={item} />}
        contentContainerStyle={[styles.content, devices.length === 0 && styles.contentEmpty]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.terracotta} colors={[colors.terracotta]} />
        }
        ListHeaderComponent={
          devices.length > 0 ? (
            <View style={styles.summary} accessible accessibilityLiveRegion="polite">
              <Text style={styles.summaryText}>
                {devices.length} appareil{devices.length > 1 ? 's' : ''}
                {offline ? ` · ${offline} hors ligne` : ' · tous en ligne'}
              </Text>
              {live === 'offline' ? (
                <Text style={styles.warning}>Connexion temps réel perdue : les valeurs peuvent dater. Reconnexion…</Text>
              ) : null}
            </View>
          ) : null
        }
        ListEmptyComponent={
          <StateView
            icon="sensors"
            title="Aucun capteur"
            message="Les capteurs de la borne apparaîtront ici dès qu’ils seront appairés au terminal."
            actionLabel="Actualiser"
            onAction={refresh}
          />
        }
      />
    );
  }

  return (
    <View style={styles.screen}>
      <HostHeader title="Capteurs en direct" />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' },
  contentEmpty: { flexGrow: 1 },
  summary: { gap: 4, paddingHorizontal: 4 },
  summaryText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.muted },
  warning: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.terracottaDark },
});
