import { utcToLocal } from "@kozo/shared";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { useForegroundPermissions } from "expo-location";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Text, View } from "react-native";

import { Button } from "@/components/button";
import { FormError, Screen } from "@/components/screen";
import { readScanLocation } from "@/features/attendance/location";
import {
  isLocationWanted,
  scanAttendance,
  type ScanResult,
} from "@/features/attendance/repository";
import { SCHEDULE_TIME_ZONE } from "@/features/schedule/repository";
import { t } from "@/lib/i18n";

type Step = { kind: "scanning" } | { kind: "sending" } | { kind: "done"; result: ScanResult };

const time = (iso: string) => utcToLocal(iso, SCHEDULE_TIME_ZONE).time.replace(":", " h ");

// Only said when the check did not confirm the zone: the scan is recorded
// anyway, the learner knows the trainer will see it.
const GEO_NOTES: Record<string, string> = {
  out_of_zone: "attendance.geo.outOfZone",
  unavailable: "attendance.geo.unavailable",
};

function Result({ result }: { result: ScanResult }) {
  if (!result.ok) return <FormError error={result.error} />;
  const geoNote = result.geoStatus ? GEO_NOTES[result.geoStatus] : undefined;
  return (
    <View accessibilityRole="alert" className="border-primary gap-1 rounded-lg border-2 p-4">
      <Text className="text-foreground text-xl font-semibold">
        {result.alreadyRecorded ? t("attendance.scan.already") : t("attendance.scan.success")}
      </Text>
      <Text className="text-foreground text-base">
        {t("attendance.scan.at").replace("{time}", time(result.recordedAt))}
      </Text>
      {geoNote && !result.alreadyRecorded ? (
        <Text className="text-foreground text-base">{t(geoNote)}</Text>
      ) : null}
    </View>
  );
}

export default function ScanScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [locationPermission, requestLocation] = useForegroundPermissions();
  // Does one of the learner's centres check the position? null while asking.
  const [locationWanted, setLocationWanted] = useState<boolean | null>(null);
  // The learner chose to scan without allowing the position.
  const [skipLocation, setSkipLocation] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "scanning" });
  // The camera reports the same code many times per second: handle it once.
  const handling = useRef(false);

  useEffect(() => {
    let active = true;
    isLocationWanted()
      .catch(() => false)
      .then((wanted) => active && setLocationWanted(wanted));
    return () => {
      active = false;
    };
  }, []);

  // Read at scan time only, and only when the centre asks and the learner allowed it.
  const sendPosition = locationWanted === true && locationPermission?.granted === true;
  const sendPositionRef = useRef(sendPosition);
  useEffect(() => {
    sendPositionRef.current = sendPosition;
  }, [sendPosition]);

  const onScanned = useCallback(({ data }: BarcodeScanningResult) => {
    if (handling.current) return;
    handling.current = true;
    setStep({ kind: "sending" });
    void (sendPositionRef.current ? readScanLocation() : Promise.resolve(null))
      .then((location) => scanAttendance(data, location))
      .catch((): ScanResult => ({ ok: false, error: "attendance.errors.network" }))
      .then((result) => setStep({ kind: "done", result }));
  }, []);

  // Ask before the camera, not while the QR code expires.
  const askLocation =
    locationWanted === true &&
    !skipLocation &&
    locationPermission !== null &&
    !locationPermission.granted &&
    locationPermission.canAskAgain;
  const locationRefused =
    locationWanted === true &&
    locationPermission !== null &&
    !locationPermission.granted &&
    (!locationPermission.canAskAgain || skipLocation);

  const scanAgain = () => {
    handling.current = false;
    setStep({ kind: "scanning" });
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

  return (
    <Screen title={t("attendance.scan.title")} description={t("attendance.scan.description")}>
      {!permission || locationWanted === null ? (
        <ActivityIndicator accessibilityLabel={t("common.loading")} />
      ) : !permission.granted ? (
        <View className="gap-3">
          <Text className="text-foreground text-base">{t("attendance.scan.permission")}</Text>
          {permission.canAskAgain ? (
            <Button label={t("attendance.scan.allow")} onPress={() => void requestPermission()} />
          ) : (
            <Button
              label={t("attendance.scan.openSettings")}
              onPress={() => void Linking.openSettings()}
            />
          )}
          <Text className="text-muted-foreground text-base">{t("attendance.scan.fallback")}</Text>
        </View>
      ) : step.kind === "scanning" && askLocation ? (
        <View className="gap-3">
          <Text className="text-foreground text-base">{t("attendance.location.why")}</Text>
          <Button label={t("attendance.location.allow")} onPress={() => void requestLocation()} />
          <Button
            label={t("attendance.location.skip")}
            variant="ghost"
            onPress={() => setSkipLocation(true)}
          />
        </View>
      ) : step.kind === "scanning" ? (
        <View className="gap-3">
          {locationRefused ? (
            <Text className="text-muted-foreground text-base">
              {t("attendance.location.refused")}
            </Text>
          ) : null}
          <View className="border-border aspect-square w-full overflow-hidden rounded-lg border">
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={onScanned}
              accessibilityLabel={t("attendance.scan.cameraLabel")}
            />
          </View>
          <Text className="text-muted-foreground text-base">{t("attendance.scan.aim")}</Text>
        </View>
      ) : step.kind === "sending" ? (
        <ActivityIndicator accessibilityLabel={t("attendance.scan.sending")} />
      ) : (
        <View className="gap-3">
          <Result result={step.result} />
          {step.result.ok ? null : (
            <>
              <Button label={t("attendance.scan.again")} onPress={scanAgain} />
              <Text className="text-muted-foreground text-base">
                {t("attendance.scan.fallback")}
              </Text>
            </>
          )}
        </View>
      )}
      <Button label={t("attendance.scan.back")} variant="ghost" onPress={back} />
    </Screen>
  );
}
