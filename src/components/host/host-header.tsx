import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiveBadge } from '@/components/guest/live-badge';
import { Icon } from '@/components/icon';
import { useHost } from '@/lib/host-context';
import { colors, fonts } from '@/lib/theme';

/** En-tête du mode hôte : espace organisateur, état du direct, titre et retour éventuel. */
export function HostHeader({ title, eyebrow = 'Espace organisateur', back }: { title: string; eyebrow?: string; back?: boolean }) {
  const { top } = useSafeAreaInsets();
  const { live } = useHost();

  return (
    <View style={[styles.header, { paddingTop: top + 12 }]}>
      <View style={styles.row}>
        {back ? (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/sensors'))}
            accessibilityRole="button"
            accessibilityLabel="Revenir à la liste des capteurs"
            hitSlop={6}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Icon name="back" size={20} color={colors.ink} />
          </Pressable>
        ) : null}
        <Text style={styles.eyebrow} numberOfLines={1}>
          {eyebrow}
        </Text>
        <LiveBadge state={live} subject="Capteurs" />
      </View>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 12, gap: 6, backgroundColor: colors.cream2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  eyebrow: { flex: 1, fontFamily: fonts.bold, fontSize: 14, letterSpacing: 1.2, color: colors.terracotta, textTransform: 'uppercase' },
  title: { fontFamily: fonts.extrabold, fontSize: 30, lineHeight: 36, color: colors.ink },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  pressed: { transform: [{ scale: 0.95 }], opacity: 0.85 },
});
