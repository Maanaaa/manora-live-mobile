import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { ApiError, isApiConfigured, loginHost } from "@/lib/api";
import { setHostSession } from "@/lib/settings";
import { colors, fonts, radius } from "@/lib/theme";

/** Espace organisateur : connexion de l'hôte (client qui loue la borne) ou d'un administrateur. */
export default function HostLoginScreen() {
  const params = useLocalSearchParams<{ expired?: string }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    params.expired ? "Votre session a expiré. Reconnectez-vous." : "",
  );
  const passwordRef = useRef<TextInput>(null);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    try {
      await setHostSession(await loginHost(email, password));
      router.replace("/sensors");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Connexion impossible. Réessayez.",
      );
      setBusy(false);
    }
  };

  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/join");

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel="Revenir à l’accueil invité"
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Icon name="back" size={20} color={colors.ink} />
            <Text style={styles.backText}>Accueil</Text>
          </Pressable>

          <Image
            source={require("@/assets/images/manora-logo.png")}
            style={styles.logo}
            contentFit="contain"
            accessibilityLabel="Manora Live"
          />

          <View style={styles.hero}>
            <Text style={styles.eyebrow}>ESPACE ORGANISATEUR</Text>
            <Text style={styles.title} accessibilityRole="header">
              Suivez votre borne
            </Text>
            <Text style={styles.lead}>
              Capteurs en direct, historique et commande de la prise :
              connectez-vous avec le compte fourni par Manora.
            </Text>
          </View>

          {isApiConfigured ? (
            <View style={styles.card}>
              <Text style={styles.label} nativeID="host-email-label">
                E-mail
              </Text>
              <TextInput
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (error) setError("");
                }}
                placeholder="vous@exemple.fr"
                placeholderTextColor={colors.muted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="username"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                editable={!busy}
                style={styles.input}
                accessibilityLabel="Adresse e-mail"
                accessibilityLabelledBy="host-email-label"
              />
              <Text style={styles.label} nativeID="host-password-label">
                Mot de passe
              </Text>
              <View style={styles.inputRow}>
                <TextInput
                  ref={passwordRef}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (error) setError("");
                  }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="go"
                  onSubmitEditing={submit}
                  editable={!busy}
                  style={[styles.input, styles.inputFlex]}
                  accessibilityLabel="Mot de passe"
                  accessibilityLabelledBy="host-password-label"
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  style={styles.eye}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword
                      ? "Masquer le mot de passe"
                      : "Afficher le mot de passe"
                  }
                >
                  <Icon
                    name={showPassword ? "eyeOff" : "eye"}
                    size={22}
                    color={colors.muted}
                  />
                </Pressable>
              </View>
              {error ? (
                <Text
                  style={styles.error}
                  accessibilityLiveRegion="polite"
                  accessibilityRole="alert"
                >
                  {error}
                </Text>
              ) : null}
              <Button
                label={busy ? "Connexion…" : "Se connecter"}
                accessibilityLabel="Se connecter à l’espace organisateur"
                onPress={submit}
                disabled={!canSubmit}
              />
              {busy ? (
                <ActivityIndicator
                  color={colors.terracotta}
                  accessibilityLabel="Connexion en cours"
                />
              ) : null}
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.label}>Serveur non configuré</Text>
              <Text style={styles.help}>
                Le serveur Manora Live n’est pas encore configuré sur cette app
                : impossible de se connecter pour l’instant.
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream2 },
  content: {
    flexGrow: 1,
    padding: 24,
    gap: 24,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    justifyContent: "center",
  },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    minHeight: 44,
  },
  backText: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  pressed: { opacity: 0.7 },
  logo: { width: 160, height: 50 },
  hero: { gap: 10 },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 14,
    letterSpacing: 2.4,
    color: colors.terracotta,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: 34,
    lineHeight: 40,
    color: colors.ink,
  },
  lead: {
    fontFamily: fonts.medium,
    fontSize: 17,
    lineHeight: 26,
    color: colors.muted,
  },
  card: {
    padding: 20,
    gap: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.sand,
  },
  label: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  help: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 23,
    color: colors.muted,
  },
  input: {
    minHeight: 54,
    paddingHorizontal: 16,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.sand,
    backgroundColor: colors.white,
    fontFamily: fonts.medium,
    fontSize: 17,
    color: colors.ink,
  },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  inputFlex: { flex: 1 },
  eye: {
    width: 48,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
  },
  error: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.terracottaDark,
  },
});
