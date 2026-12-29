import { describe, expect, it } from "vitest";

import { needsMfaRequirement, resolveAuthStep, safeRedirectPath } from "./flow";

describe("resolveAuthStep", () => {
  it("asks to sign in without a session", () => {
    expect(resolveAuthStep({ hasSession: false })).toBe("sign-in");
  });

  it("asks to enroll a factor when the user has none", () => {
    expect(
      resolveAuthStep({
        hasSession: true,
        currentLevel: "aal1",
        nextLevel: "aal1",
        mfaRequired: true,
      }),
    ).toBe("enroll-mfa");
  });

  it("treats unknown levels as needing enrollment (fail closed)", () => {
    expect(
      resolveAuthStep({ hasSession: true, currentLevel: null, nextLevel: null, mfaRequired: true }),
    ).toBe("enroll-mfa");
  });

  it("asks to verify when a factor exists but the session is aal1", () => {
    expect(
      resolveAuthStep({
        hasSession: true,
        currentLevel: "aal1",
        nextLevel: "aal2",
        mfaRequired: true,
      }),
    ).toBe("verify-mfa");
  });

  it("is authenticated at aal2", () => {
    expect(
      resolveAuthStep({
        hasSession: true,
        currentLevel: "aal2",
        nextLevel: "aal2",
        mfaRequired: true,
      }),
    ).toBe("authenticated");
  });
});

describe("resolveAuthStep when MFA is optional", () => {
  it("lets a user without factor in", () => {
    expect(
      resolveAuthStep({
        hasSession: true,
        currentLevel: "aal1",
        nextLevel: "aal1",
        mfaRequired: false,
      }),
    ).toBe("authenticated");
  });

  it("lets a user with a factor in without asking for the code", () => {
    expect(
      resolveAuthStep({
        hasSession: true,
        currentLevel: "aal1",
        nextLevel: "aal2",
        mfaRequired: false,
      }),
    ).toBe("authenticated");
  });

  it("lets a session with unknown levels in", () => {
    expect(
      resolveAuthStep({
        hasSession: true,
        currentLevel: null,
        nextLevel: null,
        mfaRequired: false,
      }),
    ).toBe("authenticated");
  });
});

describe("needsMfaRequirement", () => {
  it("asks the database only when the session has not verified a factor", () => {
    expect(needsMfaRequirement("aal1", "aal1")).toBe(true);
    expect(needsMfaRequirement("aal1", "aal2")).toBe(true);
    expect(needsMfaRequirement(null, null)).toBe(true);
    expect(needsMfaRequirement("aal2", "aal2")).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it.each([
    ["/centre-a", "/centre-a"],
    ["/centre-a/planning?week=2", "/centre-a/planning?week=2"],
  ])("keeps internal path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["/ok\nSet-Cookie:x"],
  ])("rejects %s", (input) => {
    expect(safeRedirectPath(input)).toBe("/");
  });
});
