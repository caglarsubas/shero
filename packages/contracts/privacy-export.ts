import { z } from "zod";
import type { Field } from "./interview";

export const exportAuthentication = z.strictObject({
  purpose: z.enum(["request", "download"]),
  actor: z.string().regex(/^[A-J]$/),
});
export const exportConfirmation = z.strictObject({ challenge: z.uuid() });

export type ExportChallenge = { challenge: string; expires_at: string };
export type ExportStatus = {
  state: "idle" | "queued" | "ready" | "expired" | "downloaded";
  expires_at: string | null;
};

// This is an allowlist, not a serialized account, report or profile response.
export type PersonalExport = {
  generated_at: string;
  account: { paused: boolean };
  permissions: {
    processing: boolean;
    report: boolean;
    voice: boolean;
    research: boolean;
    reminders: boolean;
  };
  matching: {
    field: Field;
    value: string;
    strength: "requirement" | "preference";
  }[];
  portrait: string[];
};
