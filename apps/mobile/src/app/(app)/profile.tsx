import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Button } from "@/components/button";
import { Screen } from "@/components/screen";
import { AuthenticatorCard } from "@/features/authenticator/authenticator-card";
import { useMyProfile } from "@/features/profile/use-my-profile";
import { isMessageKey, t } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

// System roles are translated; custom roles show the name the centre gave them.
function roleLabel(role: { systemKey: string | null; name: string }) {
  const key = role.systemKey ? `roles.${role.systemKey}` : null;
  return key && isMessageKey(key) ? t(key) : role.name;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text className="text-muted-foreground text-sm">{label}</Text>
      <Text className="text-foreground text-base">{value}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const { state, reload } = useMyProfile();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Screen title={t("profile.title")}>
      {state.status === "loading" ? (
        <ActivityIndicator accessibilityLabel={t("common.loading")} />
      ) : state.status === "error" ? (
        <View className="gap-3">
          <Text accessibilityRole="alert" className="text-destructive">
            {t("common.genericError")}
          </Text>
          <Button label={t("common.retry")} variant="ghost" onPress={reload} />
        </View>
      ) : (
        <View className="gap-4">
          <Row
            label={t("profile.name")}
            value={
              [state.profile.firstName, state.profile.lastName].filter(Boolean).join(" ") ||
              t("profile.noName")
            }
          />
          {state.profile.email ? (
            <Row label={t("profile.email")} value={state.profile.email} />
          ) : null}
          <View className="gap-2">
            <Text className="text-muted-foreground text-sm">{t("profile.centres")}</Text>
            {state.profile.centres.length === 0 ? (
              <Text className="text-foreground text-base">{t("home.empty")}</Text>
            ) : (
              state.profile.centres.map((centre) => (
                <View key={centre.organizationName} className="border-border rounded-lg border p-4">
                  <Text className="text-foreground text-base font-semibold">
                    {centre.organizationName}
                  </Text>
                  <Text className="text-muted-foreground text-sm">
                    {centre.roles.map(roleLabel).join(", ")}
                  </Text>
                </View>
              ))
            )}
          </View>
          <Text className="text-muted-foreground text-sm">{t("profile.editOnWeb")}</Text>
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
      <Button
        label={t("profile.back")}
        variant="ghost"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      />
    </Screen>
  );
}
