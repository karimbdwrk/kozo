import { z } from "zod";

// Error messages are message keys, translated by each app.
export const CAMPUS_ERROR = {
  nameInvalid: "campuses.errors.nameInvalid",
  addressInvalid: "campuses.errors.addressInvalid",
  addressLine2TooLong: "campuses.errors.addressLine2TooLong",
  postalCodeInvalid: "campuses.errors.postalCodeInvalid",
  cityInvalid: "campuses.errors.cityInvalid",
  siretInvalid: "campuses.errors.siretInvalid",
  radiusInvalid: "campuses.errors.radiusInvalid",
  latitudeInvalid: "campuses.errors.latitudeInvalid",
  longitudeInvalid: "campuses.errors.longitudeInvalid",
  positionIncomplete: "campuses.errors.positionIncomplete",
} as const;

export const ATTENDANCE_RADIUS = { min: 50, max: 5000, default: 200 } as const;

// Same rule as private.is_valid_siret in the database: 14 digits + Luhn key.
// La Poste establishments (SIREN 356000000) use the sum of the digits (multiple
// of 5), except the head office, which follows Luhn.
export function isValidSiret(value: string): boolean {
  if (!/^\d{14}$/.test(value)) return false;
  const digits = [...value].map(Number);
  if (value.startsWith("356000000") && value !== "35600000000048") {
    return digits.reduce((sum, d) => sum + d, 0) % 5 === 0;
  }
  const sum = digits.reduce((acc, d, i) => {
    if (i % 2 === 1) return acc + d;
    const doubled = d * 2;
    return acc + (doubled > 9 ? doubled - 9 : doubled);
  }, 0);
  return sum % 10 === 0;
}

// Form fields are strings (HTML inputs); the schema turns them into typed values.
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

const optionalCoordinate = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(",", "."))
    .refine(
      (v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max),
      {
        message,
      },
    )
    .transform((v) => (v === "" ? null : Number(v)));

// The part of the address used to compute the campus position.
export const campusAddressSchema = z.object({
  addressLine1: z
    .string()
    .trim()
    .min(1, CAMPUS_ERROR.addressInvalid)
    .max(200, CAMPUS_ERROR.addressInvalid),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}$/, CAMPUS_ERROR.postalCodeInvalid),
  city: z.string().trim().min(1, CAMPUS_ERROR.cityInvalid).max(120, CAMPUS_ERROR.cityInvalid),
});

export const campusSchema = campusAddressSchema
  .extend({
    name: z.string().trim().min(1, CAMPUS_ERROR.nameInvalid).max(120, CAMPUS_ERROR.nameInvalid),
    addressLine2: optionalText(200, CAMPUS_ERROR.addressLine2TooLong),
    siret: z
      .string()
      .transform((v) => v.replace(/\s/g, ""))
      .refine((v) => v === "" || isValidSiret(v), { message: CAMPUS_ERROR.siretInvalid })
      .transform((v) => (v === "" ? null : v)),
    attendanceRadius: z
      .string()
      .trim()
      .regex(/^\d+$/, CAMPUS_ERROR.radiusInvalid)
      .transform(Number)
      .refine((v) => v >= ATTENDANCE_RADIUS.min && v <= ATTENDANCE_RADIUS.max, {
        message: CAMPUS_ERROR.radiusInvalid,
      }),
    latitude: optionalCoordinate(-90, 90, CAMPUS_ERROR.latitudeInvalid),
    longitude: optionalCoordinate(-180, 180, CAMPUS_ERROR.longitudeInvalid),
  })
  .refine((v) => (v.latitude === null) === (v.longitude === null), {
    message: CAMPUS_ERROR.positionIncomplete,
    path: ["latitude"],
  });

// Raw form values (what the inputs hold) and the validated result.
export type CampusFormValues = z.input<typeof campusSchema>;
export type CampusInput = z.output<typeof campusSchema>;

export const emptyCampusForm: CampusFormValues = {
  name: "",
  addressLine1: "",
  addressLine2: "",
  postalCode: "",
  city: "",
  siret: "",
  attendanceRadius: String(ATTENDANCE_RADIUS.default),
  latitude: "",
  longitude: "",
};

// Attach a trainer to a campus (campus_trainers).
export const campusTrainerSchema = z.object({
  membershipId: z.uuid("campuses.trainers.errors.trainerRequired"),
});
