import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { batteryStatus, displayedCapabilities, formatCapabilityValue, capabilityLabel, formatRelative } from '@/lib/capabilities';
import type { Device } from '@/lib/device-list';
import { colors, fonts, radius } from '@/lib/theme';

import { CapabilityValue } from './capability-value';

/** Phrase lue par le lecteur d'écran pour un capteur. */
export function describeDevice(device: Device) {
  const values = displayedCapabilities(device.capabilities)
    .map((c) => `${capabilityLabel(c.name)} : ${formatCapabilityValue(c, device.state[c.name])}`)
    .join(', ');
  const where = device.location ? `, ${device.location}` : '';
  return `${device.name}${where}. ${device.online ? 'En ligne' : 'Hors ligne'}. ${values}. Ouvrir le détail.`;
}

/** Carte d'un capteur dans la liste : état en direct, connexion, batterie. */
export function DeviceCard({ device }: { device: Device }) {
  const shown = displayedCapabilities(device.capabilities);
  const battery = batteryStatus(device.battery);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/sensor/[id]', params: { id: device.id } })}
      accessibilityRole="button"
      accessibilityLabel={describeDevice(device)}
      style={({ pressed }) => [styles.card, !device.enabled && styles.disabled, pressed && styles.pressed]}>
      <View style={styles.top}>
        <View style={styles.titleWrap}>
          <Text style={styles.name} numberOfLines={1}>
            {device.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {[device.location, device.enabled ? null : 'Désactivé'].filter(Boolean).join(' · ') || 'Emplacement non précisé'}
          </Text>
        </View>
        <View style={[styles.status, device.online ? styles.statusOn : styles.statusOff]}>
          <View style={[styles.dot, { backgroundColor: device.online ? colors.teal : colors.terracotta }]} />
          <Text style={styles.statusText}>{device.online ? 'En ligne' : 'Hors ligne'}</Text>
        </View>
      </View>

      {shown.length > 0 ? (
        <View style={styles.values}>
          {shown.map((c) => (
            <CapabilityValue key={c.name} capability={c} value={device.state[c.name]} compact />
          ))}
        </View>
      ) : (
        <Text style={styles.meta}>Aucune mesure à afficher pour cet appareil.</Text>
      )}

      <View style={styles.footer}>
        <Text style={[styles.foot, battery.level === 'low' && styles.footAlert]}>
          Batterie : {battery.label}
          {battery.level === 'low' ? ' (à changer)' : ''}
        </Text>
        <Text style={styles.foot}>Vu {formatRelative(device.lastSeenAt)}</Text>
        <Icon name="chevron" size={18} color={colors.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 12, borderRadius: radius.md, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.sand },
  disabled: { opacity: 0.6 },
  pressed: { transform: [{ scale: 0.99 }], opacity: 0.9 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titleWrap: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.extrabold, fontSize: 19, color: colors.ink },
  meta: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  statusOn: { backgroundColor: colors.paper, borderColor: colors.line },
  statusOff: { backgroundColor: colors.terracottaSoft, borderColor: colors.peach },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  values: { gap: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.line },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foot: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  footAlert: { color: colors.terracottaDark, fontFamily: fonts.bold },
});
