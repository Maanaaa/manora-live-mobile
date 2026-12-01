import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { ApiError, sendDeviceCommand } from '@/lib/api';
import {
  capabilityLabel,
  commandLabel,
  enumLabel,
  formatCapabilityValue,
  isReadable,
  toBoolean,
  type Capability,
} from '@/lib/capabilities';
import type { Device } from '@/lib/device-list';
import { useHost } from '@/lib/host-context';
import { colors, fonts, radius } from '@/lib/theme';

type Feedback = { kind: 'ok' | 'error'; text: string } | null;

/**
 * Commande d'une capacité en écriture (ex. la prise connectée). L'interface n'anticipe rien :
 * elle attend la réponse de `POST /devices/:id/commands`, qui renvoie l'état réel confirmé par l'appareil.
 */
export function CommandControl({ device, capability }: { device: Device; capability: Capability }) {
  const { session, updateDevice, handleError } = useHost();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [draft, setDraft] = useState('');
  const label = capabilityLabel(capability.name);
  const current = device.state[capability.name];
  const unavailable = !device.enabled ? 'Cet appareil est désactivé.' : !device.online ? 'Appareil hors ligne : la commande risque d’échouer.' : null;

  const send = async (value: boolean | number | string) => {
    setPending(true);
    setFeedback(null);
    try {
      const updated = await sendDeviceCommand(device.id, capability.name, value, session.token);
      updateDevice(updated);
      const confirmed = updated.state?.[capability.name];
      setFeedback({
        kind: 'ok',
        text: isReadable(capability) ? `Confirmé par l’appareil : ${formatCapabilityValue(capability, confirmed)}` : 'Commande exécutée.',
      });
    } catch (err) {
      handleError(err);
      const message = err instanceof ApiError ? err.message : 'La commande n’a pas pu être envoyée.';
      setFeedback({ kind: 'error', text: message });
    } finally {
      setPending(false);
    }
  };

  let controls;
  if (capability.type === 'binary') {
    const on = toBoolean(current);
    controls =
      on === null || !isReadable(capability) ? (
        <View style={styles.buttons}>
          <Button label={commandLabel(capability.name, true)} onPress={() => send(true)} disabled={pending || !device.enabled} style={styles.flex} />
          <Button
            label={commandLabel(capability.name, false)}
            variant="secondary"
            onPress={() => send(false)}
            disabled={pending || !device.enabled}
            style={styles.flex}
          />
        </View>
      ) : (
        <Button
          label={pending ? 'Envoi…' : commandLabel(capability.name, !on)}
          accessibilityLabel={`${commandLabel(capability.name, !on)} (${device.name}, actuellement ${formatCapabilityValue(capability, on).toLowerCase()})`}
          variant={on ? 'secondary' : 'primary'}
          onPress={() => send(!on)}
          disabled={pending || !device.enabled}
        />
      );
  } else if (capability.type === 'enum') {
    controls = (
      <View style={styles.options}>
        {(capability.values ?? []).map((v) => {
          const selected = String(current) === v;
          return (
            <Pressable
              key={v}
              onPress={() => send(v)}
              disabled={pending || !device.enabled}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: pending || !device.enabled }}
              accessibilityLabel={`${label} : ${enumLabel(v)}`}
              style={[styles.option, selected && styles.optionOn]}>
              <Text style={[styles.optionText, selected && styles.optionTextOn]}>{enumLabel(v)}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  } else {
    const parsed = Number(draft.replace(',', '.'));
    const valid = draft.trim() !== '' && Number.isFinite(parsed);
    controls = (
      <View style={styles.buttons}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={capability.unit ? `Valeur en ${capability.unit}` : 'Valeur'}
          placeholderTextColor={colors.muted}
          keyboardType="decimal-pad"
          style={[styles.input, styles.flex]}
          accessibilityLabel={`Nouvelle valeur : ${label}`}
          editable={!pending}
        />
        <Button label="Envoyer" accessibilityLabel={`Envoyer la valeur : ${label}`} onPress={() => send(parsed)} disabled={!valid || pending || !device.enabled} />
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Icon name="power" size={20} color={colors.terracotta} />
        <Text style={styles.title}>{label}</Text>
        {isReadable(capability) ? <Text style={styles.current}>{formatCapabilityValue(capability, current)}</Text> : null}
      </View>
      {controls}
      {pending ? (
        <View style={styles.pending} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.terracotta} />
          <Text style={styles.note}>En attente de la confirmation de l’appareil…</Text>
        </View>
      ) : feedback ? (
        <Text
          style={[styles.note, feedback.kind === 'error' && styles.error]}
          accessibilityLiveRegion="polite"
          accessibilityRole={feedback.kind === 'error' ? 'alert' : undefined}>
          {feedback.text}
        </Text>
      ) : unavailable ? (
        <Text style={styles.note}>{unavailable}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  current: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.ink },
  buttons: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.sand, backgroundColor: colors.paper },
  optionOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  optionText: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  optionTextOn: { color: colors.white },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.sand,
    backgroundColor: colors.white,
    fontFamily: fonts.medium,
    fontSize: 17,
    color: colors.ink,
  },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  note: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  error: { color: colors.terracottaDark, fontFamily: fonts.semibold },
});
