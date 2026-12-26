import { z } from "zod";

export const strongPasswordSchema = z
  .string()
  .min(10, { message: "Password must be at least 10 characters long" })
  .regex(/[a-z]/, { message: "Password must include a lowercase letter" })
  .regex(/[A-Z]/, { message: "Password must include an uppercase letter" })
  .regex(/\d/, { message: "Password must include a number" });
