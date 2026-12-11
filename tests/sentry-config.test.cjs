// Logique pure de configuration GlitchTip / Sentry (src/lib/sentry-config.ts), transpilée à la volée.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '..', 'src/lib/sentry-config.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const lib = {};
new Function('exports', outputText)(lib);
const { DEFAULT_SENTRY_DSN, resolveSentryConfig } = lib;

test('en développement sans variable d’environnement, le suivi est désactivé', () => {
  const cfg = resolveSentryConfig({}, true);
  assert.equal(cfg.dsn, DEFAULT_SENTRY_DSN);
  assert.equal(cfg.environment, 'development');
  assert.equal(cfg.enabled, false);
  assert.equal(cfg.tracesSampleRate, 0.1);
  assert.equal(cfg.sendDefaultPii, false);
});

test('en production sans variable d’environnement, le suivi est actif', () => {
  const cfg = resolveSentryConfig({}, false);
  assert.equal(cfg.dsn, DEFAULT_SENTRY_DSN);
  assert.equal(cfg.environment, 'production');
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.tracesSampleRate, 0.1);
  assert.equal(cfg.sendDefaultPii, false);
});

test('EXPO_PUBLIC_SENTRY_ENVIRONMENT force l’environnement et active le suivi même en dev', () => {
  const cfg = resolveSentryConfig({ EXPO_PUBLIC_SENTRY_ENVIRONMENT: '  preview  ' }, true);
  assert.equal(cfg.environment, 'preview');
  assert.equal(cfg.enabled, true);
});

test('EXPO_PUBLIC_SENTRY_ENVIRONMENT vide retombe sur le comportement par défaut', () => {
  const cfg = resolveSentryConfig({ EXPO_PUBLIC_SENTRY_ENVIRONMENT: '   ' }, true);
  assert.equal(cfg.environment, 'development');
  assert.equal(cfg.enabled, false);
});

test('EXPO_PUBLIC_SENTRY_DSN surcharge le DSN par défaut', () => {
  const cfg = resolveSentryConfig({ EXPO_PUBLIC_SENTRY_DSN: 'https://abc@example.com/1' }, false);
  assert.equal(cfg.dsn, 'https://abc@example.com/1');
});
