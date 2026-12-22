// Offline research only. These are separate questions: "what describes me?"
// and "which answers would I prefer in a partner?" Both need matching grants.
export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
export const topics = [
  "marriage",
  "children",
  "exclusivity",
  "running_day",
] as const;
export type Topic = (typeof topics)[number];
export type Answer = "Yes" | "No" | (typeof days)[number];

export type Evidence = {
  confirmedAt: number | null;
  matchingAt: number | null;
  sourceExpiresAt: number;
  matchingUntil: number | null;
  revoked: boolean;
};
export type PreferenceSheet = {
  owner: string;
  revision: number;
  entries: Partial<
    Record<Topic, Evidence & { accepts: Answer[]; weight: number }>
  >;
};
export type Member = {
  id: string;
  revision: number;
  facts: Partial<Record<Topic, Evidence & { value: Answer }>>;
  preferences: PreferenceSheet | null;
};

function timestamp(t: number | null): t is number {
  return t !== null && Number.isSafeInteger(t) && t >= 0;
}
export function current(e: Evidence, now: number) {
  return (
    e.revoked === false &&
    timestamp(now) &&
    timestamp(e.confirmedAt) &&
    timestamp(e.matchingAt) &&
    e.confirmedAt <= e.matchingAt &&
    e.matchingAt <= now &&
    timestamp(e.sourceExpiresAt) &&
    now < e.sourceExpiresAt &&
    (e.matchingUntil === null ||
      (timestamp(e.matchingUntil) && now < e.matchingUntil))
  );
}

export function isAnswer(topic: Topic, value: string): value is Answer {
  return topic === "running_day"
    ? days.some((day) => day === value)
    : topics.includes(topic) && (value === "Yes" || value === "No");
}

export type Fit = { lower: number; upper: number; coverage: number };
export function direction(
  chooser: Member,
  other: Member,
  now: number,
): Fit | null {
  const sheet = chooser.preferences;
  if (
    !sheet ||
    sheet.owner !== chooser.id ||
    sheet.revision !== chooser.revision
  )
    return null;
  let total = 0,
    matched = 0,
    unknown = 0;
  for (const topic of topics) {
    const pref = sheet.entries[topic];
    if (!pref || !current(pref, now)) continue;
    const { accepts, weight } = pref;
    if (
      !Number.isInteger(weight) ||
      weight < 1 ||
      weight > 5 ||
      !Array.isArray(accepts) ||
      !accepts.length ||
      !accepts.every((v) => isAnswer(topic, v)) ||
      new Set(accepts).size !== accepts.length
    )
      throw new Error("INVALID_PARTNER_PREFERENCE");
    total += weight;
    const fact = other.facts[topic];
    if (!fact || !current(fact, now) || !isAnswer(topic, fact.value))
      unknown += weight;
    else if (accepts.includes(fact.value)) matched += weight;
  }
  if (!total) return null;
  return {
    lower: matched / total,
    upper: (matched + unknown) / total,
    coverage: (total - unknown) / total,
  };
}

const harmonic = (x: number, y: number) =>
  x + y === 0 ? 0 : (2 * x * y) / (x + y);
export function reciprocal(a: Member, b: Member, now: number) {
  if (a.id === b.id) throw new Error("SELF_PAIR");
  const ab = direction(a, b, now),
    ba = direction(b, a, now);
  if (!ab?.coverage || !ba?.coverage)
    return { ab, ba, lower: 0, upper: 1, scored: false };
  return {
    ab,
    ba,
    scored: true,
    lower: harmonic(ab.lower, ba.lower),
    upper: harmonic(ab.upper, ba.upper),
  };
}
