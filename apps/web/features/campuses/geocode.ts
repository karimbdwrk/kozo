import "server-only";

import { buildAddressSearchUrl, parseAddressSearchResponse } from "@kozo/shared";

// Server-side geocoding, used when a campus is saved without a position
// (address typed by hand instead of picked from the suggestions).

// Below this score the match is too uncertain to place an attendance zone.
const MIN_SCORE = 0.5;

export type Position = { latitude: number; longitude: number };

export async function geocodeAddress(address: {
  addressLine1: string;
  postalCode: string;
  city: string;
}): Promise<Position | null> {
  const url = buildAddressSearchUrl(
    `${address.addressLine1} ${address.postalCode} ${address.city}`,
    { autocomplete: false, postalCode: address.postalCode, limit: 1 },
  );

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) {
      console.error("geocoding failed", { status: response.status });
      return null;
    }
    const best = parseAddressSearchResponse(await response.json())[0];
    if (!best || best.score < MIN_SCORE) return null;
    return { latitude: best.latitude, longitude: best.longitude };
  } catch {
    console.error("geocoding failed: network error or timeout");
    return null;
  }
}
