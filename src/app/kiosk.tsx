import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CountdownOverlay } from '@/components/kiosk/countdown-overlay';
import { HandRaiseDetector } from '@/components/kiosk/hand-raise-detector';
import type { HandRaiseStatus } from '@/components/kiosk/hand-raise-detector.types';
import { QrCard } from '@/components/kiosk/qr-card';
import { StatusChip } from '@/components/kiosk/status-chip';
import { ApiError, fetchBoothEvent, isApiConfigured, reportBoothCountdown, uploadBoothPhoto, type UploadedPhoto } from '@/lib/api';
import { flushQueue, pendingCount, queuePhoto } from '@/lib/photo-queue';
import { getBoothKey } from '@/lib/settings';
import { colors, fonts, radius, shadow } from '@/lib/theme';
import { useBoothEvents } from '@/lib/use-booth-events';

type Phase = 'idle' | 'countdown' | 'review' | 'sending' | 'done' | 'error';
type Trigger = 'touch' | 'hand' | 'sensor';

const COUNTDOWN_SECONDS = 3;
// Délais avant retour automatique à l'accueil, pour ne pas bloquer la borne.
const AUTO_RESET_MS: Partial<Record<Phase, number>> = { review: 40000, done: 45000, error: 60000 };
const GALLERY_URL = process.env.EXPO_PUBLIC_GALLERY_URL ?? '';

export default function KioskScreen() {
  useKeepAwake();
  const { width, height } = useWindowDimensions();
  const landscape = width >= height;
  // Téléphone (en paysage, la hauteur est petite) : mise en page compacte.
  const compact = Math.min(width, height) < 600;
  const insets = useSafeAreaInsets();

  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);

  const [boothKey, setBoothKeyState] = useState<string | null>(null);
  const [galleryUrl, setGalleryUrl] = useState(GALLERY_URL);
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(COUNTDOWN_SECONDS);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<UploadedPhoto | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);
  const [pending, setPending] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [flash] = useState(() => new Animated.Value(0));
  const [handStatus, setHandStatus] = useState<HandRaiseStatus>('loading');
  const [trigger, setTrigger] = useState<Trigger>('touch');

  // Borne en paysage, plein écran.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => {
      ScreenOrientation.unlockAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    getBoothKey().then(setBoothKeyState);
  }, []);

  // QR de la galerie en direct : l'API donne l'adresse de la galerie de l'événement en cours.
  useEffect(() => {
    if (!boothKey || !isApiConfigured) return;
    let cancelled = false;
    const load = () =>
      fetchBoothEvent(boothKey)
        .then((event) => !cancelled && setGalleryUrl(event.galleryUrl))
        .catch(() => {});
    load();
    const timer = setInterval(load, 5 * 60 * 1000); // si l'organisateur change d'événement
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [boothKey]);

  const reset = useCallback(() => {
    setPhase('idle');
    setPhotoUri(null);
    setUploaded(null);
    setSavedOffline(false);
    setErrorMessage('');
    setCount(COUNTDOWN_SECONDS);
  }, []);

  const start = useCallback(
    (by: Trigger = 'touch') => {
      if (!cameraReady) return;
      setTrigger(by);
      setCount(COUNTDOWN_SECONDS);
      setPhase('countdown');
      // Décompte lancé sur place : on prévient l'API pour que ses règles réagissent (lumière).
      // Pas pour un décompte venu d'une règle (« sensor ») : il a déjà ses actions, et on éviterait une boucle.
      if (by !== 'sensor' && boothKey && isApiConfigured) reportBoothCountdown(boothKey).catch(() => {});
    },
    [cameraReady, boothKey],
  );

  // Événements temps réel : une règle (appui sur le bouton Zigbee) lance la photo.
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  const link = useBoothEvents(boothKey, (event) => {
    if (event.type === 'booth.countdown' && phaseRef.current === 'idle') start('sensor');
  });

  // Photos gardées hors ligne : envoyées au retour du réseau, puis toutes les 30 s.
  useEffect(() => {
    if (!boothKey || !isApiConfigured) return;
    const flush = () =>
      flushQueue(boothKey)
        .catch(() => 0)
        .finally(() => setPending(pendingCount()));
    flush();
    const timer = setInterval(flush, 30 * 1000);
    return () => clearInterval(timer);
  }, [boothKey, link]);

  const capture = useCallback(async () => {
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start();
    try {
      const picture = await cameraRef.current?.takePictureAsync({ quality: 0.85, imageType: 'jpg', shutterSound: false });
      if (!picture?.uri) throw new Error('no picture');
      setPhotoUri(picture.uri);
      setPhase('review');
    } catch {
      setErrorMessage("La photo n'a pas pu être prise. Réessayez dans un instant.");
      setPhase('error');
    }
  }, [flash]);

  // Décompte : une seconde par chiffre, puis déclenchement.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      capture();
      return;
    }
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, count, capture]);

  // Retour automatique à l'accueil.
  useEffect(() => {
    const delay = AUTO_RESET_MS[phase];
    if (!delay) return;
    const t = setTimeout(reset, delay);
    return () => clearTimeout(t);
  }, [phase, reset]);

  const send = useCallback(async () => {
    if (!photoUri) return;
    if (!isApiConfigured || !boothKey) {
      setPhase('done'); // mode démo : rien à envoyer
      return;
    }
    setPhase('sending');
    try {
      setUploaded(await uploadBoothPhoto(photoUri, boothKey));
      setPhase('done');
    } catch (err) {
      // Pas de réseau : la photo reste sur la borne et partira au retour du réseau.
      if (err instanceof ApiError && err.offline) {
        try {
          queuePhoto(photoUri);
          setPending(pendingCount());
          setSavedOffline(true);
          setPhase('done');
          return;
        } catch {}
      }
      setErrorMessage(err instanceof Error ? err.message : "L'envoi a échoué.");
      setPhase('error');
    }
  }, [photoUri, boothKey]);

  const showPhoto = photoUri && phase !== 'idle' && phase !== 'countdown';

  return (
    <View
      style={[
        styles.screen,
        {
          paddingLeft: Math.max(insets.left, compact ? 12 : 32),
          paddingRight: Math.max(insets.right, compact ? 12 : 32),
          paddingTop: Math.max(insets.top, compact ? 8 : 20),
          paddingBottom: Math.max(insets.bottom, compact ? 8 : 28),
        },
      ]}>
      <StatusBar hidden />

      <View style={[styles.header, compact && styles.headerCompact]}>
        <Pressable
          onLongPress={() => router.push('/settings')}
          delayLongPress={1500}
          accessibilityRole="button"
          accessibilityLabel="Manora. Appui long pour ouvrir les réglages."
          hitSlop={12}>
          <Image source={require('@/assets/images/manora-logo.png')} style={compact ? styles.logoCompact : styles.logo} contentFit="contain" />
        </Pressable>
        <View style={styles.headerRight}>
          {pending > 0 ? (
            <Text style={styles.pending}>
              {pending} photo{pending > 1 ? 's' : ''} en attente d’envoi
            </Text>
          ) : null}
          <StatusChip state={link} />
        </View>
      </View>

      <View style={[styles.body, compact && styles.bodyCompact, !landscape && styles.bodyPortrait]}>
        {/* Aperçu caméra : les invités se voient en direct. */}
        <View style={[styles.stage, landscape ? styles.stageLandscape : styles.stagePortrait]}>
          {permission?.granted ? (
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing="front"
              mirror
              animateShutter={false}
              onCameraReady={() => setCameraReady(true)}
              onMountError={() => {
                setErrorMessage('La caméra ne répond pas.');
                setPhase('error');
              }}
            />
          ) : (
            <PermissionPanel loading={!permission} canAsk={permission?.canAskAgain ?? true} onAsk={requestPermission} />
          )}

          {showPhoto ? <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {phase === 'countdown' && count > 0 ? <CountdownOverlay value={count} /> : null}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} />

          {permission?.granted ? (
            <HandRaiseDetector
              enabled={phase === 'idle'}
              cameraRef={cameraRef}
              cameraReady={cameraReady}
              onRaise={() => {
                if (phaseRef.current === 'idle') start('hand');
              }}
              onStatus={setHandStatus}
            />
          ) : null}

          {phase === 'idle' && permission?.granted ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => start()}
              accessibilityRole="button"
              accessibilityLabel="Toucher l'écran pour prendre une photo"
            />
          ) : null}
        </View>

        <ScrollView
          style={landscape ? styles.asideLandscape : styles.asidePortrait}
          contentContainerStyle={[styles.aside, compact && styles.asideCompact]}
          showsVerticalScrollIndicator={false}>
          <Aside
            compact={compact}
            phase={phase}
            count={count}
            trigger={trigger}
            handReady={handStatus === 'ready'}
            cameraReady={cameraReady && !!permission?.granted}
            uploaded={uploaded}
            savedOffline={savedOffline}
            pending={pending}
            galleryUrl={galleryUrl}
            errorMessage={errorMessage}
            onStart={() => start()}
            onRetake={() => {
              setPhotoUri(null);
              start();
            }}
            onKeep={send}
            onRetry={photoUri ? send : reset}
            onFinish={reset}
          />
        </ScrollView>
      </View>
    </View>
  );
}

function Aside(props: {
  compact: boolean;
  phase: Phase;
  count: number;
  trigger: Trigger;
  handReady: boolean;
  cameraReady: boolean;
  uploaded: UploadedPhoto | null;
  savedOffline: boolean;
  pending: number;
  galleryUrl: string;
  errorMessage: string;
  onStart: () => void;
  onRetake: () => void;
  onKeep: () => void;
  onRetry: () => void;
  onFinish: () => void;
}) {
  const { phase, compact } = props;
  const t = compact ? compactText : styles;
  const btn = compact ? 'md' : 'lg';

  if (phase === 'countdown') {
    return (
      <>
        <Text style={t.eyebrow}>{props.trigger === 'hand' ? 'MAIN LEVÉE, C’EST PARTI' : 'SOURIEZ'}</Text>
        <Text style={t.title}>Regardez l’objectif…</Text>
        <Text style={t.lead}>Photo dans {props.count} seconde{props.count > 1 ? 's' : ''}.</Text>
      </>
    );
  }

  if (phase === 'review') {
    return (
      <>
        <Text style={t.eyebrow}>APERÇU</Text>
        <Text style={t.title}>Elle vous plaît ?</Text>
        <Text style={t.lead}>Gardez-la pour la récupérer sur votre téléphone, ou recommencez.</Text>
        <View style={[styles.actions, compact && styles.actionsCompact]}>
          <Button label="Je la garde" size={btn} onPress={props.onKeep} />
          <Button label="Recommencer" variant="secondary" onPress={props.onRetake} />
        </View>
      </>
    );
  }

  if (phase === 'sending') {
    return (
      <>
        <ActivityIndicator size="large" color={colors.terracotta} style={styles.spinner} />
        <Text style={t.title}>Envoi de votre photo…</Text>
        <Text style={t.lead}>Quelques secondes et elle arrive dans la galerie.</Text>
      </>
    );
  }

  if (phase === 'done') {
    return (
      <>
        <Text style={t.eyebrow}>C’EST DANS LA BOÎTE</Text>
        <Text style={t.title}>Merci !</Text>
        {props.uploaded ? (
          <QrCard
            value={props.uploaded.pageUrl ?? props.uploaded.url}
            title="Récupérez votre photo"
            caption="Scannez avec l'appareil photo de votre téléphone."
            size={compact ? 96 : 170}
            compact={compact}
          />
        ) : props.savedOffline ? (
          <Text style={t.lead}>
            Pas de réseau pour l’instant : votre photo est gardée sur la borne et arrivera dans la galerie dès le retour de
            la connexion.
          </Text>
        ) : (
          <Text style={t.lead}>Mode démo : la photo n’a pas été envoyée.</Text>
        )}
        <View style={[styles.actions, compact && styles.actionsCompact]}>
          <Button label="Nouvelle photo" size={btn} onPress={props.onFinish} />
        </View>
        <Text style={t.hint}>La borne revient à l’accueil toute seule.</Text>
      </>
    );
  }

  if (phase === 'error') {
    return (
      <>
        <Text style={[t.eyebrow, { color: colors.terracotta }]}>OUPS</Text>
        <Text style={t.title}>Un petit souci</Text>
        <Text style={t.lead}>{props.errorMessage}</Text>
        <View style={[styles.actions, compact && styles.actionsCompact]}>
          <Button label="Réessayer" size={btn} onPress={props.onRetry} />
          <Button label="Revenir à l'accueil" variant="secondary" onPress={props.onFinish} />
        </View>
      </>
    );
  }

  return (
    <>
      <Text style={t.eyebrow}>PHOTOBOOTH</Text>
      <Text style={t.title}>Prenez la pose !</Text>
      <Text style={t.lead}>
        {props.handReady
          ? 'Levez la main ou touchez l’écran : 3 secondes pour vous placer, puis souriez.'
          : 'Touchez l’écran : 3 secondes pour vous placer, puis souriez.'}
      </Text>
      <View style={[styles.actions, compact && styles.actionsCompact]}>
        <Button
          label={props.cameraReady ? 'Prendre ma photo' : 'Démarrage de la caméra…'}
          size={btn}
          disabled={!props.cameraReady}
          onPress={props.onStart}
        />
      </View>
      {props.galleryUrl ? (
        <QrCard
          value={props.galleryUrl}
          title="La galerie en direct"
          caption="Scannez pour voir toutes les photos de la soirée et ajouter les vôtres."
          size={compact ? 80 : 130}
          compact={compact}
        />
      ) : null}
    </>
  );
}

function PermissionPanel({ loading, canAsk, onAsk }: { loading: boolean; canAsk: boolean; onAsk: () => void }) {
  if (loading) {
    return (
      <View style={styles.permission}>
        <ActivityIndicator color={colors.terracotta} />
      </View>
    );
  }
  return (
    <View style={styles.permission}>
      <Text style={styles.permissionTitle}>La borne a besoin de la caméra</Text>
      <Text style={styles.lead}>
        {canAsk
          ? 'Autorisez la caméra pour que les invités puissent se voir et prendre leur photo.'
          : "Autorisez la caméra dans les réglages de la tablette, puis revenez sur l'app."}
      </Text>
      {canAsk ? <Button label="Autoriser la caméra" onPress={onAsk} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream2, paddingHorizontal: 32, paddingTop: 20, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  headerCompact: { marginBottom: 8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pending: { fontFamily: fonts.semibold, fontSize: 14, color: colors.terracotta },
  logoCompact: { width: 110, height: 34 },
  logo: { width: 180, height: 56 },
  body: { flex: 1, flexDirection: 'row', gap: 32 },
  bodyCompact: { gap: 14 },
  bodyPortrait: { flexDirection: 'column', gap: 20 },
  stage: {
    overflow: 'hidden',
    borderRadius: radius.xl,
    backgroundColor: colors.ink,
    borderWidth: 1,
    borderColor: colors.sand,
    ...shadow,
  },
  stageLandscape: { flex: 1.25 },
  stagePortrait: { flex: 1 },
  flash: { backgroundColor: colors.white },
  aside: { flexGrow: 1, justifyContent: 'center', gap: 18 },
  asideCompact: { gap: 8, paddingVertical: 4 },
  asideLandscape: { flex: 0.85, paddingRight: 8 },
  asidePortrait: { flex: 0, paddingBottom: 8 },
  eyebrow: { fontFamily: fonts.bold, fontSize: 14, letterSpacing: 2.4, color: colors.terracotta },
  title: { fontFamily: fonts.extrabold, fontSize: 48, lineHeight: 54, color: colors.ink },
  lead: { fontFamily: fonts.medium, fontSize: 20, lineHeight: 30, color: colors.muted, maxWidth: 520 },
  hint: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
  actions: { gap: 12, marginTop: 6 },
  actionsCompact: { gap: 8, marginTop: 2 },
  spinner: { alignSelf: 'flex-start' },
  permission: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 40, backgroundColor: colors.cream },
  permissionTitle: { fontFamily: fonts.extrabold, fontSize: 28, color: colors.ink, textAlign: 'center' },
});

// Textes réduits pour un téléphone en paysage.
const compactText = StyleSheet.create({
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.6, color: colors.terracotta },
  title: { fontFamily: fonts.extrabold, fontSize: 24, lineHeight: 28, color: colors.ink },
  lead: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19, color: colors.muted },
  hint: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
});
