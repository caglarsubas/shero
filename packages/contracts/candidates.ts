import { z } from "zod";
import { fixtures } from "./setup";

export const genders = [
  "woman",
  "man",
  "nonbinary",
  "agender",
  "genderfluid",
] as const;
export const zones = ["central", "west", "east"] as const;
export const windows = {
  mon_evening: "Monday 6–8 pm",
  tue_evening: "Tuesday 6–8 pm",
  wed_evening: "Wednesday 6–8 pm",
  thu_evening: "Thursday 6–8 pm",
  fri_evening: "Friday 6–8 pm",
  fri_late: "Friday 8–10 pm",
  sat_morning: "Saturday 9–11 am",
  sat_afternoon: "Saturday 2–4 pm",
  sat_evening: "Saturday 6–8 pm",
  sun_morning: "Sunday 9–11 am",
  sun_afternoon: "Sunday 2–4 pm",
  sun_evening: "Sunday 6–8 pm",
} as const;
export type Gender = (typeof genders)[number];
export type Zone = (typeof zones)[number];
export type WindowKey = keyof typeof windows;

const age = z.int().min(18).max(120);
const distinct = (items: string[]) => new Set(items).size === items.length;
export const searchSettings = z
  .strictObject({
    gender: z.enum(genders),
    partners: z
      .array(z.enum(genders))
      .min(1)
      .max(genders.length)
      .refine(distinct),
    age,
    min_age: age,
    max_age: age,
    smokes: z.enum(["yes", "no", "unknown"]),
    home_zone: z.enum(zones),
    zones: z.array(z.enum(zones)).min(1).max(zones.length).refine(distinct),
    windows: z
      .array(z.enum(Object.keys(windows) as WindowKey[]))
      .min(1)
      .max(Object.keys(windows).length)
      .refine(distinct),
    windows_through: z.iso.date().nullable().optional(),
    time_zone: z.literal("America/New_York"),
  })
  .refine((row) => row.min_age <= row.max_age);

export type SearchSettings = z.infer<typeof searchSettings>;
export type CandidateSettings = {
  profile_revision: number;
  settings: SearchSettings | null;
};
export type MeetingChecks = {
  profile_revision: number;
  revision: string;
  checked_at: string;
  approved: { availability?: string; travel_limit?: string };
};
export const candidateInput = z.strictObject({
  expected_profile_revision: z.int().nonnegative(),
  expected_checks_revision: z.string().length(64).optional(),
  settings: searchSettings.nullable(),
});

export const cardSchema = z.strictObject({
  actor: z.string().regex(/^[A-J]$/),
  photos: z.array(z.enum(fixtures)).min(1).max(fixtures.length),
  portrait: z.array(z.string().min(1).max(160)),
  reasons: z.array(z.string().min(1).max(200)).min(1).max(2),
  difference: z.string().min(1).max(240).nullable(),
});
export type Card = z.infer<typeof cardSchema>;
