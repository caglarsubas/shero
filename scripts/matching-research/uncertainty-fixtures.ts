import { schedule, type Schedule } from "./dynamic-fixtures";
import { draws, n } from "./simulate";

export type Regime = "independent" | "correlated" | "stress";
export type Signal = { group: number; constrained: boolean };
const groups = 8;

// Separate shuffles disconnect both signals from wait order and graph roles.
export function signals(index: number): Signal[] {
  function permutation(name: string) {
    const draw = draws(`shero-uncertainty-v1/${name}`, index);
    const ids = Array.from({ length: n }, (_, id) => id);
    for (let i = n - 1; i > 0; i--) {
      const j = draw(i + 1);
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  }
  const group = permutation("group");
  const constraint = permutation("constraint");
  return group.map((value, id) => ({
    group: value % groups,
    constrained: constraint[id] < n / 2,
  }));
}

// The latent window calendar and the original replay must share the exact
// same group disruption for every ID, even before entry or after an exit.
function calendar(
  index: number,
  members: Signal[],
  steps: number,
  name: string,
  unit: "personal" | "individual" | "group",
) {
  const draw = draws(`shero-uncertainty-v1/${name}/${unit}`, index);
  return Array.from({ length: steps }, () => {
    const values = Array.from({ length: unit === "group" ? groups : n }, () =>
      draw(100),
    );
    return members.map(
      ({ group }, id) => values[unit === "group" ? group : id],
    );
  });
}

export function disruptions(
  index: number,
  regime: Regime,
  members: Signal[],
  steps: number,
) {
  const unit = regime === "independent" ? "individual" : "group";
  return calendar(index, members, steps, "disruption", unit).map((week) =>
    week.map((value) => value < (regime === "stress" ? 24 : 12)),
  );
}

export function uncertainSchedule(
  index: number,
  regime: Regime,
  alignWindows = false,
  rolling = false,
): Schedule {
  const members = signals(index);
  const base = schedule(
    index,
    "arrivals",
    alignWindows ? members.map((p) => p.constrained) : undefined,
    rolling,
  );
  const stress = regime === "stress";
  const unit = regime === "independent" ? "individual" : "group";
  const steps = base.weeks.length;
  const exit = calendar(index, members, steps, "exit", "personal");
  const groupExit = calendar(index, members, steps, "exit", unit);
  const renew = calendar(index, members, steps, "renew", "personal");
  const disruption = disruptions(index, regime, members, steps);
  const cancel = calendar(index, members, steps, "cancel", "personal");
  const groupCancel = calendar(index, members, steps, "cancel", unit);

  const gone = new Set<number>();
  const lastReady = Array<number>(n).fill(-1);
  const weeks = base.weeks.map((week, t) => {
    const withdrawals: number[] = [];
    const reconfirmed: number[] = [];
    const cancellations: number[] = [];
    for (const [id, start] of base.arrival.entries()) {
      if (t < start || gone.has(id)) continue;
      if (
        t > start &&
        (exit[t][id] < (stress ? 4 : 2) || groupExit[t][id] < (stress ? 7 : 3))
      ) {
        gone.add(id);
        withdrawals.push(id);
        continue;
      }
      const { constrained } = members[id];
      const wasReady = lastReady[id] === t - 1;
      const renewal = wasReady
        ? constrained
          ? 78
          : 95
        : constrained
          ? 50
          : 72;
      if (t === start || renew[t][id] < renewal - (stress ? 10 : 0)) {
        reconfirmed.push(id);
        lastReady[id] = t;
      }
      // Only replay knows whether this member receives an offer.
      const personal = constrained ? (stress ? 32 : 20) : stress ? 9 : 4;
      if (cancel[t][id] < personal || groupCancel[t][id] < (stress ? 10 : 5))
        cancellations.push(id);
    }
    // Renewal and withdrawal affect the active pool in replay. A disruption
    // affects the potential calendar for this week alone.
    const edges = week.edges.filter(
      ({ a, b }) => !disruption[t][a] && !disruption[t][b],
    );
    return { edges, withdrawals, reconfirmed, cancellations };
  });
  return {
    initialWaitHours: base.initialWaitHours,
    arrival: base.arrival,
    weeks,
  };
}
