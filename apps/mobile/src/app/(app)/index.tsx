import { useRouter } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Screen } from "@/components/screen";
import { useMyCentres } from "@/features/centres/use-my-centres";
import { t } from "@/lib/i18n";

// Home: attendance first (used at the start of every cours), then the rest.
// Sign-out and the authenticator are in "Mon profil".
export default function HomeScreen() {
  const router = useRouter();
  const { state, reload } = useMyCentres();

  return (
    <Screen title={t("home.title")}>
      <Button label={t("home.scan")} onPress={() => router.push("/scan")} />
      <Button label={t("home.schedule")} variant="ghost" onPress={() => router.push("/schedule")} />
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
      <Button label={t("home.profile")} variant="ghost" onPress={() => router.push("/profile")} />
    </Screen>
  );
}
