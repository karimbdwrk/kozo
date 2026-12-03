import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError } from "@/components/screen";
import { t } from "@/lib/i18n";

import { enrollKozoAuthenticator } from "./kozo-authenticator";
import { useStoredFactor } from "./use-stored-factor";

// Sign-in code for the website, or the offer to get codes in this app
// (for users who set up 2FA with another authenticator app).
export function AuthenticatorCard() {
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
