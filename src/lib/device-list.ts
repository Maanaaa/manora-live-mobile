// Liste des capteurs du mode hôte, tenue à jour par le temps réel (`device.reading`, `device.status`).
// Module pur : testé par tests/device-list.test.cjs.

import type { Capability, CapabilityValue } from './capabilities';

/** Appareil du parc (contrat ADR 0002). */
export type Device = {
  id: string;
  terminalId: string;
  ieee: string;
  model: string;
  name: string;
  location: string | null;
  enabled: boolean;
  online: boolean;
  battery: number | null;
  lastSeenAt: string;
  capabilities: Capability[];
  state: Record<string, CapabilityValue>;
};

export type ReadingMessage = { deviceId: string; state: Record<string, CapabilityValue>; ts: string };
export type StatusMessage = { deviceId: string; online: boolean; battery: number | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Valide un message `device.reading` reçu du WebSocket. */
export function parseReading(data: unknown): ReadingMessage | null {
  if (!isRecord(data) || typeof data.deviceId !== 'string' || !isRecord(data.state)) return null;
  return { deviceId: data.deviceId, state: data.state as ReadingMessage['state'], ts: typeof data.ts === 'string' ? data.ts : '' };
}

/** Valide un message `device.status` reçu du WebSocket. */
export function parseStatus(data: unknown): StatusMessage | null {
  if (!isRecord(data) || typeof data.deviceId !== 'string' || typeof data.online !== 'boolean') return null;
  return { deviceId: data.deviceId, online: data.online, battery: typeof data.battery === 'number' ? data.battery : null };
}

/** Nouvelle mesure : l'état complet remplace l'ancien, la date de dernière activité avance. */
export function applyReading(devices: Device[], reading: ReadingMessage): Device[] {
  let changed = false;
  const next = devices.map((d) => {
    if (d.id !== reading.deviceId) return d;
    changed = true;
    const lastSeenAt = reading.ts && reading.ts > d.lastSeenAt ? reading.ts : d.lastSeenAt;
    return { ...d, state: { ...d.state, ...reading.state }, lastSeenAt };
  });
  return changed ? next : devices;
}

/** Changement de connexion ou de batterie. */
export function applyStatus(devices: Device[], status: StatusMessage): Device[] {
  let changed = false;
  const next = devices.map((d) => {
    if (d.id !== status.deviceId) return d;
    changed = true;
    return { ...d, online: status.online, battery: status.battery };
  });
  return changed ? next : devices;
}

/** Remplace un appareil (réponse d'une commande ou d'un `GET /devices/:id`), ou l'ajoute s'il est nouveau. */
export function upsertDevice(devices: Device[], device: Device): Device[] {
  const index = devices.findIndex((d) => d.id === device.id);
  if (index === -1) return [...devices, device];
  const next = devices.slice();
  next[index] = device;
  return next;
}

/** Ordre d'affichage stable (une carte ne saute pas quand son état change) : par emplacement, puis par nom. */
export function sortDevices(devices: Device[]): Device[] {
  return devices.slice().sort((a, b) => {
    const loc = (a.location ?? '').localeCompare(b.location ?? '', 'fr');
    return loc !== 0 ? loc : a.name.localeCompare(b.name, 'fr');
  });
}
