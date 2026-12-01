import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { colors, fonts, radius } from '@/lib/theme';

export function QrCard({
  value,
  title,
  caption,
  size = 200,
  compact = false,
}: {
  value: string;
  title: string;
  caption?: string;
  size?: number;
  compact?: boolean;
}) {
  return (
    <View style={[styles.card, compact && styles.cardCompact]} accessible accessibilityLabel={`${title}. QR code à scanner.`}>
      <View style={[styles.qr, compact && styles.qrCompact]}>
        {/* Logo Manora au centre : correction d'erreur maximale (H, ~30 %) pour rester lisible. */}
        <QRCode
          value={value}
          size={size}
          color={colors.ink}
          backgroundColor={colors.white}
          ecl="H"
          logo={require('@/assets/images/manora-icon.png')}
          logoSize={Math.round(size * 0.22)}
          logoMargin={3}
          logoBorderRadius={8}
          logoBackgroundColor={colors.white}
        />
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
        {caption && !compact ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    padding: 18,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  cardCompact: { gap: 12, padding: 8 },
  qrCompact: { padding: 5 },
  titleCompact: { fontSize: 15 },
  qr: { padding: 10, borderRadius: radius.sm, backgroundColor: colors.white },
  copy: { flex: 1, gap: 6 },
  title: { fontFamily: fonts.extrabold, fontSize: 20, color: colors.ink },
  caption: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.muted },
});
