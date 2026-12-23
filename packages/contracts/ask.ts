import { z } from "zod";
import type { confirmInput, revokeInput, sharingInput } from "./interview";
import type { Planning } from "./meetings";
import type { VenuePreference } from "./venue";

// Each browser read must leave time for transport and a current permission
// projection even if the classifier spends its entire budget in the queue.
export const ASK_READ_MS = 10_000;
export const ASK_CLASSIFICATION_MS = ASK_READ_MS - 2_000;

export const askInput = z
  .strictObject({
    request_id: z.uuid(),
    refresh: z.literal(true).optional(),
    input_mode: z.enum(["text", "voice"]),
    text: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .regex(/^[^\p{Cc}\u2028\u2029]*$/u),
    context_ref: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    expected_revision: z.int().nonnegative().optional(),
  })
  .refine(
    (v) =>
      (v.context_ref === undefined) === (v.expected_revision === undefined),
  );
export type AskInput = z.infer<typeof askInput>;

export const askTitles = {
  J01: "Joining in DC",
  J02: "My checks",
  J03: "My interview",
  J04: "My sharing",
  J05: "My search",
  J06: "This introduction",
  J07: "A conversation starter",
  J08: "My date draft",
  J09: "Plan access",
  J10: "Quieter places",
  J11: "Pause search",
  J12: "Friend invitations",
  J13: "Help and safety",
  J14: "My disclosures",
  J15: "Pilot costs",
} as const;
export type Journey = keyof typeof askTitles;

export type AskOption = {
  label: string;
  text: string;
  context_ref: string;
  expected_revision: number;
};

// These are data for the existing member controls, never tool calls.
// Only explicit confirmation in the app can issue one of these commands.
export type AskDecision = {
  label: string;
  wording: string;
} & (
  | { path: "me/profile/sharing"; body: z.infer<typeof sharingInput> }
  | { path: "me/profile/confirm"; body: z.infer<typeof confirmInput> }
  | { path: "me/permissions/revoke"; body: z.infer<typeof revokeInput> }
);

export type AskResult = {
  router?: "engine" | "local" | "fallback";
  recheck_text?: string;
  request_id: string;
  journey: Journey | null;
  kind: "answer" | "draft" | "decision" | "clarify" | "unavailable";
  title: string;
  scope: string;
  lines: string[];
  direct?: string;
  expires_at?: string;
  server_time?: string;
  context_ref?: string;
  expected_revision?: number;
  options?: AskOption[];
  sharing?: {
    label: string;
    wording: string | null;
    matching: boolean;
    matching_status: string;
    matching_until: string | null;
    sharing_until: string | null;
    source_expires_at: string;
  };
  decision?: AskDecision;
  alternative?: AskDecision;
  unchanged_travel_minutes?: number;
  travel?: { minutes: number; expected_profile_revision: number; text: string };
  reportFirst?: boolean;
  deliveries?: {
    date: string;
    entries: { ordinal: number; audience: string; contents: string }[];
  }[];
  draft?: string;
  connection_id?: string;
  venue?: VenuePreference;
  planning?: Pick<
    Planning,
    "revision" | "windows" | "state" | "zones" | "offered"
  > & { selected_zone?: Planning["zones"][number] };
};
