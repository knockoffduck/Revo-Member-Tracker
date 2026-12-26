import { z } from "zod";

export type GymMutationResult = {
  success: boolean;
  message: string;
  data?: { id?: string };
  error?: unknown;
};

function validTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const nameSchema = z.string().trim().min(1, "Name is required").max(255, "Name is too long");
const stateSchema = z.string().trim().min(1, "State is required").max(50);
const areaSizeSchema = z
  .number()
  .int("Area size must be a whole number")
  .min(0, "Area size cannot be negative")
  .max(1_000_000);
const addressSchema = z.string().trim().min(1, "Address is required").max(500);
const postcodeSchema = z
  .number()
  .int("Postcode must be a whole number")
  .min(0, "Postcode cannot be negative")
  .max(99999);
const activeSchema = z.union([z.literal(0), z.literal(1), z.boolean()], {
  message: "Active must be 0, 1, or a boolean",
});
const timezoneSchema = z
  .string()
  .trim()
  .min(1, "Timezone is required")
  .max(50)
  .refine(validTimezone, "Timezone must be a valid IANA name");
const latitudeSchema = z.number().nullable();
const longitudeSchema = z.number().nullable();
const squatRacksSchema = z
  .number()
  .int("Squat racks must be a whole number")
  .min(0, "Squat racks cannot be negative")
  .max(255);

export const gymSchema = z.object({
  name: nameSchema,
  state: stateSchema,
  areaSize: areaSizeSchema,
  address: addressSchema,
  postcode: postcodeSchema,
  active: activeSchema,
  timezone: timezoneSchema.default("Australia/Perth"),
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
  squatRacks: squatRacksSchema.default(0),
});

// Partial updates must not inherit create defaults, or PATCH { active } would
// also reset the timezone and squat racks.
export const gymUpdateSchema = z.object({
  name: nameSchema.optional(),
  state: stateSchema.optional(),
  areaSize: areaSizeSchema.optional(),
  address: addressSchema.optional(),
  postcode: postcodeSchema.optional(),
  active: activeSchema.optional(),
  timezone: timezoneSchema.optional(),
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
  squatRacks: squatRacksSchema.optional(),
});
