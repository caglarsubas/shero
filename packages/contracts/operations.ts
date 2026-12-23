import { z } from "zod";

const version = { expected_revision: z.int().nonnegative() };
export const serviceDecision = z.discriminatedUnion("action", [
  z.strictObject({
    ...version,
    action: z.literal("coverage"),
    primary: z.boolean(),
    backup: z.boolean(),
  }),
  z.strictObject({
    ...version,
    action: z.enum(["stop", "shutdown", "resume"]),
  }),
]);
const urgentReason = z.enum(["danger", "underage", "breach", "removal"]);
export const caseDecision = z.discriminatedUnion("action", [
  z.strictObject({
    ...version,
    action: z.literal("urgent"),
    reason: urgentReason,
  }),
  z.strictObject({
    ...version,
    action: z.enum([
      "acknowledge",
      "resolve",
      "uphold",
      "reverse",
      "handoff",
      "accept",
      "cancel",
    ]),
  }),
]);
export const appeal = z.strictObject(version);
export type UrgentReason = z.infer<typeof urgentReason>;
export type Stage =
  "open" | "acknowledged" | "resolved" | "appealed" | "upheld" | "reversed";
export type Task = {
  challenge_open?: boolean;
  id: string;
  revision: number;
  state: Stage;
  urgent_reason: UrgentReason | null;
  due_at: string;
  overdue: boolean;
  handoff_pending?: boolean;
};
export type Appeals = { reports: Pick<Task, "id" | "revision" | "state">[] };
export type Operations = {
  revision: number;
  primary: boolean;
  backup: boolean;
  mode: "running" | "coverage" | "incident" | "shutdown";
  service_open: boolean;
  unresolved: boolean;
  last_change: string | null;
  responder?: "primary" | "backup";
  tasks?: Task[];
  incoming?: Pick<Task, "id" | "revision" | "due_at">[];
};
