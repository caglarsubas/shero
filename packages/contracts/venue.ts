import { z } from "zod";
import type { Quiet } from "./meetings";

export type VenuePreference = { revision: number; quiet: Quiet | null };
export const changeVenue = z.strictObject({
  expected_revision: z.int().nonnegative(),
  quiet: z.enum(["prefer", "require"]).nullable(),
});
