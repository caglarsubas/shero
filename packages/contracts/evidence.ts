import { z } from "zod";
import { safetyInput, type signInConcern } from "./account";

const identifier = z.uuid().refine((id) => id === id.toLowerCase());
export const connectionReport = safetyInput.extend({
  connection_id: identifier,
  message_ids: z
    .array(identifier)
    .refine((ids) => new Set(ids).size === ids.length)
    .default([]),
  block_now: z.boolean().default(false),
});
export type Evidence = {
  connection_id: string;
  messages: { id: string; text: string; mine: boolean; sent_at: string }[];
};
type Summary = {
  id: string;
  category: z.infer<typeof safetyInput | typeof signInConcern>["category"];
  submitted_at: string;
};
export type Cases = { cases: Summary[] };
export type CaseDetail = Summary & {
  messages: {
    position: number;
    text: string;
    reporter: boolean;
    sent_at: string;
  }[];
};
