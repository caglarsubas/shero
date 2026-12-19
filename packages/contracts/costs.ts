import { z } from "zod";

export const cap = 18_000;
export const categories = ["voice", "model", "tool"] as const;
export const purposes = [
  "session",
  "retry",
  "development",
  "evaluation",
  "failure",
] as const;
export const allocation = z.strictObject({
  kind: z.enum(categories),
  purpose: z.enum(purposes),
  simulated_cents: z.int().min(1).max(cap),
});
export type Allocation = z.infer<typeof allocation>;
export type Costs = {
  limit: number;
  simulated: number;
  remaining: number;
  actual: 0;
  groups: (Allocation & { calls: number })[];
};
