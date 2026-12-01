import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { ApiError, fetchDevices } from './api';
import { applyReading, applyStatus, parseReading, parseStatus, sortDevices, upsertDevice, type Device } from './device-list';
import { setHostSession, type HostSession } from './settings';
import { useLiveSocket, type LinkState } from './use-live-socket';
import { unregisterPush } from './push';

export type DevicesStatus = 'loading' | 'ready' | 'error';

type HostContextValue = {
  session: HostSession;
  /** État du canal temps réel. */
  live: LinkState;
  devices: Device[];
  status: DevicesStatus;
  error: ApiError | null;
  refreshing: boolean;
  /** Tirer pour rafraîchir : garde la liste affichée si l'appel échoue. */
  refresh: () => void;
  /** Nouvel essai après une erreur de premier chargement. */
  retry: () => void;
  /** Remplace un appareil (réponse d'une commande, fiche rechargée). */
  updateDevice: (device: Device) => void;
  logout: () => Promise<void>;
  /** Jeton refusé (401) : la session est effacée et l'hôte revient à l'écran de connexion. */
  handleError: (err: unknown) => void;
};

const HostContext = createContext<HostContextValue | null>(null);

/**
 * Session de l'hôte : liste des capteurs partagée par tous les écrans, tenue à jour par le WebSocket
 * (`device.reading`, `device.status`) ; après une coupure, la liste est rechargée pour rattraper les mesures manquées.
 */
export function HostProvider({ session, children }: { session: HostSession; children: ReactNode }) {
  const token = session.token;
  const [devices, setDevices] = useState<Device[]>([]);
  const [status, setStatus] = useState<DevicesStatus>('loading');
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const expired = useRef(false);
  const handleError = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401 && !expired.current) {
      expired.current = true;
      setHostSession(null).then(() => router.replace({ pathname: '/host-login', params: { expired: '1' } }));
    }
  }, []);

  type Mode = 'initial' | 'refresh' | 'silent';
  const load = useCallback(
    (mode: Mode) =>
      fetchDevices(token).then(
        (list) => {
          setDevices(sortDevices(list));
          setError(null);
          setStatus('ready');
          setRefreshing(false);
        },
        (err) => {
          handleError(err);
          setRefreshing(false);
          if (mode === 'initial') {
            setError(err instanceof ApiError ? err : new ApiError('Une erreur est survenue.'));
            setStatus('error');
          }
        },
      ),
    [token, handleError],
  );

  useEffect(() => {
    load('initial');
  }, [load]);

  const live = useLiveSocket(token, (message) => {
    if (message.type === 'device.reading') {
      const reading = parseReading(message.data);
      if (reading) setDevices((current) => applyReading(current, reading));
    } else if (message.type === 'device.status') {
      const change = parseStatus(message.data);
      if (change) setDevices((current) => applyStatus(current, change));
    }
  });

  // Après une coupure du temps réel, on rattrape les mesures manquées.
  const wasOffline = useRef(false);
  useEffect(() => {
    if (live === 'offline') wasOffline.current = true;
    if (live === 'online' && wasOffline.current) {
      wasOffline.current = false;
      load('silent');
    }
  }, [live, load]);

  const updateDevice = useCallback((device: Device) => setDevices((current) => sortDevices(upsertDevice(current, device))), []);

  const logout = useCallback(async () => {
    if (session) await unregisterPush(session.token);
    await setHostSession(null);
    router.replace('/');
  }, [session]);

  const value = useMemo<HostContextValue>(
    () => ({
      session,
      live,
      devices,
      status,
      error,
      refreshing,
      refresh: () => {
        setRefreshing(true);
        load('refresh');
      },
      retry: () => {
        setStatus('loading');
        load('initial');
      },
      updateDevice,
      logout,
      handleError,
    }),
    [session, live, devices, status, error, refreshing, load, updateDevice, logout, handleError],
  );

  return <HostContext.Provider value={value}>{children}</HostContext.Provider>;
}

export function useHost() {
  const ctx = useContext(HostContext);
  if (!ctx) throw new Error('useHost doit être utilisé dans le groupe (host).');
  return ctx;
}
