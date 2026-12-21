import { z } from "zod";

const actor = z.string().regex(/^[A-K]$/);
const channel = z.enum(["email", "phone"]);
const attempt = z.uuid();
const proof = z.string().min(1).max(128);
export const recoveryCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("request"), actor }),
  z.strictObject({ action: z.literal("inbox"), attempt, actor }),
  z.strictObject({ action: z.literal("review"), attempt }),
  z.strictObject({ action: z.literal("redeem"), attempt, proof }),
]);
export const contactCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("start"), channel }),
  z.strictObject({
    action: z.literal("inbox"),
    attempt,
    step: z.enum(["current", "replacement"]),
  }),
  z.strictObject({ action: z.literal("verify"), attempt, proof }),
  z.strictObject({ action: z.literal("confirm"), attempt, proof }),
]);
export const revokeSession = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("revoke"), id: z.uuid() }),
  z.strictObject({ action: z.literal("revoke_others") }),
]);

export type ContactChannel = z.infer<typeof channel>;
export type AccessView = {
  contacts: Record<ContactChannel, string>;
  sessions: {
    id: string;
    current: boolean;
    device: string;
    started_at: string;
  }[];
  history: { event: string; at: string }[];
  notices: { channel: ContactChannel; event: string; at: string }[];
};
export type AccessReply =
  | AccessView
  | { attempt: string }
  | { attempt: string; replacement: string }
  | { proof: string }
  | { requested: true }
  | { verified: true };
