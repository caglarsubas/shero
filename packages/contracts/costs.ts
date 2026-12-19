import { z } from "zod";

// Local test assumptions only. All amounts are integer US cents.
export const cap = 18_000;
export const thresholds = [9_000, 13_500, 16_200] as const;
export const approvalPoint = thresholds[2];
export const dailyLimit = 2_000;
export const interviewLimit = 50;
export const categories = ["voice", "model", "tool"] as const;
export const purposes = [
  "session",
  "retry",
  "development",
  "evaluation",
  "failure",
] as const;
export const buckets = {
  development: "Fixed development",
  renewal: "Renewals",
  qa: "Reserved QA",
  pending: "Pending work",
};
export const allocation = z.strictObject({
  kind: z.enum(categories),
  purpose: z.enum(purposes),
  simulated_cents: z.int().min(1).max(cap),
});
const hold = z.strictObject({
  action: z.literal("reserve"),
  kind: z.enum(categories),
  bucket: z.enum(["development", "renewal", "qa", "pending"]),
  simulated_cents: z.int().min(1).max(cap),
});
const settle = z.strictObject({
  action: z.literal("settle"),
  id: z.uuid(),
  simulated_cents: z.int().min(0).max(cap),
});
export const costCommand = z.union([allocation, hold, settle]);
export const authorization = z.strictObject({
  ceiling: z.int().gt(approvalPoint).max(cap),
  reason: z.enum(["recovery", "evaluation"]),
});
export type Allocation = z.infer<typeof allocation>;
export type Costs = {
  limit: number;
  simulated: number;
  remaining: number;
  actual: 0;
  groups: (Allocation & { calls: number })[];
  accrued: number;
  reserved: number;
  available: number;
  daily_used: number;
  daily_available: number;
  approvals: z.infer<typeof authorization>[];
  alerts: number[];
  holds: {
    id: string;
    bucket: keyof typeof buckets;
    kind: Allocation["kind"];
    reserved_cents: number;
  }[];
};
