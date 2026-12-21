import { z } from "zod";
import type { Card } from "./candidates";
import type { graphStats } from "../domain/graph";
import type { supplyReport } from "../domain/pool";

export type Stats = ReturnType<typeof graphStats>;
export type ReviewOption = {
  members: [string, string];
  expected_revisions: [number, number];
  ready_hours: [number, number];
  cards: [] | [Card, Card];
  suggested: boolean;
  review: {
    id: string;
    review_version: number;
    expires_at: string;
    expired?: true;
    hold_reason?: "clarify" | "fit" | "safety";
    confirmed: number;
    state: "waiting" | "ready" | "held";
  } | null;
};
export type WaitReview = {
  actor: string;
  revision: string;
  expires_at: string;
  days_available: string[];
  previous_review_at: string | null;
};
export type ReviewQueue = {
  wait_review?: WaitReview;
  waits: { actor: string; days: number }[];
  pool?: {
    as_of: string;
    supply: ReturnType<typeof supplyReport>["supply"];
    eligible: Stats;
    explainable: Stats;
    vetted: Stats;
    holds: { NO_SHARED_REASON: number };
    capacity: number;
    released: number;
    staffed: boolean;
    options: ReviewOption[];
  };
};
// Private links back to the viewer's own review. Never part of a Card.
export type ChangeCheck = {
  fact_id: string;
  label: string;
  summary: string;
  result: string;
};
export type MatchingCheck = {
  fact_id: string;
  revision: number;
  label: string;
  value: string;
  source_saved_at: string;
  confirmed_at: string;
  permitted_at: string;
  expires_at: string;
};
export type Explanation = {
  title:
    | "Shared direction"
    | "Everyday fit"
    | "Complementary qualities"
    | "Something to explore"
    | "Practicality"
    | "Why now";
  detail: string;
};
export type ProposalView = {
  // Only a mutual connection can offer chat or planning.
  contact_paused?: boolean;
  // Only an open, currently authorized offer includes these properties.
  matching_checks?: MatchingCheck[];
  explanation?: Explanation[];
  recheck_soon?: true;
  id: string;
  state: "open" | "connected" | "closed";
  expires_at: string;
  server_time: string;
  accepted: boolean;
  card: Card | null;
  own_card: Card | null;
  connection_id: string | null;
  used_changes: string[];
  change_checks: ChangeCheck[];
};
export type Introduction = {
  requests: { id: string; expires_at: string; confirmed: boolean }[];
  proposal: ProposalView | null;
};
const revision = z.number().int().nonnegative();
const expected_revisions = z.tuple([revision, revision]);
const member = z.string().regex(/^[A-J]$/);
export const recordWait = z.strictObject({
  actor: member,
  reviewed: z.literal(true),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  next_day: z.iso.date().nullable(),
});
export const requestReview = z.strictObject({
  members: z.tuple([member, member]),
  expected_revisions,
});
export const checkIntent = z.strictObject({ current: z.boolean() });
export const approval = z.strictObject({
  expected_revisions,
  review_version: revision,
});
export const hold = approval.extend({
  reason: z.enum(["clarify", "fit", "safety"]),
});
export const resolveHold = approval.extend({
  expired: z.literal(true).optional(),
});
export const decision = z.discriminatedUnion("decision", [
  z.strictObject({ decision: z.enum(["accept", "withdraw", "flag", "block"]) }),
  z.strictObject({
    decision: z.literal("pass"),
    reason: z.enum(["timing", "fit", "other"]).optional(),
  }),
  z.strictObject({
    decision: z.literal("report"),
    category: z.enum(["impersonation", "harassment", "scam", "other"]),
  }),
]);
