import { describe, expect, it } from "vitest";

import { emptyRoomForm, roomSchema } from "./schemas";

describe("roomSchema", () => {
  it("trims the name and leaves the capacity empty", () => {
    expect(roomSchema.parse({ ...emptyRoomForm, name: " Salle 1 " })).toEqual({
      name: "Salle 1",
      capacity: null,
      isAccessible: false,
    });
  });

  it("converts the capacity", () => {
    expect(roomSchema.parse({ name: "A", capacity: " 24 ", isAccessible: true }).capacity).toBe(24);
  });

  it("rejects an empty or too long name", () => {
    expect(roomSchema.safeParse({ ...emptyRoomForm, name: "  " }).success).toBe(false);
    expect(roomSchema.safeParse({ ...emptyRoomForm, name: "x".repeat(81) }).success).toBe(false);
  });

  it("bounds the capacity and rejects non-integers", () => {
    for (const capacity of ["0", "1001", "12.5", "-3", "abc"]) {
      const result = roomSchema.safeParse({ name: "A", capacity, isAccessible: false });
      expect(result.error?.issues[0]?.message).toBe("rooms.errors.capacityInvalid");
    }
  });
});
