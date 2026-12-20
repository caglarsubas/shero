import { promptClip } from "../contracts/voice";

export interface SpeechSynthesis {
  readonly version: string;
  render(prompt: string): string | null;
}

// Local playback is limited to generated assets for reviewed prompts. An
// unsupported question, different recording or provider outage stays text-only.
export const scriptedSynthesis: SpeechSynthesis = {
  version: "prompt-clips-v1",
  render: promptClip,
};

export function synthesizePrompt(
  prompt: string,
  adapter: SpeechSynthesis = scriptedSynthesis,
) {
  const expected = promptClip(prompt);
  if (!expected) return null;
  try {
    return adapter.render(prompt) === expected ? expected : null;
  } catch {
    return null;
  }
}
