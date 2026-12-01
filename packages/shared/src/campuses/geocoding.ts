import { z } from "zod";

// French government address service (Géoplateforme / Base Adresse Nationale).
// Free, no key, CORS open. Only business addresses (campuses) are sent to it:
// never any personal data.
export const ADDRESS_SEARCH_URL = "https://data.geopf.fr/geocodage/search";

// Minimum characters before suggesting addresses.
export const ADDRESS_AUTOCOMPLETE_MIN_LENGTH = 3;

// Returns a string: this package runs on web, mobile and server (no URL global
// in its type environment).
export function buildAddressSearchUrl(
  query: string,
  options: { autocomplete: boolean; postalCode?: string; limit?: number },
): string {
  const params: [string, string][] = [
    ["q", query],
    ["index", "address"],
    ["limit", String(options.limit ?? 5)],
  ];
  if (options.autocomplete) params.push(["autocomplete", "1"]);
  if (options.postalCode) params.push(["postcode", options.postalCode]);
  const search = params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&");
  return `${ADDRESS_SEARCH_URL}?${search}`;
}

const featureSchema = z.object({
  geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
  properties: z.object({
    label: z.string(),
    name: z.string(),
    postcode: z.string().regex(/^\d{5}$/),
    city: z.string(),
    score: z.number(),
  }),
});

const responseSchema = z.object({ features: z.array(z.unknown()) });

export type AddressSuggestion = {
  label: string;
  addressLine1: string;
  postalCode: string;
  city: string;
  latitude: number;
  longitude: number;
  score: number;
};

// Validates an external response. Malformed entries are dropped, not trusted.
export function parseAddressSearchResponse(body: unknown): AddressSuggestion[] {
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) return [];
  return parsed.data.features.flatMap((raw) => {
    const feature = featureSchema.safeParse(raw);
    if (!feature.success) return [];
    const { geometry, properties } = feature.data;
    const [longitude, latitude] = geometry.coordinates;
    return [
      {
        label: properties.label,
        addressLine1: properties.name,
        postalCode: properties.postcode,
        city: properties.city,
        latitude,
        longitude,
        score: properties.score,
      },
    ];
  });
}
