import type { DialogueAdapter } from "../contracts/dialogue";

// Choose a permitted reflection when the controller provides supporting
// evidence. Never receive free text, recordings, the profile or the report.
export const scriptedDialogue: DialogueAdapter = {
  version: "dialogue-actions-v1",
  propose({ topic, allowed, evidence }) {
    const selected = evidence.length
      ? allowed.find((option) => option.action === "reflect")
      : undefined;
    return {
      topic,
      ...(selected ?? allowed[0]),
      candidates: selected ? evidence : [],
    };
  },
};
