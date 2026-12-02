import { totpCodeSchema } from "@kozo/shared";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";

import { Button } from "@/components/button";
import { Screen } from "@/components/screen";
import { TextField } from "@/components/text-field";
import {
  verifyTypedCode,
  verifyWithKozoAuthenticator,
} from "@/features/authenticator/kozo-authenticator";
import { t } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

export default function MfaVerifyScreen() {
  // First, try the secret kept by this app: no code to type.
  const [auto, setAuto] = useState<"trying" | "failed">("trying");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    verifyWithKozoAuthenticator()
      .then((ok) => {
        // On success the auth provider moves on to the app.
        if (!ok && active) setAuto("failed");
      })
      .catch(() => active && setAuto("failed"));
    return () => {
      active = false;
    };
  }, []);

  const verify = async () => {
    const parsed = totpCodeSchema.safeParse({ code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? null);
      return;
    }
    setError(null);
    setLoading(true);
    const result = await verifyTypedCode(parsed.data.code);
    setLoading(false);
    if (!result.ok) setError(result.error);
  };

  if (auto === "trying") {
    return (
      <Screen title={t("auth.mfaVerify.title")} description={t("authenticator.verify.auto")}>
        <ActivityIndicator accessibilityLabel={t("common.loading")} />
      </Screen>
    );
  }

  return (
    <Screen title={t("auth.mfaVerify.title")} description={t("auth.mfaVerify.description")}>
      <TextField
        label={t("auth.fields.totpCode")}
        value={code}
        onChangeText={(value) => setCode(value.replace(/\D/g, ""))}
        error={error}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        autoFocus
        onSubmitEditing={() => void verify()}
      />
      <Button label={t("auth.mfaVerify.submit")} loading={loading} onPress={() => void verify()} />
      <Text className="text-muted-foreground text-sm">{t("auth.mfaVerify.lostDevice")}</Text>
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
