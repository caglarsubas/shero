import { z } from "zod";

const revision = { expected_revision: z.int().nonnegative() };
export const fixtures = ["park", "studio", "coast"] as const;
const fixture = z.enum(fixtures);
export type Fixture = z.infer<typeof fixture>;

export const photoCommand = z.discriminatedUnion("action", [
  z.strictObject({
    ...revision,
    action: z.literal("add"),
    fixture,
    // Harmless local examples only. A member cannot supply a clearance result.
    example: z.enum(["pending", "timeout", "unavailable"]).optional(),
    acknowledge_reset: z.literal(true).optional(),
  }),
  z.strictObject({
    ...revision,
    action: z.literal("retry"),
    photo_id: z.uuid(),
  }),
  z.strictObject({
    ...revision,
    action: z.literal("move"),
    photo_id: z.uuid(),
    position: z.int().min(0).max(2),
  }),
  z.strictObject({
    ...revision,
    action: z.literal("share"),
    photo_id: z.uuid(),
    allowed: z.boolean(),
  }),
  z.strictObject({
    ...revision,
    action: z.literal("remove"),
    photo_id: z.uuid(),
  }),
]);

export const verificationCommand = z.union([
  z.strictObject({
    ...revision,
    action: z.enum(["start", "retry"]),
    consent: z.literal(true),
  }),
  z.strictObject({ ...revision, action: z.enum(["appeal", "withdraw"]) }),
]);

// The synthetic provider alone can return this schema. It has no HTTP route.
export const verificationVersion = "synthetic-checks-v2";
export const verificationReceipt = z.strictObject({
  receipt_id: z.uuid(),
  provider: z.literal(verificationVersion),
  attempt: z.int().positive(),
  media_version: z.int().positive(),
  simulated: z.literal(true),
  account: z.enum(["pass", "unresolved"]),
  adult: z.enum(["pass", "unresolved"]),
  photo: z.enum(["failed_capture", "pass"]),
});
export type VerificationReceipt = z.infer<typeof verificationReceipt>;

export const verificationDecision = z.strictObject({
  id: z.uuid(),
  decision: z.enum(["approved", "retry_required"]),
});
export type VerificationAppeals = {
  appeals: { id: string; requested_at: string }[];
};

export const valuesCommand = z.strictObject({
  ...revision,
  alignment: z.enum(["important", "flexible", "unsure"]).nullable(),
});
export type Alignment = z.infer<typeof valuesCommand>["alignment"];

export const communityCommand = z.union([
  z.strictObject({ ...revision, action: z.enum(["join", "skip", "leave"]) }),
  z.strictObject({
    ...revision,
    action: z.enum(["matching", "sharing"]),
    allowed: z.boolean(),
  }),
]);
export type Community = {
  revision: number;
  name: string;
  status: "invited" | "skipped" | "joined" | "left";
  matching: boolean;
  sharing: boolean;
  wording: string | null;
};
export type Checks = {
  account: boolean;
  adult: boolean;
  photo: boolean;
  has_photo: boolean;
  shared_photo: boolean;
  complete: boolean;
};
export type Photo = {
  id: string;
  fixture: Fixture;
  lead: boolean;
  share_allowed: boolean;
};
export type PhotoSetup = {
  revision: number;
  photos: Photo[];
  held: { id: string; status: "pending" | "unavailable" }[];
  checks: Checks;
  verification:
    "not_started" | "failed_capture" | "appeal_pending" | "approved";
  appeal_decision: z.infer<typeof verificationDecision>["decision"] | null;
  alignment: Alignment;
  simulated: true;
};
