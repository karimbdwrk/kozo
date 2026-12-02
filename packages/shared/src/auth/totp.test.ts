import { describe, expect, it } from "vitest";

import { base32ToBytes, hmacSha1, hotp, sha1, totpCode, totpSecondsLeft } from "./totp";

// ASCII only: the shared package has no Node or DOM APIs.
const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const text = (b: Uint8Array) => String.fromCharCode(...b);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

describe("sha1 (RFC 3174) and hmacSha1 (RFC 2202)", () => {
  it("gives the reference digests", () => {
    expect(hex(sha1(bytes("")))).toBe("da39a3ee5e6b4b0d3255bfef95601890afd80709");
    expect(hex(sha1(bytes("abc")))).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    // 56 bytes: the length no longer fits in the first block.
    expect(hex(sha1(bytes("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")))).toBe(
      "84983e441c3bd26ebaae4aa1f95129e5e54670f1",
    );
  });

  it("gives the reference MACs, including a key longer than a block", () => {
    expect(hex(hmacSha1(bytes("Jefe"), bytes("what do ya want for nothing?")))).toBe(
      "effcdf6ae5eb2fa2d27416d5f184df9c259a7c79",
    );
    expect(
      hex(
        hmacSha1(
          new Uint8Array(80).fill(0xaa),
          bytes("Test Using Larger Than Block-Size Key - Hash Key First"),
        ),
      ),
    ).toBe("aa4ae5e15272d00e95705637ce8a3b55ed402112");
  });
});

describe("hotp (RFC 4226 appendix D)", () => {
  it("gives the reference values", () => {
    const key = bytes("12345678901234567890");
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676"];
    expected.forEach((code, counter) => expect(hotp(key, counter)).toBe(code));
  });
});

describe("totpCode (RFC 6238 appendix B, SHA-1, 6 digits)", () => {
  // "12345678901234567890" in base32.
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

  it("decodes base32", () => {
    expect(text(base32ToBytes(secret))).toBe("12345678901234567890");
    expect(text(base32ToBytes("gezd gnbv-gy3t qojq=="))).toBe("1234567890");
    expect(() => base32ToBytes("not base32!")).toThrow();
  });

  it("gives the reference codes", () => {
    const cases: [number, string][] = [
      [59, "287082"],
      [1111111109, "081804"],
      [1111111111, "050471"],
      [1234567890, "005924"],
      [2000000000, "279037"],
      [20000000000, "353130"],
    ];
    for (const [seconds, code] of cases) expect(totpCode(secret, seconds * 1000)).toBe(code);
  });

  it("counts down to the next code", () => {
    expect(totpSecondsLeft(0)).toBe(30);
    expect(totpSecondsLeft(29_000)).toBe(1);
    expect(totpSecondsLeft(30_000)).toBe(30);
  });
});
