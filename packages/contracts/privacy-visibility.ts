import { z } from "zod";
import type { Fixture } from "./setup";

const version = z.int().nonnegative();
export const setVisibility = z.strictObject({
  version,
  incognito: z.boolean(),
});
export const audienceChoice = z.strictObject({
  version,
  id: z.uuid(),
  preview: z.string().regex(/^[a-f0-9]{64}$/),
  approved: z.boolean(),
});

export type Visibility = {
  incognito: boolean;
  version: number;
  pending: {
    id: string;
    preview: string;
    photos: Fixture[];
    wording: string[];
    conditional: string[];
    expires_at: string;
    approved: boolean;
  }[];
  history: {
    receipt: string;
    delivered_at: string;
    audience: "member" | "reviewer";
    photos: number;
    items: string[];
  }[];
};
