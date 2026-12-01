// Historique des capteurs (src/lib/history.ts) : regroupement par tranches et tracé, transpilés à la volée.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '..', 'src/lib/history.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const lib = {};
new Function('exports', outputText)(lib);

const now = Date.parse('2026-12-01T12:00:00Z');
const at = (minutesAgo) => new Date(now - minutesAgo * 60_000).toISOString();

test('24 h : moyenne des mesures numériques par tranche de 30 min', () => {
  const points = lib.bucketReadings(
    [
      { ts: at(10), value: 20 },
      { ts: at(5), value: 22 },
      { ts: at(70), value: 18 },
    ],
    'numeric',
    '24h',
    now,
  );
  assert.equal(points.length, 2);
  assert.equal(points[0].v, 18);
  assert.equal(points[1].v, 21);
  assert.equal(points[1].count, 2);
  assert.ok(points[0].t < points[1].t, 'tranches dans l’ordre chronologique');
});

test('binaire : une présence brève reste visible dans sa tranche', () => {
  const points = lib.bucketReadings(
    [
      { ts: at(20), value: false },
      { ts: at(19), value: true },
      { ts: at(18), value: false },
    ],
    'binary',
    '24h',
    now,
  );
  assert.equal(points.length, 1);
  assert.equal(points[0].v, 1);
});

test('mesures hors période, illisibles ou énumérées ignorées', () => {
  const readings = [
    { ts: at(25 * 60), value: 10 },
    { ts: 'pas une date', value: 10 },
    { ts: at(5), value: 'abc' },
    { ts: at(5), value: null },
  ];
  assert.deepEqual(lib.bucketReadings(readings, 'numeric', '24h', now), []);
  assert.deepEqual(lib.bucketReadings([{ ts: at(5), value: 'single' }], 'enum', '24h', now), []);
});

test('7 jours : tranches de 3 h', () => {
  const points = lib.bucketReadings(
    [
      { ts: at(6 * 24 * 60), value: 1 },
      { ts: at(6 * 24 * 60 - 30), value: 3 },
      { ts: at(60), value: 5 },
    ],
    'numeric',
    '7d',
    now,
  );
  assert.equal(points.length, 2);
  assert.equal(points[0].v, 2);
  assert.equal(points[1].t - points[0].t > 3 * 3_600_000, true);
});

test('plotValue : binaire en 0/1, numérique tel quel', () => {
  assert.equal(lib.plotValue('binary', 'ON'), 1);
  assert.equal(lib.plotValue('binary', false), 0);
  assert.equal(lib.plotValue('numeric', '21.5'), 21.5);
  assert.equal(lib.plotValue('enum', 'single'), null);
});

test('axe vertical avec marge, valeur constante et binaire', () => {
  assert.deepEqual(lib.valueDomain([{ t: 0, v: 10, count: 1 }, { t: 1, v: 20, count: 1 }], 'numeric'), { min: 9, max: 21 });
  assert.deepEqual(lib.valueDomain([{ t: 0, v: 5, count: 1 }], 'numeric'), { min: 4, max: 6 });
  assert.deepEqual(lib.valueDomain([{ t: 0, v: 1, count: 1 }], 'binary'), { min: 0, max: 1 });
});

test('chemin SVG : droit pour le numérique, en escalier pour le binaire', () => {
  const frame = { width: 100, height: 50, start: 0, end: 10, min: 0, max: 1 };
  const points = [
    { t: 0, v: 0, count: 1 },
    { t: 10, v: 1, count: 1 },
  ];
  assert.equal(lib.linePath(points, frame), 'M0 50L100 0');
  assert.equal(lib.linePath(points, frame, true), 'M0 50H100V0');
  assert.equal(lib.linePath([], frame), '');
});

test('résumé : minimum, maximum, moyenne pondérée', () => {
  const summary = lib.summarize(
    [
      { t: 0, v: 10, count: 1 },
      { t: 1, v: 20, count: 3 },
    ],
    'numeric',
  );
  assert.equal(summary.min, 10);
  assert.equal(summary.max, 20);
  assert.equal(summary.avg, 17.5);
  assert.equal(summary.total, 4);
  assert.equal(lib.summarize([], 'numeric'), null);
});
