/** DSN GlitchTip par défaut du projet Manora Live (surchargeable via `EXPO_PUBLIC_SENTRY_DSN`). */
export const DEFAULT_SENTRY_DSN = 'https://99bc06505e8f4329a536ce75342c9d58@monitor.theo-manya.fr/20';

export interface SentryConfig {
  dsn: string;
  environment: string;
  enabled: boolean;
  tracesSampleRate: number;
  sendDefaultPii: boolean;
}

/**
 * Calcule la configuration Sentry / GlitchTip à partir des variables d'environnement Expo.
 * Désactivé par défaut en développement (`__DEV__`), sauf si `EXPO_PUBLIC_SENTRY_ENVIRONMENT` est défini.
 */
export function resolveSentryConfig(
  env: Record<string, string | undefined> = process.env,
  isDev: boolean = typeof __DEV__ !== 'undefined' ? __DEV__ : false,
): SentryConfig {
  const customDsn = env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  const customEnv = env.EXPO_PUBLIC_SENTRY_ENVIRONMENT?.trim();
  const environment = customEnv || (isDev ? 'development' : 'production');

  return {
    dsn: customDsn || DEFAULT_SENTRY_DSN,
    environment,
    enabled: Boolean(customEnv) || environment !== 'development',
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
  };
}
