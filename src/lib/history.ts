// Historique d'une capacité (`GET /devices/:id/readings?range=24h|7d`) préparé pour un graphique léger.
// Les mesures sont regroupées par tranches (30 min sur 24 h, 3 h sur 7 jours) : la courbe reste lisible
// et rapide à dessiner même avec des milliers de points. Module pur : testé par tests/history.test.cjs.

import type { Capability, CapabilityValue } from './capabilities';

export type HistoryRange = '24h' | '7d';

export type Reading = { ts: string; value: CapabilityValue };

/** Point du graphique : début de la tranche (ms), valeur, nombre de mesures. */
export type ChartPoint = { t: number; v: number; count: number };

export const RANGES: Record<HistoryRange, { label: string; spoken: string; durationMs: number; bucketMs: number }> = {
  '24h': { label: '24 h', spoken: '24 heures', durationMs: 24 * 3_600_000, bucketMs: 30 * 60_000 },
  '7d': { label: '7 jours', spoken: '7 jours', durationMs: 7 * 24 * 3_600_000, bucketMs: 3 * 3_600_000 },
};

/** Valeur tracée : numérique telle quelle, binaire en 0/1, sinon rien. */
export function plotValue(type: Capability['type'], value: CapabilityValue | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (type === 'binary') {
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'number') return value !== 0 ? 1 : 0;
    const v = String(value).trim().toLowerCase();
    if (['on', 'true', '1', 'yes'].includes(v)) return 1;
    if (['off', 'false', '0', 'no'].includes(v)) return 0;
    return null;
  }
  if (type === 'numeric') {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Regroupe les mesures par tranche de temps, sur la période qui se termine à `now`.
 * Numérique : moyenne de la tranche. Binaire : 1 si l'état a été actif dans la tranche
 * (une présence de quelques secondes reste visible). Les tranches sans mesure sont omises.
 */
export function bucketReadings(readings: Reading[], type: Capability['type'], range: HistoryRange, now = Date.now()): ChartPoint[] {
  const { durationMs, bucketMs } = RANGES[range];
  const start = now - durationMs;
  const buckets = new Map<number, { sum: number; max: number; count: number }>();

  for (const reading of readings) {
    const t = new Date(reading.ts).getTime();
    const v = plotValue(type, reading.value);
    if (Number.isNaN(t) || v === null || t < start || t > now) continue;
    const key = start + Math.floor((t - start) / bucketMs) * bucketMs;
    const b = buckets.get(key) ?? { sum: 0, max: -Infinity, count: 0 };
    b.sum += v;
    b.max = Math.max(b.max, v);
    b.count += 1;
    buckets.set(key, b);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([t, b]) => ({ t, v: type === 'binary' ? b.max : b.sum / b.count, count: b.count }));
}

/** Bornes de l'axe vertical, avec une marge ; binaire toujours entre 0 et 1. */
export function valueDomain(points: ChartPoint[], type: Capability['type']): { min: number; max: number } {
  if (type === 'binary' || points.length === 0) return { min: 0, max: 1 };
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    min = Math.min(min, p.v);
    max = Math.max(max, p.v);
  }
  if (min === max) return { min: min - 1, max: max + 1 };
  const pad = (max - min) * 0.1;
  return { min: min - pad, max: max + pad };
}

type Frame = { width: number; height: number; start: number; end: number; min: number; max: number };

/** Coordonnées écran d'un point dans le cadre du graphique (origine en haut à gauche). */
export function toXY(point: ChartPoint, frame: Frame) {
  const x = ((point.t - frame.start) / (frame.end - frame.start || 1)) * frame.width;
  const y = frame.height - ((point.v - frame.min) / (frame.max - frame.min || 1)) * frame.height;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

/** Chemin SVG de la courbe : segments droits (numérique) ou en escalier (binaire). */
export function linePath(points: ChartPoint[], frame: Frame, step = false) {
  let d = '';
  let prev: { x: number; y: number } | null = null;
  for (const point of points) {
    const { x, y } = toXY(point, frame);
    if (!prev) d += `M${x} ${y}`;
    else if (step) d += `H${x}V${y}`;
    else d += `L${x} ${y}`;
    prev = { x, y };
  }
  return d;
}

/** Résumé chiffré de la période (lecteur d'écran et légende) : minimum, maximum, moyenne, part du temps actif. */
export function summarize(points: ChartPoint[], type: Capability['type']) {
  if (points.length === 0) return null;
  const values = points.map((p) => p.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const total = points.reduce((sum, p) => sum + p.count, 0);
  const avg = points.reduce((sum, p) => sum + p.v * p.count, 0) / total;
  const activeShare = type === 'binary' ? points.filter((p) => p.v > 0).length / points.length : null;
  return { min, max, avg, total, activeShare };
}
