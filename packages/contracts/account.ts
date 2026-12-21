import { z } from "zod";

export const consentInput = z
  .strictObject({
    account_control: z.boolean().optional(),
    adult: z.boolean().optional(),
    area: z.enum(["dc", "outside"]).optional(),
    processing: z.boolean().optional(),
    report: z.boolean().optional(),
    voice: z.boolean().optional(),
    alerts: z.boolean().optional(),
    research: z.boolean().optional(),
  })
  .refine((x) => Object.keys(x).length > 0);
export const invitationInput = z.strictObject({
  via_link: z.boolean().optional(),
  code: z.string().trim().min(1).max(40),
});
export const pauseChoicesInput = z.strictObject({
  expected_revision: z.string().length(64),
  seeing_someone: z.boolean(),
  check_in: z.boolean(),
});
export const resumeInput = z.strictObject({
  expected_revision: z.string().length(64).optional(),
});
export const waitInput = z.strictObject({ opt_in: z.literal(true) });
export const readinessInput = z.strictObject({
  expected_revision: z.string().length(64),
  intent_current: z.literal(true),
  can_meet: z.literal(true),
  reviewed_expired_requirements: z.literal(true).optional(),
});
export const ticketInput = z.strictObject({
  category: z.enum(["support", "safety", "bug"]),
});
export const signInStart = z.strictObject({ actor: z.string().max(20) });
export const signInApproval = z.strictObject({ challenge: z.uuid() });
export const signIn = signInApproval.extend({ approval: z.uuid().optional() });
export const nothing = z.strictObject({});
export const keyInput = z.string().regex(/^[A-Za-z0-9:_-]{1,128}$/);

export const deleteAccount = z.strictObject({ confirm: z.literal(true) });
export const blockInput = z.strictObject({
  actor: z.string().regex(/^[A-J]$/),
  blocked: z.boolean(),
});
export const signInConcern = z.strictObject({
  category: z.literal("unfamiliar_sign_in"),
});
export const safetyInput = z.strictObject({
  category: z.enum(["impersonation", "harassment", "scam", "other"]),
});
