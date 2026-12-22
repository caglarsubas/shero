import {
  days,
  topics,
  type Member,
  type Answer,
  type Evidence,
  type PreferenceSheet,
} from "./preferences";
import { draws, n } from "./simulate";

export const asOf = Date.UTC(2026, 11, 20);
const grant: Evidence = {
  confirmedAt: asOf - 2000,
  matchingAt: asOf - 1000,
  sourceExpiresAt: asOf + 90 * 86400000,
  matchingUntil: null,
  revoked: false,
};

// Each profile supplies its own answers AND independent requests for a partner.
// These artificial, complete records never come from the app or an interview.
type Complete = Member & {
  facts: Required<Member["facts"]>;
  preferences: PreferenceSheet & {
    entries: Required<PreferenceSheet["entries"]>;
  };
};

export function fixture(index: number) {
  const draw = draws("shero-preferences-v1", index);
  const control = draws("shero-controls-v1", index);
  function shuffle<T>(values: readonly T[], rng = draw) {
    const copy = [...values];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = rng(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  const yesNo = (): Answer => (draw(2) ? "Yes" : "No");
  const people = Array.from({ length: n }, (_, i): Complete => {
    const id = `fictional-${i}`;
    const facts = {} as Complete["facts"];
    const entries = {} as Complete["preferences"]["entries"];
    const weights = shuffle([1, 2, 3, 4]);
    for (const [j, topic] of topics.entries()) {
      facts[topic] = {
        ...grant,
        value: topic === "running_day" ? days[draw(7)] : yesNo(),
      };
      const accepts =
        topic === "running_day" ? shuffle(days).slice(0, 3) : [yesNo()];
      entries[topic] = { ...grant, weight: weights[j], accepts };
    }
    return {
      id,
      revision: 1,
      facts,
      preferences: { owner: id, revision: 1, entries },
    };
  });
  // Counterfactual controls only modify what the allocator can observe.
  const reweight = (p: Complete, weights: number[]): Member => {
    const entries = { ...p.preferences.entries };
    for (const [j, t] of topics.entries())
      entries[t] = { ...entries[t], weight: weights[j] };
    return { ...p, preferences: { ...p.preferences, entries } };
  };
  const equal = people.map((p) => reweight(p, [1, 1, 1, 1]));
  const shuffled = people.map((p) =>
    reweight(
      p,
      shuffle(
        topics.map((t) => p.preferences.entries[t].weight),
        control,
      ),
    ),
  );
  const masked = people.map((p) => {
    const t = topics[control(topics.length)];
    return {
      ...p,
      facts: { ...p.facts, [t]: { ...p.facts[t], revoked: true } },
    };
  });
  // One subject per world, balanced across wait positions over 200 pools.
  const subject = index % n;
  const optOut = people.map((p, i) =>
    i !== subject ? p : { ...p, preferences: null, facts: {} },
  );
  return { people, equal, shuffled, masked, optOut, subject };
}

// Separate evaluator. Always use the original fictional answers, including
// when testing a masked/opt-out scorer. This is only possible in simulation.
export function pointsFor(p: Complete, q: Complete, equal = false) {
  let points = 0;
  for (const t of topics) {
    const pref = p.preferences.entries[t];
    if (pref.accepts.includes(q.facts[t].value))
      points += equal ? 25 : 10 * pref.weight;
  }
  return points;
}
export function satisfaction(a: Complete, b: Complete, equal = false) {
  return Math.min(pointsFor(a, b, equal), pointsFor(b, a, equal));
}
