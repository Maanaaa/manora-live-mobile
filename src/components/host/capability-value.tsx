import { StyleSheet, Text, View } from 'react-native';

import {
  capabilityLabel,
  formatCapabilityValue,
  toBoolean,
  widgetFor,
  type Capability,
  type CapabilityValue as Value,
} from '@/lib/capabilities';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * Dernière valeur d'une capacité, avec un widget choisi selon son type et son unité (jamais selon le modèle) :
 * pastille pour un état binaire, jauge pour un pourcentage, nombre avec unité, étiquette pour une énumération.
 */
export function CapabilityValue({ capability, value, compact }: { capability: Capability; value: Value | undefined; compact?: boolean }) {
  const widget = widgetFor(capability);
  const label = capabilityLabel(capability.name);
  const text = formatCapabilityValue(capability, value);
  const a11y = `${label} : ${text === '—' ? 'aucune mesure' : text}`;

  let content;
  if (widget === 'binary') {
    const on = toBoolean(value);
    content = (
      <View style={[styles.pill, on === null ? styles.pillUnknown : on ? styles.pillOn : styles.pillOff]}>
        <View style={[styles.dot, { backgroundColor: on === null ? colors.sand : on ? colors.terracotta : colors.teal }]} />
        <Text style={[styles.pillText, on && styles.pillTextOn]}>{text}</Text>
      </View>
    );
  } else if (widget === 'gauge') {
    const n = typeof value === 'number' ? value : Number(value);
    const pct = Number.isFinite(n) && value !== null && value !== '' ? Math.max(0, Math.min(100, n)) : null;
    content = (
      <View style={styles.gaugeWrap}>
        <Text style={[styles.value, compact && styles.valueCompact]}>{text}</Text>
        {pct !== null ? (
          <View style={styles.gauge}>
            <View style={[styles.gaugeFill, { width: `${pct}%` }]} />
          </View>
        ) : null}
      </View>
    );
  } else if (widget === 'number') {
    content = <Text style={[styles.value, compact && styles.valueCompact]}>{text}</Text>;
  } else {
    content = (
      <View style={styles.tag}>
        <Text style={styles.tagText}>{text}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.row, compact && styles.rowCompact]} accessible accessibilityLabel={a11y}>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40 },
  rowCompact: { minHeight: 32 },
  label: { flexShrink: 1, fontFamily: fonts.semibold, fontSize: 15, color: colors.muted },
  value: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.ink },
  valueCompact: { fontSize: 18 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  pillOn: { backgroundColor: colors.terracottaSoft, borderColor: colors.peach },
  pillOff: { backgroundColor: colors.paper, borderColor: colors.line },
  pillUnknown: { backgroundColor: colors.paper, borderColor: colors.line },
  pillText: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  pillTextOn: { color: colors.terracottaDark },
  dot: { width: 8, height: 8, borderRadius: 4 },
  gaugeWrap: { alignItems: 'flex-end', gap: 6 },
  gauge: { width: 96, height: 6, borderRadius: 3, backgroundColor: colors.cream, overflow: 'hidden' },
  gaugeFill: { height: 6, borderRadius: 3, backgroundColor: colors.teal },
  tag: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.cream },
  tagText: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
});
