import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { StateView } from '@/components/guest/state-view';
import { CapabilityValue } from '@/components/host/capability-value';
import { CommandControl } from '@/components/host/command-control';
import { HistoryChart } from '@/components/host/history-chart';
import { HostHeader } from '@/components/host/host-header';
import { ApiError, fetchDevice } from '@/lib/api';
import { batteryStatus, formatRelative, isReadable, isWritable } from '@/lib/capabilities';
import { useHost } from '@/lib/host-context';
import { colors, fonts, radius } from '@/lib/theme';

/** Fiche d'un capteur : état en direct, commande des capacités en écriture, historique 24 h / 7 jours. */
export default function SensorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { devices, status, session, updateDevice, handleError } = useHost();
  const device = devices.find((d) => d.id === id);
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Fiche ouverte directement (lien, notification) avant que la liste soit chargée : on la demande seule.
  const missing = !device && status !== 'loading';
  const load = useCallback(
    () =>
      fetchDevice(id, session.token).then(
        (d) => {
          updateDevice(d);
          setError(null);
        },
        (err) => {
          handleError(err);
          setError(err instanceof ApiError ? err : new ApiError('Une erreur est survenue.'));
        },
      ),
    [id, session.token, updateDevice, handleError],
  );

  useEffect(() => {
    if (missing && id) load();
  }, [missing, id, load]);

  if (!device) {
    return (
      <View style={styles.screen}>
        <HostHeader title="Capteur" back />
        {error ? (
          <StateView
            icon={error.offline ? 'offline' : 'warning'}
            title={error.status === 404 ? 'Capteur introuvable' : error.offline ? 'Vous êtes hors ligne' : 'Impossible d’afficher ce capteur'}
            message={error.message}
            actionLabel={error.status === 404 ? undefined : 'Réessayer'}
            onAction={() => {
              setError(null);
              load();
            }}
          />
        ) : (
          <StateView loading title="Chargement du capteur…" />
        )}
      </View>
    );
  }

  const readable = device.capabilities.filter(isReadable);
  const writable = device.capabilities.filter(isWritable);
  const battery = batteryStatus(device.battery);

  return (
    <View style={styles.screen}>
      <HostHeader title={device.name} eyebrow={device.location ?? 'Capteur'} back />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load().finally(() => setRefreshing(false));
            }}
            tintColor={colors.terracotta}
            colors={[colors.terracotta]}
          />
        }>
        <View style={styles.card}>
          <View style={styles.statusRow} accessible accessibilityLabel={`${device.online ? 'En ligne' : 'Hors ligne'}, vu ${formatRelative(device.lastSeenAt)}, batterie ${battery.label}`}>
            <View style={[styles.dot, { backgroundColor: device.online ? colors.teal : colors.terracotta }]} />
            <Text style={styles.status}>{device.online ? 'En ligne' : 'Hors ligne'}</Text>
            <Text style={styles.meta}>· vu {formatRelative(device.lastSeenAt)}</Text>
          </View>
          <Text style={[styles.meta, battery.level === 'low' && styles.alert]}>Batterie : {battery.label}</Text>
          {!device.enabled ? <Text style={styles.alert}>Appareil désactivé par Manora.</Text> : null}
        </View>

        {readable.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.heading} accessibilityRole="header">
              État actuel
            </Text>
            {readable.map((c) => (
              <CapabilityValue key={c.name} capability={c} value={device.state[c.name]} />
            ))}
          </View>
        ) : null}

        {writable.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.heading} accessibilityRole="header">
              Commander
            </Text>
            {writable.map((c) => (
              <CommandControl key={c.name} device={device} capability={c} />
            ))}
          </View>
        ) : null}

        <HistoryChart device={device} />

        <Text style={styles.model}>Modèle : {device.model}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: { padding: 18, gap: 8, borderRadius: radius.md, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.sand },
  heading: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.ink, marginBottom: 4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  status: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  meta: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
  alert: { fontFamily: fonts.semibold, fontSize: 15, color: colors.terracottaDark },
  model: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, textAlign: 'center' },
});
