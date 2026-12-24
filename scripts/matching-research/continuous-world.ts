// The stream is indexed by admission, never by a recycled roster position.
// Generate exogenous enrollment and withdrawals before running any policy.
import notes from "./adaptive-pilot/cases.json";
import type { Pair } from "./allocator";
import type { Schedule } from "./dynamic-fixtures";
import { pairOutcome } from "./multi-fixtures";
import { asOf, fixture } from "./preference-fixtures";
import { topics } from "./preferences";
import type { renewalWorld } from "./renewal-fixtures";
import { reviewRoster, type Conditions } from "./review-roster";
import { draws, n } from "./simulate";
import type { Regime, Signal } from "./uncertainty-fixtures";

const catalog = new Map(notes.cases.map((c) => [c.id, c.state]));
const weekMs = 7 * 86400000;

export function streamRoster(
  index: number,
  weeks: number,
  conditions: Conditions,
) {
  if (!Number.isSafeInteger(weeks) || weeks < 1)
    throw new Error("INVALID_WEEKS");
  const rows = reviewRoster(index, Math.min(11, weeks), conditions);
  const staff = draws("shero-continuous/staff", index);
  while (rows.length < weeks) {
    // Experiment 10 transfers are an intake-only grant. No new grant is
    // invented on a block boundary. Ordinary reviews continue every week.
    rows.push({
      base: conditions === "open" || staff(100) >= 15 ? 3 : 2,
      movable: false,
      standby: false,
      available: false,
    });
  }
  return rows;
}

// A fixed suffix is an offline stress intervention, never an input to a desk.
export type Intake = {
  variable: boolean;
  suffix?: { after: number; cap: 1 | 5 };
  // Independent post-dispatch volume path for offline repeats of the
  // variable-intake design. Preserve every draw up through the decision.
  redraw?: { after: number; replicate: number };
};
export function continuousWorld(
  index: number,
  regime: Regime,
  steps: number,
  intake?: Intake,
): ReturnType<typeof renewalWorld> {
  if (
    !Number.isSafeInteger(index) ||
    index < 0 ||
    !Number.isSafeInteger(steps) ||
    steps < 1 ||
    !["correlated", "stress"].includes(regime)
  )
    throw new Error("INVALID_STREAM");
  const random = (key: string) => draws(`shero-continuous/v1/${key}`, index);
  if (
    intake?.suffix &&
    (!Number.isSafeInteger(intake.suffix.after) ||
      intake.suffix.after < 0 ||
      intake.suffix.after >= steps ||
      ![1, 5].includes(intake.suffix.cap))
  )
    throw new Error("INVALID_INTAKE_SUFFIX");
  const redraw = intake?.redraw;
  if (
    redraw &&
    (!intake?.variable ||
      intake.suffix ||
      !Number.isSafeInteger(redraw.after) ||
      redraw.after < 0 ||
      redraw.after >= steps - 1 ||
      !Number.isSafeInteger(redraw.replicate) ||
      redraw.replicate < 0)
  )
    throw new Error("INVALID_INTAKE_REDRAW");
  const volume = random("volume");
  const alternate = redraw
    ? random(`intake33/${redraw.after}/${redraw.replicate}`)
    : undefined;
  const admit = random("admit"),
    calendar = random("calendar"),
    exit = random("exit"),
    renew = random("renew"),
    shock = random("shock"),
    group = random("group"),
    link = random("compatible"),
    language = random("member");
  const stress = regime === "stress";
  const tape: Schedule = {
    arrival: [],
    initialWaitHours: [],
    weeks: [],
    continuous: true,
  };
  const context: Signal[] = [],
    compatible: Pair[] = [],
    present = new Set<number>();
  const lastReady: number[] = [],
    intent: number[] = [],
    masks: number[] = [];
  const weeks: ReturnType<typeof renewalWorld>["weeks"] = [];
  const visible: ReturnType<typeof renewalWorld>["pool"]["visible"] = [];
  const pairs: Map<string, number>[] = [];
  const pairKey = (a: number, b: number) =>
    `${Math.min(a, b)}/${Math.max(a, b)}`;
  function note(type: string, code: number, style: number) {
    const s = catalog.get(`${type + (9 + style)}-${code}`);
    if (!s) throw new Error("MISSING_NOTE");
    return s;
  }
  for (let t = 0; t < steps; t++) {
    const groups = Array.from({ length: 8 }, () => ({
      withdraw: group(100) < (stress ? 7 : 3),
      block: group(100) < (stress ? 24 : 12),
      cancel: group(100) < (stress ? 10 : 5),
    }));
    const withdrawals: number[] = [],
      reconfirmed: number[] = [],
      cancellations: number[] = [];
    for (const id of present) {
      if (exit(100) < (stress ? 4 : 2) || groups[context[id].group].withdraw) {
        withdrawals.push(id);
        present.delete(id);
      }
    }
    // The original three-person limit remains the default. A separate draw
    // varies arrivals without advancing any earlier simulation stream.
    // A meeting ends matching but never changes another arm's intake.
    const limit =
      intake?.suffix && t > intake.suffix.after
        ? intake.suffix.cap
        : intake?.variable
          ? (redraw && alternate && t > redraw.after ? alternate : volume)(2)
            ? 1
            : 5
          : 3;
    const incoming = Math.min(t ? limit : 12, n - present.size);
    for (let i = 0; i < incoming; i++) {
      const id = context.length;
      tape.arrival.push(t);
      tape.initialWaitHours.push(t ? 0 : Math.floor(((11 - i) * 336) / 12));
      context.push({ group: admit(8), constrained: admit(2) === 0 });
      for (const a of present)
        if (link(100) < 24) compatible.push({ a, b: id });
      present.add(id);
    }
    const slots = Array<number>(context.length).fill(0),
      members: string[] = [];
    for (const id of present) {
      const { group: g, constrained: one } = context[id],
        shared = groups[g];
      if (!masks[id] || calendar(2)) {
        const x = calendar(6),
          y = (x + 1 + calendar(5)) % 6;
        masks[id] = (1 << x) | (one ? 0 : 1 << y);
      }
      if (!shared.block) slots[id] = masks[id];
      const rate = lastReady[id] === t - 1 ? (one ? 78 : 95) : one ? 50 : 72;
      const ready =
        tape.arrival[id] === t || renew(100) < rate - (stress ? 10 : 0);
      if (ready) lastReady[id] = t;
      if (
        tape.arrival[id] === t ||
        (ready && renew(100) < [99, 78, 35][intent[id]])
      )
        reconfirmed.push(id);
      if (
        shock(100) < (one ? (stress ? 32 : 20) : stress ? 9 : 4) ||
        shared.cancel
      )
        cancellations.push(id);
      intent[id] = language(3);
      members[id] = note("r", intent[id], language(3));
    }
    const possible = compatible.filter(({ a, b }) => slots[a] && slots[b]);
    weeks.push({ slots, possible });
    tape.weeks.push({
      withdrawals,
      reconfirmed,
      cancellations,
      edges: possible.filter(({ a, b }) => slots[a] & slots[b]),
    });
    const codes = new Map<string, number>();
    pairs.push(codes);
    for (const { a, b } of possible) codes.set(pairKey(a, b), language(24));
    visible.push({
      members,
      pair(a, b) {
        const code = codes.get(pairKey(a, b));
        if (code === undefined) throw new Error("MISSING_PAIR_NOTE");
        return note("p", code % 8, Math.floor(code / 8));
      },
    });
  }
  // Every fixture variant, including the earlier control arms, must
  // use the same stable identifiers and the same intake-time grants.
  const profiles: ReturnType<typeof fixture> = {
    people: [],
    equal: [],
    masked: [],
    shuffled: [],
    optOut: [],
    subject: index % n,
  };
  for (let start = 0; start < context.length; start += n) {
    const batch = fixture(start ? 1000000 + index * 1000 + start / n : index);
    for (const [i, p] of batch.people
      .slice(0, context.length - start)
      .entries()) {
      const pos = start + i,
        time = asOf + tape.arrival[pos] * weekMs;
      const id = `stream-${pos}`;
      for (const m of [p, batch.equal[i], batch.masked[i], batch.shuffled[i]]) {
        m.id = id;
        if (!m.preferences) throw new Error("MISSING_PROFILE");
        m.preferences.owner = id;
        for (const k of topics)
          for (const grant of [m.facts[k], m.preferences.entries[k]]) {
            if (!grant) throw new Error("MISSING_GRANT");
            grant.confirmedAt = time - 2000;
            grant.matchingAt = time - 1000;
            grant.sourceExpiresAt = time + 104 * weekMs;
          }
      }
      profiles.people.push(p);
      profiles.equal.push(batch.equal[i]);
      profiles.masked.push(batch.masked[i]);
      profiles.shuffled.push(batch.shuffled[i]);
      profiles.optOut.push(
        pos === profiles.subject ? { ...p, preferences: null, facts: {} } : p,
      );
    }
  }
  const { people } = profiles;
  const w = {
    tape,
    profiles,
    context,
    // The fixed-cohort uncertainty diagnostics have no stream analogue.
    get full(): never {
      throw new Error("FIXED_COHORT_ONLY");
    },
    get diagnostics(): never {
      throw new Error("FIXED_COHORT_ONLY");
    },
  };
  return {
    compatible,
    weeks,
    pool: {
      w,
      visible,
      resolve(t, a, b) {
        const key = pairKey(a, b),
          code = pairs[t]?.get(key);
        if (code === undefined) throw new Error("MISSING_OFFER");
        return pairOutcome(
          people,
          Math.min(a, b),
          Math.max(a, b),
          code % 8,
          random(`offer/${t}/${key}`),
          new Set(tape.weeks[t].cancellations),
        );
      },
    },
  };
}
