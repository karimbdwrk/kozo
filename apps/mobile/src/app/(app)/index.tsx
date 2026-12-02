import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError, Screen } from "@/components/screen";
import { enrollKozoAuthenticator } from "@/features/authenticator/kozo-authenticator";
import { useStoredFactor } from "@/features/authenticator/use-stored-factor";
import { useMyCentres } from "@/features/centres/use-my-centres";
import { t } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

// Sign-in code for the website, or the offer to get codes in this app
// (for users who set up 2FA with another authenticator app).
function AuthenticatorCard() {
  const router = useRouter();
  const { state, reload } = useStoredFactor();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (state.status === "loading") return null;
  if (state.factor) {
    return (
      <Button
        label={t("authenticator.home.showCode")}
        variant="ghost"
        onPress={() => router.push("/code")}
      />
    );
  }
  return (
    <View className="border-border gap-3 rounded-lg border p-4">
      <Text className="text-foreground text-base">{t("authenticator.home.offer")}</Text>
      <FormError error={error} />
      <Button
        label={t("authenticator.home.activate")}
        variant="ghost"
        loading={loading}
        onPress={() => {
          setLoading(true);
          setError(null);
          void enrollKozoAuthenticator().then((result) => {
            setLoading(false);
            if (result.ok) reload();
            else setError(result.error);
          });
        }}
      />
    </View>
  );
}

// Placeholder home: schedule, attendance and news come with their modules.
export default function HomeScreen() {
  const router = useRouter();
  const { state, reload } = useMyCentres();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Screen title={t("home.title")}>
      <Button label={t("home.schedule")} onPress={() => router.push("/schedule")} />
      {state.status === "loading" ? (
        <ActivityIndicator accessibilityLabel={t("common.loading")} />
      ) : state.status === "error" ? (
        <View className="gap-3">
          <Text accessibilityRole="alert" className="text-destructive">
            {t("common.genericError")}
          </Text>
          <Button label={t("common.retry")} variant="ghost" onPress={reload} />
        </View>
      ) : state.centres.length === 0 ? (
        <Text className="text-muted-foreground text-base">{t("home.empty")}</Text>
      ) : (
        <View className="gap-2">
          {state.centres.map((centre) => (
            <View key={centre.slug} className="border-border rounded-lg border p-4">
              <Text className="text-foreground text-base">{centre.name}</Text>
            </View>
          ))}
        </View>
      )}
      <AuthenticatorCard />
      <Button
        label={t("common.signOut")}
        variant="ghost"
        loading={signingOut}
        onPress={() => {
          setSigningOut(true);
          void supabase.auth.signOut({ scope: "local" }).finally(() => setSigningOut(false));
        }}
      />
    </Screen>
  );
}
