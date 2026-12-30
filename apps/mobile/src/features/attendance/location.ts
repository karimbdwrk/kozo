import { scanLocationSchema, type ScanLocation } from "@kozo/shared";
import * as Location from "expo-location";

// One position, read only at scan time and only with the "while using the app"
// permission. Never tracked, never kept on the phone: it is sent with the QR
// code and the database keeps only "in zone or not". Never logged.

// The QR code is valid 15 to 30 seconds: do not wait longer than this.
const READ_TIMEOUT_MS = 8000;
// A position this old still says where the learner is (they are scanning).
const LAST_KNOWN_MAX_AGE_MS = 60_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), ms);
    }),
  ]);
}

function toScanLocation(position: Location.LocationObject | null): ScanLocation | null {
  if (!position) return null;
  const parsed = scanLocationSchema.safeParse({
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracyM: position.coords.accuracy,
  });
  return parsed.success ? parsed.data : null;
}

// null when there is no usable position (permission refused, no fix in time):
// the scan is still sent and the trainer sees "position non vérifiée".
export async function readScanLocation(): Promise<ScanLocation | null> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) return null;
    const current = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      READ_TIMEOUT_MS,
    );
    if (current) return toScanLocation(current);
    return toScanLocation(
      await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }),
    );
  } catch {
    return null;
  }
}
