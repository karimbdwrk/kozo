import { describe, expect, it } from "vitest";

import {
  invitationLinkSchema,
  inviteMemberSchema,
  sanitizeSearch,
  teamQuerySchema,
} from "./schemas";

const ROLE = "2f9a5c1e-8b7d-4e3a-9c6b-1d2e3f4a5b6c";

describe("inviteMemberSchema", () => {
  it("normalizes the e-mail and turns empty selects into null", () => {
    expect(
      inviteMemberSchema.parse({
        email: " Ada@Example.FR ",
        firstName: " Ada ",
        lastName: "Lovelace",
        roleId: ROLE,
        companyId: "",
        funderId: "",
      }),
    ).toEqual({
      email: "ada@example.fr",
      firstName: "Ada",
      lastName: "Lovelace",
      roleId: ROLE,
      companyId: null,
      funderId: null,
    });
  });

  it("requires a role", () => {
    const result = inviteMemberSchema.safeParse({
      email: "a@b.fr",
      firstName: "A",
      lastName: "B",
      roleId: "",
      companyId: "",
      funderId: "",
    });
    expect(result.error?.issues[0]?.message).toBe("team.errors.roleRequired");
  });

  it("rejects a malformed company id", () => {
    expect(
      inviteMemberSchema.safeParse({
        email: "a@b.fr",
        firstName: "A",
        lastName: "B",
        roleId: ROLE,
        companyId: "x",
        funderId: "",
      }).success,
    ).toBe(false);
  });
});

describe("teamQuerySchema", () => {
  it("uses defaults for an empty query", () => {
    expect(teamQuerySchema.parse({})).toEqual({ page: 1, sort: "last_name", dir: "asc" });
  });

  it("reads valid params and falls back on invalid ones", () => {
    expect(
      teamQuerySchema.parse({
        page: "3",
        sort: "email",
        dir: "desc",
        status: "invited",
        q: " ada ",
      }),
    ).toEqual({ page: 3, sort: "email", dir: "desc", status: "invited", q: "ada" });
    expect(
      teamQuerySchema.parse({ page: "-1", sort: "password", dir: "up", status: "deleted" }),
    ).toEqual({ page: 1, sort: "last_name", dir: "asc" });
  });

  it("takes the first value of a repeated param", () => {
    expect(teamQuerySchema.parse({ page: ["2", "5"] }).page).toBe(2);
  });
});

describe("sanitizeSearch", () => {
  it("removes filter syntax and wildcards", () => {
    expect(sanitizeSearch('ada%,last_name.eq.x)"_*')).toBe("ada last name.eq.x");
  });

  it("keeps an e-mail usable", () => {
    expect(sanitizeSearch("ada@example.fr")).toBe("ada@example.fr");
  });
});

describe("invitationLinkSchema", () => {
  it("accepts a token hash and a supported type", () => {
    expect(
      invitationLinkSchema.safeParse({ tokenHash: "a".repeat(56), type: "invite" }).success,
    ).toBe(true);
    expect(
      invitationLinkSchema.safeParse({ tokenHash: "a".repeat(56), type: "recovery" }).success,
    ).toBe(true);
  });

  it("rejects other types and malformed tokens", () => {
    expect(
      invitationLinkSchema.safeParse({ tokenHash: "a".repeat(56), type: "signup" }).success,
    ).toBe(false);
    expect(invitationLinkSchema.safeParse({ tokenHash: "<script>", type: "invite" }).success).toBe(
      false,
    );
  });
});

describe("inviteMemberSchema names", () => {
  it("requires the first and last name of the invited person", () => {
    const result = inviteMemberSchema.safeParse({
      email: "a@b.fr",
      firstName: "",
      lastName: "",
      roleId: ROLE,
      companyId: "",
      funderId: "",
    });
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(["firstName", "lastName"]);
  });
});
