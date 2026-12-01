// Affichage des capacités des capteurs (contrat ADR 0002), repris de manora-live-backoffice (src/lib/capabilities.js).
// Le widget dépend de `type` et `unit`, jamais du modèle de l'appareil : un capteur inconnu s'affiche sans changer le code.
// Le vocabulaire métier dépend du nom de la capacité, avec un repli générique pour les inconnues.
// Module pur (sans import d'exécution) : testé par tests/capabilities.test.cjs.

export type CapabilityValue = boolean | number | string | null;

export type Capability = {
  name: string;
  type: 'binary' | 'numeric' | 'enum';
  unit?: string;
  values?: string[];
  access: 'read' | 'write' | 'readwrite';
};

export type Widget = 'binary' | 'gauge' | 'number' | 'enum';

const KNOWN: Record<string, { label: string; on?: string; off?: string; command?: { on: string; off: string } }> = {
  occupancy: { label: 'Présence', on: 'Présence détectée', off: 'Aucune présence' },
  presence: { label: 'Présence', on: 'Présence détectée', off: 'Aucune présence' },
  // Zigbee : contact = true quand l'aimant touche, donc porte fermée.
  contact: { label: 'Porte', on: 'Porte fermée', off: 'Porte ouverte' },
  state: { label: 'Alimentation', on: 'Allumée', off: 'Éteinte', command: { on: 'Allumer', off: 'Éteindre' } },
  countdown: { label: 'Décompte', on: 'Décompte lancé', off: 'Prête' },
  water_leak: { label: 'Fuite d’eau', on: 'Fuite détectée', off: 'Pas de fuite' },
  tamper: { label: 'Sabotage', on: 'Boîtier ouvert', off: 'Boîtier fermé' },
  temperature: { label: 'Température' },
  humidity: { label: 'Humidité' },
  battery: { label: 'Batterie' },
  power: { label: 'Puissance' },
  energy: { label: 'Consommation' },
  voltage: { label: 'Tension' },
  current: { label: 'Intensité' },
  illuminance: { label: 'Luminosité' },
  action: { label: 'Action' },
  linkquality: { label: 'Qualité du signal' },
};

const ENUM_VALUES: Record<string, string> = {
  single: 'Appui simple',
  double: 'Double appui',
  triple: 'Triple appui',
  long: 'Appui long',
  hold: 'Appui maintenu',
  release: 'Relâché',
  on: 'Marche',
  off: 'Arrêt',
};

/** Capacités techniques, utiles au diagnostic mais pas au suivi de l'événement. */
const TECHNICAL = new Set(['linkquality', 'battery']);

function humanize(name: string) {
  const text = name.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Libellé lisible d'une capacité. */
export function capabilityLabel(name: string) {
  return KNOWN[name]?.label ?? humanize(name);
}

/** Interprète une valeur binaire (booléen, ON/OFF, 1/0, "true"). */
export function toBoolean(value: CapabilityValue | undefined): boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const v = String(value).trim().toLowerCase();
  if (['on', 'true', '1', 'yes'].includes(v)) return true;
  if (['off', 'false', '0', 'no'].includes(v)) return false;
  return null;
}

/** Libellé métier d'un état binaire : « Porte ouverte », pas « contact : false ». */
export function binaryLabel(name: string, on: boolean) {
  const known = KNOWN[name];
  if (known?.on && known?.off) return on ? known.on : known.off;
  return `${capabilityLabel(name)} : ${on ? 'oui' : 'non'}`;
}

/** Verbe du bouton de commande d'une capacité binaire (« Allumer » / « Éteindre », « Activer » par défaut). */
export function commandLabel(name: string, on: boolean) {
  const known = KNOWN[name]?.command;
  if (known) return on ? known.on : known.off;
  return `${on ? 'Activer' : 'Désactiver'} : ${capabilityLabel(name).toLowerCase()}`;
}

export function enumLabel(value: string) {
  return ENUM_VALUES[value.toLowerCase()] ?? humanize(value);
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(value);
}

/** Valeur lisible d'une capacité, avec son unité. */
export function formatCapabilityValue(capability: Capability, value: CapabilityValue | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  if (capability.type === 'binary') {
    const on = toBoolean(value);
    return on === null ? String(value) : binaryLabel(capability.name, on);
  }
  if (capability.type === 'numeric') {
    const n = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(n)) return String(value);
    return capability.unit ? `${formatNumber(n)} ${capability.unit}` : formatNumber(n);
  }
  return enumLabel(String(value));
}

/** Widget à utiliser, choisi uniquement selon le type et l'unité. */
export function widgetFor(capability: Capability): Widget {
  if (capability.type === 'binary') return 'binary';
  if (capability.type === 'enum') return 'enum';
  return capability.unit === '%' ? 'gauge' : 'number';
}

export function isReadable(capability: Capability) {
  return capability.access === 'read' || capability.access === 'readwrite';
}

export function isWritable(capability: Capability) {
  return capability.access === 'write' || capability.access === 'readwrite';
}

/** Une capacité a un historique graphique si on peut la lire et la tracer (numérique ou binaire). */
export function isChartable(capability: Capability) {
  return isReadable(capability) && capability.type !== 'enum';
}

/** Capacités à montrer sur la carte d'un capteur : lisibles, hors capacités techniques (batterie, signal). */
export function displayedCapabilities(capabilities: Capability[]) {
  return capabilities.filter((c) => isReadable(c) && !TECHNICAL.has(c.name));
}

/** Niveau de batterie : libellé et gravité. */
export function batteryStatus(battery: number | null | undefined): { label: string; level: 'unknown' | 'low' | 'medium' | 'ok' } {
  if (battery === null || battery === undefined) return { label: 'Secteur ou inconnue', level: 'unknown' };
  const pct = Math.max(0, Math.min(100, Math.round(battery)));
  const level = pct <= 15 ? 'low' : pct <= 40 ? 'medium' : 'ok';
  return { label: `${pct} %`, level };
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », puis la date. */
export function formatRelative(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'jamais';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 'jamais';
  const s = Math.round((now - t) / 1000);
  if (s < 45) return 'à l’instant';
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(t);
}
