import {
  estimate,
  stratum,
  type Forecast,
  type Instrument,
  type Limits,
} from "./counterfactual-model";
import { currentFacts, memberHistory } from "./counterfactual-state";
import type { Candidate, StreamDesign, StreamPolicy } from "./continuous-trial";
import type { Assignment } from "./shared-replay";

export const methods = [
  "membersOnly",
  "arrivalsOnly",
  "jointRisk",
  "counterfactual",
] as const;
export type Method = (typeof methods)[number] | "deadlineReserve";

// No gain offsets a person's added risk. In particular, a reduction in
// somebody else's repeat probability cannot pay for crossing this limit.
export function review(
  p: Forecast,
  limits: Limits,
  method: Method,
  deadlineOpen = true,
) {
  const probability = (x: number) => Number.isFinite(x) && x >= 0 && x <= 1;
  if (
    (!methods.some((x) => x === method) && method !== "deadlineReserve") ||
    !p.members.length ||
    ![
      limits.member,
      limits.access,
      limits.future,
      limits.futureRepeat,
      limits.benefit,
      p.futureRepeat,
      p.futureAccess,
    ].every(probability) ||
    !p.members.every((m) =>
      [
        m.added,
        m.prevented,
        m.withRequest,
        m.withoutRequest,
        m.access,
        m.benefit,
        Math.abs(m.change),
      ].every(probability),
    )
  )
    throw new Error("INVALID_REVIEW");
  if (method !== "arrivalsOnly") {
    for (const m of p.members) {
      if (m.added > limits.member)
        return { block: "member" as const, id: m.id, rank: -1 };
      if (m.access > limits.access)
        return { block: "access" as const, id: m.id, rank: -1 };
    }
  }
  if (method !== "membersOnly") {
    // Confirmatory rule. When neither participant can still benefit by
    // day 28, leave three quarters of the future repeat budget unused.
    const remaining = method === "deadlineReserve" && !deadlineOpen ? 0.25 : 1;
    if (p.futureRepeat > remaining * limits.futureRepeat)
      return { block: "futureRepeat" as const, rank: -1 };
    if (p.futureAccess > limits.future)
      return { block: "futureAccess" as const, rank: -1 };
  }
  // Only compare already safe proposals for the same claimant. Favor
  // strong day-28 gains, then expected additional introductions leading
  // to meetings for recent arrivals, then lower positive repeat changes.
  const gain = p.members.reduce((s, m) => s + m.benefit, 0);
  const priority = p.members.some(
    (m) => m.benefit >= limits.benefit && m.benefit > 0,
  );
  const harm = Math.max(...p.members.map((m) => Math.max(0, m.change)));
  return { block: null, rank: 1 + 3 * Number(priority) + gain - harm };
}
export function decisionCounts() {
  return {
    screened: 0,
    member: 0,
    access: 0,
    futureRepeat: 0,
    futureAccess: 0,
    alternatives: 0,
    rerouted: 0,
    rescued: 0,
  };
}
export function personalRule(
  team: Assignment[],
  d: StreamDesign,
  instrument: Instrument,
  method: Method,
) {
  const history = team.map(() => memberHistory()),
    facts = team.map((x) => currentFacts(x.world));
  const counters = decisionCounts();
  const first = new Map<number, { partner: number; rejected: boolean }>();
  const score = (c: Candidate, commit: boolean) => {
    const state = history[c.pool].snapshot(c, facts[c.pool], d, commit);
    const prediction = estimate(instrument.models, state);
    return review(
      prediction,
      instrument.thresholds[stratum(state)],
      method,
      state.members.some((m) => m.endpoint && m.within28),
    );
  };
  const controls: Pick<StreamPolicy, "rank" | "allow" | "record"> = {
    rank:
      method === "counterfactual" || method === "deadlineReserve"
        ? (c) => {
            const { rank, block } = score(c, false);
            if (!first.has(c.pool))
              first.set(c.pool, {
                partner: c.proposal.partner,
                rejected: !!block,
              });
            else counters.alternatives++;
            return rank;
          }
        : undefined,
    allow(c) {
      const { block } = score(c, true);
      counters.screened++;
      const original = first.get(c.pool);
      first.delete(c.pool);
      if (block) {
        counters[block]++;
        return false;
      }
      if (original && original.partner !== c.proposal.partner) {
        counters.rerouted++;
        if (original.rejected) counters.rescued++;
      }
      return true;
    },
    record(i, s, pairs, approved) {
      history[i].record(s, pairs, approved);
    },
  };
  return { controls, counters };
}
