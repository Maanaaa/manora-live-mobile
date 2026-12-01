// Libellés métier des capacités (src/lib/capabilities.ts), transpilés à la volée avec TypeScript.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '..', 'src/lib/capabilities.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const lib = {};
new Function('exports', outputText)(lib);

const cap = (name, type, extra = {}) => ({ name, type, access: 'read', ...extra });

test('vocabulaire métier : « Porte ouverte », jamais « contact : false »', () => {
  assert.equal(lib.formatCapabilityValue(cap('contact', 'binary'), false), 'Porte ouverte');
  assert.equal(lib.formatCapabilityValue(cap('contact', 'binary'), true), 'Porte fermée');
  assert.equal(lib.formatCapabilityValue(cap('occupancy', 'binary'), true), 'Présence détectée');
  assert.equal(lib.formatCapabilityValue(cap('state', 'binary'), 'OFF'), 'Éteinte');
});

test('une capacité inconnue reste lisible sans changer le code', () => {
  assert.equal(lib.capabilityLabel('smoke_detected'), 'Smoke detected');
  assert.equal(lib.formatCapabilityValue(cap('smoke_detected', 'binary'), true), 'Smoke detected : oui');
  assert.equal(lib.formatCapabilityValue(cap('co2', 'numeric', { unit: 'ppm' }), 812), '812 ppm');
  assert.equal(lib.formatCapabilityValue(cap('mode', 'enum'), 'eco_plus'), 'Eco plus');
});

test('valeurs numériques en français, avec unité, et valeur absente', () => {
  const formatted = lib.formatCapabilityValue(cap('temperature', 'numeric', { unit: '°C' }), 21.46);
  assert.match(formatted, /^21,5\s°C$/);
  assert.equal(lib.formatCapabilityValue(cap('temperature', 'numeric', { unit: '°C' }), null), '—');
  assert.equal(lib.formatCapabilityValue(cap('action', 'enum'), 'double'), 'Double appui');
});

test('toBoolean comprend les formes usuelles des capteurs Zigbee', () => {
  assert.equal(lib.toBoolean('ON'), true);
  assert.equal(lib.toBoolean('off'), false);
  assert.equal(lib.toBoolean(0), false);
  assert.equal(lib.toBoolean('peut-être'), null);
  assert.equal(lib.toBoolean(undefined), null);
});

test('le widget dépend du type et de l’unité, jamais du modèle', () => {
  assert.equal(lib.widgetFor(cap('anything', 'binary')), 'binary');
  assert.equal(lib.widgetFor(cap('humidity', 'numeric', { unit: '%' })), 'gauge');
  assert.equal(lib.widgetFor(cap('temperature', 'numeric', { unit: '°C' })), 'number');
  assert.equal(lib.widgetFor(cap('action', 'enum')), 'enum');
});

test('lecture, écriture et capacités affichées sur la carte', () => {
  const plug = cap('state', 'binary', { access: 'readwrite' });
  const writeOnly = cap('identify', 'binary', { access: 'write' });
  assert.equal(lib.isWritable(plug), true);
  assert.equal(lib.isReadable(writeOnly), false);
  assert.equal(lib.isChartable(cap('action', 'enum')), false);
  const shown = lib.displayedCapabilities([plug, writeOnly, cap('battery', 'numeric'), cap('linkquality', 'numeric'), cap('power', 'numeric')]);
  assert.deepEqual(shown.map((c) => c.name), ['state', 'power']);
});

test('libellés des boutons de commande', () => {
  assert.equal(lib.commandLabel('state', true), 'Allumer');
  assert.equal(lib.commandLabel('state', false), 'Éteindre');
  assert.equal(lib.commandLabel('led_indicator', true), 'Activer : led indicator');
});

test('batterie et dernière activité', () => {
  assert.deepEqual(lib.batteryStatus(12), { label: '12 %', level: 'low' });
  assert.deepEqual(lib.batteryStatus(null), { label: 'Secteur ou inconnue', level: 'unknown' });
  const now = Date.parse('2026-12-01T12:00:00Z');
  assert.equal(lib.formatRelative('2026-12-01T11:59:50Z', now), 'à l’instant');
  assert.equal(lib.formatRelative('2026-12-01T11:55:00Z', now), 'il y a 5 min');
  assert.equal(lib.formatRelative('2026-12-01T09:00:00Z', now), 'il y a 3 h');
  assert.equal(lib.formatRelative(null, now), 'jamais');
});
