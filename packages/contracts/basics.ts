import { z } from "zod";

// The selected sentences are also the evidence. No hidden defaults or grants.
export const options = {
  intent: ["I want a committed relationship.", "I don't want commitment."],
  availability: [
    "I can meet on weeknights.",
    "I can meet on weekends.",
    "I can meet on weekdays.",
  ],
  travel: [
    "I can travel 10 minutes.",
    "I can travel 20 minutes.",
    "I can travel 30 minutes.",
    "I can travel 45 minutes.",
  ],
} as const;

export const basicsInput = z.strictObject({
  client_turn_id: z.uuid(),
  basics: z
    .strictObject({
      intent: z.enum(options.intent).optional(),
      availability: z.enum(options.availability).optional(),
      travel: z.enum(options.travel).optional(),
    })
    .refine((choices) => Object.values(choices).some(Boolean)),
});
