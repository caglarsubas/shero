import { z } from "zod";

const revision = z.number().int().positive();
const span = z.strictObject({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
});

export const citationSchema = z
  .strictObject({
    source_turn_id: z.uuid(),
    evidence_span: span,
    quote: z.string().min(1),
    field: z.enum([
      "running_day",
      "travel_limit",
      "relationship_intent",
      "availability",
      "planning",
    ]),
  })
  .refine(
    ({ evidence_span: { start, end }, quote }) =>
      end - start === Array.from(quote).length &&
      quote.normalize("NFC") === quote,
  );

export type Evidence = {
  source_turn_id: string;
  evidence_span: { start: number; end: number };
  quote: string;
  field: string;
};

export const draftSchema = z.strictObject({
  evidence: citationSchema.nullable(),
  observation: z.string().min(1).max(500),
  question: z.string().min(1).max(200),
});

export type Draft = z.infer<typeof draftSchema>;

export const reportEvent = z.strictObject({
  event_id: z.uuid(),
  event_type: z.literal("report.requested"),
  schema_version: z.literal(1),
  aggregate_id: z.uuid(),
  aggregate_version: revision,
  occurred_at: z.date(),
  correlation_id: z.uuid(),
});

export type ReportEvent = z.infer<typeof reportEvent>;
export const reportState = z.enum([
  "queued",
  "assembling",
  "drafting",
  "checking",
  "ready",
  "failed",
  "timed_out",
]);
export type ReportState = z.infer<typeof reportState>;
export type Report = {
  report_revision: number;
  attempt: number;
  state: ReportState;
  delayed: boolean;
  elapsed_seconds: number;
  next_action: "read" | "wait" | "retry" | "budget_hold";
  source_changed: boolean;
  content: {
    quote: string | null;
    observation: string;
    question: string;
    edited: boolean;
  } | null;
};

export const retryRequest = z.strictObject({
  report_revision: revision,
  attempt: revision,
});
export const expectedReport = z.strictObject({
  expected_report_revision: revision,
});
export const editReport = expectedReport.extend({
  text: z.string().trim().normalize().min(1).max(500),
});
export type ReportPreview = {
  edit_id: string;
  base_report_revision: number;
  before: string;
  after: string;
};
