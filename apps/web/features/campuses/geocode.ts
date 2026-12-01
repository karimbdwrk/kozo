import "server-only";

import { z } from "zod";

// Geocoding through the French government address service (Géoplateforme /
// Base Adresse Nationale). Free, no key. Only the campus address (a business
// address) is sent: never any personal data.
const GEOCODING_URL = "https://data.geopf.fr/geocodage/search";

// Below this score the match is too uncertain to place an attendance zone.
const MIN_SCORE = 0.5;

const responseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({ score: z.number() }),
    }),
  ),
});

export type Position = { latitude: number; longitude: number };

export async function geocodeAddress(address: {
  addressLine1: string;
  postalCode: string;
  city: string;
}): Promise<Position | null> {
  const url = new URL(GEOCODING_URL);
  url.searchParams.set("q", `${address.addressLine1} ${address.postalCode} ${address.city}`);
  url.searchParams.set("postcode", address.postalCode);
  url.searchParams.set("index", "address");
  url.searchParams.set("limit", "1");

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) {
      console.error("geocoding failed", { status: response.status });
      return null;
    }
    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success) {
      console.error("geocoding failed: unexpected response");
      return null;
    }
    const best = parsed.data.features[0];
    if (!best || best.properties.score < MIN_SCORE) return null;
    const [longitude, latitude] = best.geometry.coordinates;
    return { latitude, longitude };
  } catch {
    console.error("geocoding failed: network error or timeout");
    return null;
  }
}
