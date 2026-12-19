import { z } from "zod";
import { zones, type Zone } from "./candidates";

export type Choice = { window: string; venue: string };
export type Venue = { id: string; name: string; detail: string; zone: Zone };
export type Planning = {
  revision: number;
  windows: { id: string; label: string; week: 1 | 2 }[];
  zones: Zone[];
  offered: { windows: string[]; zones: Zone[] } | null;
  state: "empty" | "waiting" | "no_overlap" | "options" | "agreed";
  shared_windows: string[];
  shared_zones: Zone[];
  venues: Venue[];
  suggestion: Choice | null;
  suggested_by_me: boolean;
  agreed: Choice | null;
  agreed_label: string | null;
  in_progress: boolean;
  reminder: boolean;
  alerts_allowed: boolean;
  quiet_first: boolean;
};

const attendance = z.enum(["yes", "planning", "rescheduled", "no", "skip"]);
const secondAttendance = z.enum(["yes", "not_yet", "no", "skip"]);
const again = z.enum(["yes", "no", "unsure", "skip"]);
const quiet = z.enum(["prefer", "require"]);
export type Attendance = z.infer<typeof attendance>;
export type SecondAttendance = z.infer<typeof secondAttendance>;
export type Again = z.infer<typeof again>;
export type Quiet = z.infer<typeof quiet>;
export type CheckIn = {
  revision: number;
  earliest_date: string;
  today: string;
  attendance: Attendance | null;
  met_on: string | null;
  second_attendance: SecondAttendance | null;
  second_met_on: string | null;
  again: Again | null;
  impression: string | null;
  suggestion: "pending" | "dismissed" | null;
  quiet: Quiet | null;
};

const revision = { expected_revision: z.int().nonnegative() };
const distinct = (items: string[]) => new Set(items).size === items.length;
const windowId = z.iso.datetime();
export const planCommand = z.discriminatedUnion("action", [
  z.strictObject({
    ...revision,
    action: z.literal("offer"),
    windows: z.array(windowId).min(1).max(14).refine(distinct),
    zones: z.array(z.enum(zones)).min(1).max(zones.length).refine(distinct),
  }),
  z.strictObject({
    ...revision,
    action: z.literal("suggest"),
    window: windowId,
    venue: z.string().min(1).max(40),
  }),
  z.strictObject({
    ...revision,
    action: z.enum(["cancel", "agree", "decline"]),
  }),
  z.strictObject({
    ...revision,
    action: z.literal("reminder"),
    allowed: z.boolean(),
  }),
]);

export const outcomeCommand = z.discriminatedUnion("action", [
  z
    .strictObject({
      ...revision,
      action: z.literal("attendance"),
      attendance,
      met_on: z.iso.date().optional(),
    })
    .refine((input) => (input.attendance === "yes") === !!input.met_on),
  z
    .strictObject({
      ...revision,
      action: z.literal("second"),
      second_attendance: secondAttendance,
      second_met_on: z.iso.date().optional(),
    })
    .refine(
      (input) => (input.second_attendance === "yes") === !!input.second_met_on,
    ),
  z.strictObject({ ...revision, action: z.literal("forget_second") }),
  z.strictObject({
    ...revision,
    action: z.literal("feedback"),
    again,
    impression: z
      .string()
      .trim()
      .max(240)
      .regex(/^[^\p{Cc}\u2028\u2029]*$/u)
      .optional(),
  }),
  z.strictObject({ ...revision, action: z.enum(["approve", "revise"]), quiet }),
  z.strictObject({ ...revision, action: z.enum(["dismiss", "forget"]) }),
]);
