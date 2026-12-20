import { z } from "zod";
import { reportExamples } from "./interview";

const revision = z.number().int().positive();
const span = z.strictObject({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
});

const citation = z.strictObject({
  source_turn_id: z.uuid(),
  evidence_span: span,
  quote: z.string().min(1).max(500),
  field: z.enum([
    "running_day",
    "travel_limit",
    "relationship_intent",
    "availability",
    "planning",
    "boundary",
    ...reportExamples,
  ]),
});
function exactSpan({
  evidence_span: { start, end },
  quote,
}: z.infer<typeof citation>) {
  return (
    end - start === Array.from(quote).length && quote.normalize("NFC") === quote
  );
}

// Keep the original four properties readable on a legacy opening quote.
// New section citations must also identify a specific current source revision.
export const reportSource = citation
  .extend({
    fact_id: z.uuid(),
    occasion_id: z.uuid().optional(),
    source_revision: revision,
    source_expires_at: z.iso.datetime(),
    requirement: z.literal(true).optional(),
  })
  .refine(exactSpan);
export const citationSchema = z.union([
  reportSource,
  citation.refine(exactSpan),
]);
export type Evidence = z.infer<typeof citationSchema>;
export type ReportSource = z.infer<typeof reportSource>;

// Forgetting part of a mixed answer replaces the surviving spans with
// separate retained turns. Those spans still describe one occasion.
export function independent(left: ReportSource, right: ReportSource) {
  return (
    left.source_turn_id !== right.source_turn_id &&
    (left.occasion_id ?? left.source_turn_id) !==
      (right.occasion_id ?? right.source_turn_id)
  );
}

export const sectionTitles = {
  story: "Your story",
  vision: "Your relationship vision",
  communication: "Your communication style",
  needs: "Your emotional needs",
  strengths: "Your relationship strengths",
  requirements: "Your non-negotiables",
  preferences: "Your preferences",
  blind_spots: "Your potential blind spots",
  dynamics: "Your ideal relationship dynamics",
  learning: "What Shero is still learning",
} as const;
export type SectionKey = keyof typeof sectionTitles;
export const sectionKey = z.enum(Object.keys(sectionTitles) as SectionKey[]);
const observation = z.string().trim().min(1).max(500);
const question = z.string().trim().min(1).max(200);
const reportSection = z
  .strictObject({
    key: sectionKey,
    state: z.enum(["open", "supported", "removed"]),
    evidence: reportSource.array(),
    observation: observation.nullable(),
    kind: z
      .enum(["tentative", "requirement", "paraphrase", "question", "member"])
      .nullable(),
    question: question.nullable(),
    edited: z.boolean(),
  })
  .refine((s) => {
    if (s.state !== "supported")
      return (
        s.edited === (s.state === "removed") &&
        !s.evidence.length &&
        s.observation === null &&
        s.question === null &&
        s.kind === null
      );
    if (
      !s.evidence.length ||
      !s.observation ||
      !s.kind ||
      (s.edited && s.question !== null) ||
      (s.kind === "member") !== s.edited
    )
      return false;
    if (s.key === "requirements")
      return (
        s.evidence.every((e) => e.requirement) &&
        (s.edited || s.kind === "requirement")
      );
    if (s.kind === "requirement") return false;
    return (
      s.key !== "blind_spots" ||
      (s.evidence.length === 2 &&
        s.evidence[0].field === "planned_example" &&
        s.evidence[1].field === "spontaneous_example" &&
        independent(s.evidence[0], s.evidence[1]) &&
        (s.edited || s.kind === "question"))
    );
  });
export type ReportSection = z.infer<typeof reportSection>;
export const sectionsSchema = reportSection
  .array()
  .length(sectionKey.options.length)
  .refine((rows) => rows.every((row, i) => row.key === sectionKey.options[i]));
export const draftSchema = z.strictObject({
  schema_version: z.literal(2),
  evidence: citationSchema.nullable(),
  observation,
  question,
  sections: sectionsSchema,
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
    schema_version: 1 | 2;
    sections: ReportSection[];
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
