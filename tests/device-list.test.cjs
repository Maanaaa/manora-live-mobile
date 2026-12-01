// Liste des capteurs en temps réel (src/lib/device-list.ts), transpilée à la volée avec TypeScript.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '..', 'src/lib/device-list.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const lib = {};
new Function('exports', outputText)(lib);

const device = (id, extra = {}) => ({
  id,
  name: id,
  location: null,
  online: true,
  battery: 80,
  lastSeenAt: '2026-12-01T10:00:00Z',
  capabilities: [],
  state: { occupancy: false },
  ...extra,
});

test('device.reading met à jour l’état et la dernière activité du bon capteur', () => {
  const list = [device('a'), device('b')];
  const next = lib.applyReading(list, { deviceId: 'a', state: { occupancy: true }, ts: '2026-12-01T11:00:00Z' });
  assert.equal(next[0].state.occupancy, true);
  assert.equal(next[0].lastSeenAt, '2026-12-01T11:00:00Z');
  assert.equal(next[1], list[1]);
});

test('une mesure plus ancienne (file du terminal) ne recule pas la dernière activité', () => {
  const next = lib.applyReading([device('a')], { deviceId: 'a', state: { occupancy: true }, ts: '2026-12-01T09:00:00Z' });
  assert.equal(next[0].lastSeenAt, '2026-12-01T10:00:00Z');
});

test('un message pour un capteur inconnu ne change pas la liste', () => {
  const list = [device('a')];
  assert.equal(lib.applyReading(list, { deviceId: 'z', state: {}, ts: '' }), list);
  assert.equal(lib.applyStatus(list, { deviceId: 'z', online: false, battery: null }), list);
});

test('device.status met à jour la connexion et la batterie', () => {
  const next = lib.applyStatus([device('a')], { deviceId: 'a', online: false, battery: 9 });
  assert.equal(next[0].online, false);
  assert.equal(next[0].battery, 9);
});

test('les messages temps réel mal formés sont ignorés', () => {
  assert.equal(lib.parseReading(null), null);
  assert.equal(lib.parseReading({ deviceId: 'a', state: [] }), null);
  assert.deepEqual(lib.parseReading({ deviceId: 'a', state: { x: 1 } }), { deviceId: 'a', state: { x: 1 }, ts: '' });
  assert.equal(lib.parseStatus({ deviceId: 'a', online: 'oui' }), null);
  assert.deepEqual(lib.parseStatus({ deviceId: 'a', online: true }), { deviceId: 'a', online: true, battery: null });
});

test('la réponse d’une commande remplace l’appareil, ou l’ajoute', () => {
  const list = [device('a')];
  const updated = lib.upsertDevice(list, device('a', { state: { state: true } }));
  assert.equal(updated[0].state.state, true);
  assert.equal(lib.upsertDevice(list, device('b')).length, 2);
});

test('ordre stable : par emplacement puis par nom', () => {
  const sorted = lib.sortDevices([
    device('Prise', { location: 'Salle' }),
    device('Détecteur', { location: 'Entrée' }),
    device('Bouton', { location: 'Salle', online: false }),
  ]);
  assert.deepEqual(sorted.map((d) => d.id), ['Détecteur', 'Bouton', 'Prise']);
});
