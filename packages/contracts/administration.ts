import { z } from "zod";

const actor = z.enum(["reviewer", "reviewer2", "safety", "backup"]);
const version = { expected_revision: z.int().nonnegative() };
export const settingsInput = z.strictObject({
  batch_limit: z.int().min(1).max(5),
  reviewer: z.enum(["reviewer", "reviewer2"]),
  releases: z.boolean(),
  opens: z.int().min(0).max(23),
  closes: z.int().min(1).max(24),
});
export const administrationInput = z.discriminatedUnion("action", [
  settingsInput.extend({ ...version, action: z.literal("settings") }),
  z.strictObject({
    ...version,
    action: z.literal("rollback"),
    version: z.int().nonnegative(),
  }),
  z.strictObject({
    ...version,
    action: z.literal("access"),
    actor,
    hours: z.literal([0, 1, 8, 24, 168]),
  }),
  z.strictObject({
    ...version,
    action: z.literal("shift"),
    actor: z.enum(["safety", "backup"]),
    starts_at: z.iso.datetime({ offset: true }),
    ends_at: z.iso.datetime({ offset: true }),
  }),
]);
export type StaffActor = z.infer<typeof actor>;
export type ServiceSettings = z.infer<typeof settingsInput>;
export type AdminCommand = z.infer<typeof administrationInput>;
export type Administration = {
  revision: number;
  now: string;
  settings: ServiceSettings;
  assigned: boolean;
  released: number;
  service_open: boolean;
  staff: Array<{
    actor: StaffActor;
    active: boolean;
    expires_at: string;
    starts_at: string | null;
    ends_at: string | null;
    on_duty: boolean;
    last_access: string | null;
  }>;
  history: Array<{
    version: number;
    action: AdminCommand["action"] | "initial";
    actor: StaffActor | null;
    at: string;
    settings: ServiceSettings;
    changed_by: string;
    detail: string;
  }>;
};
export type ServiceHours = {
  opens: number;
  closes: number;
  service_open: boolean;
};
