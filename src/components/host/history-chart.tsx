import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { ApiError, fetchReadings } from '@/lib/api';
import { capabilityLabel, formatCapabilityValue, formatNumber, isChartable, type Capability } from '@/lib/capabilities';
import type { Device } from '@/lib/device-list';
import { bucketReadings, linePath, RANGES, summarize, valueDomain, type ChartPoint, type HistoryRange } from '@/lib/history';
import { useHost } from '@/lib/host-context';
import { colors, fonts, radius } from '@/lib/theme';

const HEIGHT = 180;
const RANGE_KEYS: HistoryRange[] = ['24h', '7d'];

type Load = { status: 'loading' } | { status: 'error'; error: ApiError } | { status: 'ready'; points: ChartPoint[]; end: number };

/** Résultat d'un chargement, rattaché à sa requête : un résultat d'une autre requête vaut « en cours ». */
type Result = { key: string; load: Load };

/**
 * Historique d'une capacité sur 24 h ou 7 jours, tracé en SVG (react-native-svg, déjà embarqué pour les QR) :
 * courbe pour une mesure numérique, escalier pour un état binaire. Pas de bibliothèque de graphiques en plus.
 */
export function HistoryChart({ device }: { device: Device }) {
  const { session, handleError } = useHost();
  const charted = useMemo(() => device.capabilities.filter(isChartable), [device.capabilities]);
  const [capName, setCapName] = useState(charted[0]?.name ?? '');
  const [range, setRange] = useState<HistoryRange>('24h');
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [width, setWidth] = useState(0);
  const capability = charted.find((c) => c.name === capName);
  const capType = capability?.type;
  const key = `${device.id}|${capName}|${range}|${attempt}`;
  const load: Load = result?.key === key ? result.load : { status: 'loading' };

  useEffect(() => {
    if (!capType) return;
    let cancelled = false;
    fetchReadings(device.id, capName, range, session.token).then(
      (readings) => {
        if (cancelled) return;
        const end = Date.now();
        setResult({ key, load: { status: 'ready', points: bucketReadings(readings, capType, range, end), end } });
      },
      (err) => {
        if (cancelled) return;
        handleError(err);
        setResult({ key, load: { status: 'error', error: err instanceof ApiError ? err : new ApiError('Une erreur est survenue.') } });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, device.id, capName, capType, range, session.token, handleError]);

  if (!capability) {
    return (
      <View style={styles.card}>
        <Text style={styles.heading}>Historique</Text>
        <Text style={styles.muted}>Cet appareil n’a pas de mesure à tracer.</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header">
        Historique
      </Text>

      {charted.length > 1 ? (
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Mesure affichée">
          {charted.map((c) => (
            <Chip key={c.name} label={capabilityLabel(c.name)} selected={c.name === capName} onPress={() => setCapName(c.name)} />
          ))}
        </View>
      ) : null}

      <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel="Période">
        {RANGE_KEYS.map((key) => (
          <Pressable
            key={key}
            onPress={() => setRange(key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: range === key }}
            accessibilityLabel={`Sur ${RANGES[key].spoken}`}
            style={[styles.segment, range === key && styles.segmentOn]}>
            <Text style={[styles.segmentText, range === key && styles.segmentTextOn]}>{RANGES[key].label}</Text>
          </Pressable>
        ))}
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {load.status === 'loading' ? (
          <View style={styles.placeholder}>
            <ActivityIndicator color={colors.terracotta} accessibilityLabel="Chargement de l’historique" />
          </View>
        ) : load.status === 'error' ? (
          <View style={styles.placeholder}>
            <Text style={styles.muted} accessibilityRole="alert">
              {load.error.offline ? 'Hors ligne : historique indisponible.' : load.error.message}
            </Text>
            <Button label="Réessayer" variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
          </View>
        ) : load.points.length === 0 ? (
          <View style={styles.placeholder}>
            <Text style={styles.muted}>Aucune mesure sur les {RANGES[range].spoken}.</Text>
          </View>
        ) : width > 0 ? (
          <Plot capability={capability} points={load.points} range={range} end={load.end} width={width} />
        ) : null}
      </View>
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`Historique : ${label}`}
      style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const timeFormat = (range: HistoryRange) =>
  new Intl.DateTimeFormat('fr-FR', range === '24h' ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', day: 'numeric' });

function Plot({ capability, points, range, end, width }: { capability: Capability; points: ChartPoint[]; range: HistoryRange; end: number; width: number }) {
  const binary = capability.type === 'binary';
  const { min, max } = valueDomain(points, capability.type);
  const start = end - RANGES[range].durationMs;
  const frame = { width, height: HEIGHT, start, end, min, max };
  const d = linePath(points, frame, binary);
  const summary = summarize(points, capability.type);
  const fmt = (v: number) => (binary ? formatCapabilityValue(capability, v >= 0.5) : formatCapabilityValue(capability, v));
  const ticks = timeFormat(range);
  const last = points[points.length - 1];

  const spoken = binary
    ? `${capabilityLabel(capability.name)} sur ${RANGES[range].spoken} : ${points.filter((p) => p.v > 0).length} périodes actives sur ${points.length} mesurées. Dernier état : ${fmt(last.v)}.`
    : `${capabilityLabel(capability.name)} sur ${RANGES[range].spoken} : minimum ${fmt(summary!.min)}, maximum ${fmt(summary!.max)}, moyenne ${fmt(summary!.avg)}.`;

  return (
    <View style={styles.plot} accessible accessibilityRole="image" accessibilityLabel={spoken}>
      <View style={styles.axisRow}>
        <Text style={styles.axis}>{binary ? fmt(1) : fmt(max)}</Text>
      </View>
      <Svg width={width} height={HEIGHT}>
        {[0, 0.5, 1].map((r) => (
          <Line key={r} x1={0} x2={width} y1={r * HEIGHT} y2={r * HEIGHT} stroke={colors.line} strokeWidth={1} />
        ))}
        <Path d={d} stroke={colors.terracotta} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
      <View style={styles.axisRow}>
        <Text style={styles.axis}>{binary ? fmt(0) : fmt(min)}</Text>
      </View>
      <View style={styles.axisRow}>
        <Text style={styles.axis}>{ticks.format(start)}</Text>
        <Text style={styles.axis}>{ticks.format(end)}</Text>
      </View>
      {summary && !binary ? (
        <View style={styles.summary}>
          <Stat label="Min." value={fmt(summary.min)} />
          <Stat label="Moy." value={fmt(summary.avg)} />
          <Stat label="Max." value={fmt(summary.max)} />
        </View>
      ) : (
        <Text style={styles.muted}>
          {points.filter((p) => p.v > 0).length} période(s) active(s) sur {points.length} · {formatNumber(summary?.total ?? 0)} mesures
        </Text>
      )}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 14, borderRadius: radius.md, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.sand },
  heading: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.ink },
  muted: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.sand, backgroundColor: colors.paper },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  chipTextOn: { color: colors.white },
  segmented: { flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.cream },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  segmentOn: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.sand },
  segmentText: { fontFamily: fonts.bold, fontSize: 15, color: colors.muted },
  segmentTextOn: { color: colors.ink },
  placeholder: { minHeight: HEIGHT + 40, alignItems: 'center', justifyContent: 'center', gap: 12 },
  plot: { gap: 4 },
  axisRow: { flexDirection: 'row', justifyContent: 'space-between' },
  axis: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  summary: { flexDirection: 'row', gap: 8, marginTop: 8 },
  stat: { flex: 1, padding: 10, borderRadius: radius.sm, backgroundColor: colors.cream2, gap: 2 },
  statLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.muted },
  statValue: { fontFamily: fonts.extrabold, fontSize: 16, color: colors.ink },
});
