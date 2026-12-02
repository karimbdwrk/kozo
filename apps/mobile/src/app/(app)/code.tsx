import { totpCode, totpSecondsLeft } from "@kozo/shared";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Screen } from "@/components/screen";
import { useStoredFactor } from "@/features/authenticator/use-stored-factor";
import { t } from "@/lib/i18n";

// The 6-digit code to type on the website, refreshed every 30 seconds.
export default function SignInCodeScreen() {
  const router = useRouter();
  const { state } = useStoredFactor();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const back = (
    <Button
      label={t("authenticator.code.back")}
      variant="ghost"
      // The screen can be the first of the stack (opened directly, or after
      // the auth state refreshed the navigator): go home instead.
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
    />
  );

  if (state.status === "loading") {
    return (
      <Screen title={t("authenticator.code.title")}>
        <ActivityIndicator accessibilityLabel={t("common.loading")} />
      </Screen>
    );
  }
  if (!state.factor) {
    return (
      <Screen title={t("authenticator.code.title")}>
        <Text className="text-muted-foreground text-base">{t("authenticator.code.none")}</Text>
        {back}
      </Screen>
    );
  }

  const code = totpCode(state.factor.secret, now);
  const secondsLeft = totpSecondsLeft(now);

  return (
    <Screen title={t("authenticator.code.title")} description={t("authenticator.code.description")}>
      <View className="border-border items-center gap-2 rounded-lg border p-6">
        <Text
          selectable
          accessibilityLabel={code.split("").join(" ")}
          className="text-foreground font-mono text-5xl font-semibold tracking-widest"
        >
          {`${code.slice(0, 3)} ${code.slice(3)}`}
        </Text>
        <Text className="text-muted-foreground text-sm">
          {t("authenticator.code.expires").replace("{seconds}", String(secondsLeft))}
        </Text>
      </View>
      <Text className="text-muted-foreground text-sm">{t("authenticator.code.never")}</Text>
      {back}
    </Screen>
  );
}
