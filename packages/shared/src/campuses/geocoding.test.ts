import { describe, expect, it } from "vitest";

import { buildAddressSearchUrl, parseAddressSearchResponse } from "./geocoding";

const feature = {
  type: "Feature",
  geometry: { type: "Point", coordinates: [2.308628, 48.850699] },
  properties: {
    label: "20 Avenue de Ségur 75007 Paris",
    name: "20 Avenue de Ségur",
    postcode: "75007",
    city: "Paris",
    score: 0.97,
  },
};

describe("buildAddressSearchUrl", () => {
  it("builds an encoded autocomplete query", () => {
    expect(buildAddressSearchUrl("20 avenue de ségur", { autocomplete: true })).toBe(
      "https://data.geopf.fr/geocodage/search?q=20%20avenue%20de%20s%C3%A9gur&index=address&limit=5&autocomplete=1",
    );
  });

  it("filters by postal code when given", () => {
    expect(
      buildAddressSearchUrl("x&y", { autocomplete: false, postalCode: "75007", limit: 1 }),
    ).toBe("https://data.geopf.fr/geocodage/search?q=x%26y&index=address&limit=1&postcode=75007");
  });
});

describe("parseAddressSearchResponse", () => {
  it("maps features to suggestions (GeoJSON is longitude first)", () => {
    expect(parseAddressSearchResponse({ features: [feature] })).toEqual([
      {
        label: "20 Avenue de Ségur 75007 Paris",
        addressLine1: "20 Avenue de Ségur",
        postalCode: "75007",
        city: "Paris",
        latitude: 48.850699,
        longitude: 2.308628,
        score: 0.97,
      },
    ]);
  });

  it("drops malformed entries and survives a malformed body", () => {
    const broken = { ...feature, properties: { ...feature.properties, postcode: "ABC" } };
    expect(parseAddressSearchResponse({ features: [broken, feature] })).toHaveLength(1);
    expect(parseAddressSearchResponse({ error: "x" })).toEqual([]);
    expect(parseAddressSearchResponse(null)).toEqual([]);
  });
});
