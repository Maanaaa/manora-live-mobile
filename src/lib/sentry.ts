import * as Sentry from '@sentry/react-native';

import { resolveSentryConfig } from './sentry-config';

let initialized = false;

/** Initialise le SDK Sentry (ciblant GlitchTip) une seule fois au démarrage de l'app. */
export function initSentry(): void {
  if (initialized) return;
  initialized = true;

  const config = resolveSentryConfig();
  Sentry.init({
    dsn: config.dsn,
    environment: config.environment,
    enabled: config.enabled,
    enableLogs: true,
    integrations: [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })],
    tracesSampleRate: config.tracesSampleRate,
    sendDefaultPii: config.sendDefaultPii,
  });
}
