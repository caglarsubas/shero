import { z } from "zod";

export const sanctions = {
  warn: "Written warning",
  restrict: "Contact restricted for 24 hours",
  suspend: "Account suspended for 7 days",
  close: "Account closed until reinstated",
} as const;
export const grounds = {
  money: "Pressure to send money",
  credentials: "Request for private access codes",
  impersonation: "Misrepresentation of identity",
} as const;
export const objections = {
  context: "Important context is missing",
  mistaken: "This decision is mistaken",
  severity: "The action is disproportionate",
} as const;
export const outcomes = {
  insufficient: "Insufficient evidence",
  mistaken: "Incorrect finding",
  supported: "Evidence supports the finding",
} as const;
const reviewed = {
  expected_revision: z.number().int().nonnegative(),
  confirmed: z.literal(true),
};
export const judgment = z.discriminatedUnion("action", [
  z.strictObject({ ...reviewed, action: z.literal("recheck") }),
  z.strictObject({
    ...reviewed,
    action: z.enum(Object.keys(sanctions) as (keyof typeof sanctions)[]),
    reason: z.enum(Object.keys(grounds) as (keyof typeof grounds)[]),
    position: z.number().int().positive(),
    check: z.string().length(64).optional(),
  }),
  z.strictObject({
    ...reviewed,
    action: z.literal("reinstate"),
    reason: z.enum(["insufficient", "mistaken"]),
  }),
  z.strictObject({
    ...reviewed,
    action: z.literal("uphold"),
    reason: z.literal("supported"),
  }),
]);
export const challenge = z.strictObject({
  id: z.uuid(),
  reason: z.enum(Object.keys(objections) as (keyof typeof objections)[]),
});
export type Action = keyof typeof sanctions;
export type Finding = {
  revision: number;
  action: Action | null;
  reason: keyof typeof grounds | null;
  position: number | null;
  appeal: keyof typeof objections | null;
  outcome: keyof typeof outcomes | null;
  check: string | null;
  ends_at: string | null;
  due_at: string | null;
};
export type SafetyRecord = {
  actions: {
    id: string;
    action: Action;
    reason: keyof typeof grounds;
    starts_at: string;
    ends_at: string | null;
    state: "reinstated" | "expired" | "active";
    appealed: boolean;
    outcome: keyof typeof outcomes | null;
    due_at: string | null;
  }[];
  receipts: { id: string; due_at: string; urgent: boolean }[];
};
