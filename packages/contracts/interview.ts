import { z } from "zod";
import type { VoiceState } from "./voice";

// Closed first-person examples may support the optional owner report only.
export const reportExamples = [
  "conversation_example",
  "listening_need",
  "follow_up",
  "planned_example",
  "spontaneous_example",
  "shared_decisions",
  "open_question",
] as const;
export const fields = z.enum([
  ...reportExamples,
  "relationship_intent",
  "running_day",
  "working_day",
  "travel_limit",
  "availability",
  "planning",
  "marriage",
  "children",
  "exclusivity",
  "route",
  "boundary",
  "example",
  "intent_response",
  "week_response",
  "boundary_response",
  "plans_response",
  "travel_response",
  "story_response",
]);
export type Field = z.infer<typeof fields>;
export type Interview = {
  id: string;
  revision: number;
  // Submitted steps only. Pauses and capture transitions change revision independently.
  turn_count: number;
  status: "active" | "paused" | "finished";
  mode: "text" | "voice";
  capture_id: string | null;
  voice_state: VoiceState;
  voice_seconds: number;
  voice_remaining_seconds: number;
  caption: string | null;
  misses: number;
  elapsed_seconds: number;
  topic: string;
  prompt: string;
  prompt_context: string | null;
  progress: {
    topic: string;
    status: "answered" | "skipped" | "open";
  }[];
  last_answer: string | null;
  skipped: string[];
  core_complete: boolean;
  extended: boolean;
  active_seconds: number;
  active_clock_running: boolean;
  notice: string | null;
};

export const candidate = z.strictObject({
  field: fields,
  value: z.string().min(1).max(500),
  source_turn_id: z.uuid(),
  evidence_span: z.strictObject({
    start: z.int().nonnegative(),
    end: z.int().positive(),
  }),
  quote: z.string().min(1).max(500),
});
export type Candidate = z.infer<typeof candidate>;

const strength = z.enum(["preference", "requirement"]);
export type Fact = Candidate & {
  occasion_id?: string;
  fact_id: string;
  source_saved_at: string;
  source_expires_at: string;
  matching_until: string | null;
  sharing_until: string | null;
  matching_expired: boolean;
  sharing_expired: boolean;
  revision: number;
  label: string;
  confirmed: boolean;
  confirmed_at: string | null;
  strength: z.infer<typeof strength>;
  use_for_matching: boolean;
  share_allowed: boolean;
  approved_wording: string | null;
  suggested_wording: string | null;
  can_match: boolean;
  private_only: boolean;
  uncertain: boolean;
};
export type Profile = {
  today_dc?: string;
  profile_revision: number;
  review: {
    facts: Fact[];
    confirmed_fact_ids: string[];
    pending_fact_ids: string[];
    missing_required: string[];
    portrait: string[];
    matching: string[];
    skipped: string[];
    uncertain: string[];
  };
};
export type Change = {
  fact_id: string;
  field: Field;
  before: string | null;
  after: string;
  source_turn_id: string | null;
  affected_outputs: string[];
};
export type Preview = {
  edit_id: string;
  base_profile_revision: number;
  changes: Change[];
  affected_outputs: string[];
  permissions_changed: boolean;
};

const revision = z.int().nonnegative();
export const empty = z.strictObject({});
const turnBase = {
  client_turn_id: z.uuid(),
  mode: z.literal("text"),
  expected_interview_revision: revision.optional(),
};
export const turnInput = z.union([
  z.strictObject({ ...turnBase, text: z.string().trim().min(1).max(500) }),
  z.strictObject({ ...turnBase, skip: z.literal(true) }),
  z.strictObject({ ...turnBase, extend: z.literal(true) }),
  z.strictObject({ ...turnBase, revisit: z.string().min(1).max(50) }),
]);
export const finishInput = z.strictObject({
  expected_interview_revision: revision,
  request_private_report: z.boolean(),
});
// A deadline can change the effective permissions without a profile edit.
// Compare the choices seen in the preview independently of the desired edit.
const expectedUses = z.strictObject({
  matching: z.boolean(),
  sharing: z.boolean(),
});
export const confirmInput = z.strictObject({
  expected_profile_revision: revision,
  facts: z
    .array(
      z.strictObject({
        fact_id: z.uuid(),
        expected_uses: expectedUses.optional(),
        strength,
        use_for_matching: z.boolean(),
        share_allowed: z.boolean(),
        approved_wording: z.string().max(160).nullish(),
        // Inclusive DC days. Omit to retain an active deadline, null to clear it.
        matching_end: z.iso.date().nullish(),
        sharing_end: z.iso.date().nullish(),
      }),
    )
    .min(1)
    .max(50),
});
export const essentialFields = [
  "relationship_intent",
  "availability",
  "travel_limit",
] as const;

export const matchingInput = z.strictObject({
  expected_profile_revision: revision,
  changes: z
    .array(
      z.strictObject({
        fact_id: z.uuid(),
        expected_uses: expectedUses.optional(),
        allowed: z.boolean(),
      }),
    )
    .min(1)
    .max(essentialFields.length),
});

export const sharingInput = z.strictObject({
  expected_profile_revision: revision,
  fact_id: z.uuid(),
  expected_uses: expectedUses.optional(),
  approved_wording: z.string().min(1).max(160),
  sharing_end: z.iso.date().nullish(),
});

export const revokeInput = z.strictObject({
  expected_profile_revision: revision.optional(),
  fact_id: z.uuid(),
  expected_uses: expectedUses.optional(),
  purpose: z.enum(["matching", "sharing"]),
});
export const forgetInput = z.strictObject({
  fact_id: z.uuid(),
  expected_profile_revision: revision,
});
export const previewInput = z.strictObject({
  route_action: z.enum(["hide", "forget"]).optional(),
  expected_profile_revision: revision,
  text: z.string().trim().min(1).max(500),
});
export const applyInput = z.strictObject({
  expected_profile_revision: revision,
  fact_ids: z.array(z.uuid()).min(1).max(50),
});

const sample = z.enum([
  "yes",
  "no",
  "commitment",
  "weekend",
  "travel",
  "plans",
  "boundary",
  "example",
  "coffee",
  "picnic",
  "silence",
  "noise",
  "failure",
  "denied",
  "disconnect",
]);
export type VoiceRecovery = Interview & {
  resolution: "saved" | "draft" | "changed";
};

export const voiceCommand = z.union([
  z.strictObject({
    action: z.literal("recover"),
    capture_id: z.uuid(),
    expected_interview_revision: revision,
  }),
  z.strictObject({
    action: z.literal("start"),
    expected_interview_revision: revision,
  }),
  z.strictObject({
    action: z.enum(["partial", "final"]),
    capture_id: z.uuid(),
    expected_interview_revision: revision.optional(),
    sample,
  }),
  z.strictObject({
    action: z.literal("processing"),
    capture_id: z.uuid(),
    expected_interview_revision: revision.optional(),
  }),
  z.strictObject({
    action: z.enum(["mute", "interrupt", "text"]),
    capture_id: z.uuid().optional(),
    expected_interview_revision: revision.optional(),
  }),
]);
export const voiceEdit = z.strictObject({
  sample: z.enum(["route", "travel_edit", "saturday", "reflection"]),
});
