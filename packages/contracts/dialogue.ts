import { z } from "zod";
import { candidate } from "./interview";
import type { Topic } from "../domain/interview";

const reference = candidate
  .pick({ field: true, source_turn_id: true, evidence_span: true })
  .extend({
    field: z.enum(["running_day", "relationship_intent"]),
    source_revision: z.int().positive(),
  });
const option = z.strictObject({
  action: z.enum(["ask", "clarify", "reflect"]),
  prompt: z
    .string()
    .max(180)
    .regex(/^[^?\r\n]+\?$/),
});
export const dialogueReply = option.extend({
  topic: z.string().min(1).max(50),
  candidates: z.array(reference).max(1),
});
export type DialogueRequest = {
  topic: Topic;
  allowed: z.infer<typeof option>[];
  evidence: z.infer<typeof reference>[];
};
export interface DialogueAdapter {
  readonly version: string;
  propose(input: DialogueRequest): unknown;
}
