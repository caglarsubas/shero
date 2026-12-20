// Nothing here is member input. Both browser and deterministic provider use
// exactly this closed set of public synthetic samples.
export const samples = {
  commitment: {
    label: "Relationship goal",
    text: "I want a committed relationship.",
  },
  weekend: {
    label: "An ordinary weekend",
    text: "I run on Saturdays. On Sundays I work.",
  },
  travel: { label: "Travel time", text: "I can travel 20 minutes." },
  plans: { label: "Time to meet", text: "I can meet on weeknights." },
  boundary: { label: "A boundary", text: "I prefer a non-smoker." },
  example: { label: "A memory", text: "We talked over coffee." },
  coffee: {
    label: "A conversation over coffee",
    text: "I run on Saturdays. Over coffee I asked what mattered most. I feel understood when someone listens. I followed up after our walk. I booked a table a week ahead.",
  },
  picnic: {
    label: "An unplanned picnic",
    text: "I can meet on weeknights. I enjoyed an unplanned picnic. I want us to take turns planning dates. I am still deciding how often to meet.",
  },
  yes: { label: "Short yes", text: "Yes." },
  no: { label: "Short no", text: "No." },
  silence: { label: "Silence", text: "" },
  noise: { label: "Background noise", text: "" },
  failure: { label: "Recognition failure", text: "" },
  denied: { label: "Mic denied", text: "" },
  disconnect: { label: "Disconnect", text: "" },
} as const;
export type Sample = keyof typeof samples;
export const edits = {
  route: {
    label: "Remove running route",
    text: "Remove my running route but keep the weekend activity.",
  },
  travel_edit: {
    label: "Change travel time",
    text: "I can travel 30 minutes.",
  },
  saturday: { label: "Correct running day", text: "I run on Saturdays." },
  reflection: {
    label: "Edit private reflection",
    text: "I feel more comfortable when we agree on a time in advance.",
  },
} as const;
export type EditSample = keyof typeof edits;

export const voicePrompts: Record<string, string> = {
  goal: "What would you like dating to lead to right now?",
  week: "What would a good ordinary weekend look like?",
  boundaries: "Is there something you couldn’t compromise on?",
  plans: "When could you meet someone in the next two weeks?",
  travel: "How many minutes would you travel for a date?",
  depth:
    "You can skip this. You choose what anyone else sees. What made it easy to get to know someone in the past?",
  review: "Your answers are saved. Ready to review?",
  planning: "What would you want settled ahead of time?",
  limit: "Which travel limit should I use for a date?",
  running:
    "You mentioned running. When would you have time for a date in the next two weeks?",
  family:
    "I’ll keep those choices separate. What kind of relationship are you hoping for?",
  commitment:
    "You mentioned commitment. What would a good weekend together look like?",
};
export function promptClip(prompt: string) {
  const id = Object.keys(voicePrompts).find((k) => voicePrompts[k] === prompt);
  return id ? `/voice/prompt-${id}.mp3` : null;
}
export function sampleClip(sample: Sample | EditSample) {
  return ["failure", "denied", "disconnect"].includes(sample)
    ? null
    : `/voice/${sample}.mp3`;
}

export type VoiceState =
  | "idle"
  | "listening"
  | "thinking"
  | "missed"
  | "denied"
  | "disconnected"
  | "muted"
  | "interrupted"
  | "accepted";
