import { z } from "zod";

// Error messages are message keys, translated by each app.
export const ROOM_ERROR = {
  nameInvalid: "rooms.errors.nameInvalid",
  capacityInvalid: "rooms.errors.capacityInvalid",
} as const;

export const ROOM_CAPACITY = { min: 1, max: 1000 } as const;

// Same rules as the rooms table. Form fields are strings (HTML inputs) except
// the accessibility checkbox.
export const roomSchema = z.object({
  name: z.string().trim().min(1, ROOM_ERROR.nameInvalid).max(80, ROOM_ERROR.nameInvalid),
  capacity: z
    .string()
    .trim()
    .refine(
      (v) =>
        v === "" ||
        (/^\d+$/.test(v) && Number(v) >= ROOM_CAPACITY.min && Number(v) <= ROOM_CAPACITY.max),
      { message: ROOM_ERROR.capacityInvalid },
    )
    .transform((v) => (v === "" ? null : Number(v))),
  isAccessible: z.boolean(),
});

export type RoomFormValues = z.input<typeof roomSchema>;
export type RoomInput = z.output<typeof roomSchema>;

export const emptyRoomForm: RoomFormValues = { name: "", capacity: "", isAccessible: false };
