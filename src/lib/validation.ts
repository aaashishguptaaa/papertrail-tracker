import { z } from "zod";

export const actorNameSchema = z
  .string()
  .trim()
  .min(1, "Please enter your name so this change can be recorded.")
  .max(80, "Name must be 80 characters or fewer.");

export const transitionBodySchema = z.object({
  actorName: actorNameSchema,
  targetStage: z.string().trim().optional(),
});

export const holdBodySchema = z.object({
  actorName: actorNameSchema,
  reason: z
    .string()
    .trim()
    .min(1, "A reason is required when putting an order on hold.")
    .max(300, "Reason must be 300 characters or fewer."),
});

export const resumeBodySchema = z.object({
  actorName: actorNameSchema,
});

export const trackBodySchema = z.object({
  reference: z
    .string()
    .trim()
    .min(1, "Please enter your order reference."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address."),
});

export function normalizeReference(reference: string): string {
  return reference.trim().toUpperCase();
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
