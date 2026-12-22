import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { allocate, maximum, score, type Edge, type Policy } from "./allocator";

export const n = 40;
export const rounds = 4;
export const cap = 5;
export const seed = 20261220;
export const policies: Policy[] = [
  "batchWait",
  "twoBatchWait",
  "preserveWait",
  "preserveFewest",
  "greedyHarmonic",
  "preserveHarmonic",
  "mean",
  "minimum",
  "product",
  "harmonic",
];
export const scenarios = ["fixed", "changing", "bottleneck"] as const;

export function draws(stream: string, index: number) {
  // Counter-based draws keep one pool's stream independent of how many
  // numbers another consumes. Avoid arithmetic progressions across seeds.
  let block = 0;
  let values: number[] = [];
  return function draw(limit: number) {
    if (!values.length) {
      const bytes = createHash("sha256")
        .update(`${stream}/${seed}/${index}/${block++}`)
        .digest();
      values = Array.from({ length: 8 }, (_, i) => bytes.readUInt32BE(4 * i));
    }
    return Math.floor(((values.shift() as number) / 2 ** 32) * limit);
  };
}

// Generate all potential edges and weekly windows before any allocation.
// Wait order is fixed (0 oldest). Shuffle roles to avoid coupling an earlier
// wait to having a second window or being on the scarce side of a bottleneck.
export function potentialCalendar(
  index: number,
  steps = rounds,
  singleWindow?: readonly boolean[],
) {
  if (!Number.isSafeInteger(steps) || steps < 1)
    throw new Error("INVALID_STEPS");
  if (
    singleWindow !== undefined &&
    (singleWindow.length !== n ||
      Array.from(singleWindow).some((value) => typeof value !== "boolean"))
  )
    throw new Error("INVALID_WINDOWS");
  const draw = draws("shero-matching-v1", index);
  const roles = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = draw(i + 1);
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  function windows(role: number, id: number) {
    // Keep both draws so changing a member's flexibility cannot change
    // other schedules, redraw times or base edges.
    const first = draw(6);
    const second = (first + 1 + draw(5)) % 6;
    const limited = singleWindow?.[id] ?? role >= 20;
    return (1 << first) | (limited ? 0 : 1 << second);
  }
  const slots = roles.map(windows);
  const smallerSide = (role: number) => role % 10 < 3;
  const possible: Edge[] = [];
  const bottleneck: Edge[] = [];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      const edge = { a, b, ab: draw(101), ba: draw(101) };
      if (draw(100) < 24) possible.push(edge);
      const i = roles[a],
        j = roles[b];
      if (
        Math.floor(i / 10) === Math.floor(j / 10) &&
        smallerSide(i) !== smallerSide(j)
      )
        bottleneck.push(edge);
    }
  const masks = Array.from({ length: steps }, (_, t) => {
    if (t)
      for (let i = 0; i < n; i++) if (draw(2)) slots[i] = windows(roles[i], i);
    return [...slots];
  });
  return { masks, possible, bottleneck };
}

export function pool(
  index: number,
  steps = rounds,
  singleWindow?: readonly boolean[],
) {
  const { masks, possible, bottleneck } = potentialCalendar(
    index,
    steps,
    singleWindow,
  );
  const changing = masks.map((slots) =>
    possible.filter(({ a, b }) => (slots[a] & slots[b]) !== 0),
  );
  return {
    fixed: Array<Edge[]>(steps).fill(changing[0]),
    changing,
    bottleneck: Array<Edge[]>(steps).fill(bottleneck),
  };
}

// One suggestion per person across the entire exercise. No simulated accepts,
// refusals, dates or labels. A changing pool is observed one round at a time.
function simulate(snapshots: Edge[][], policy: Policy, initialMax: number) {
  const served = new Set<number>();
  const firstRound = Array<number>(n).fill(rounds);
  let firstWeak = 0;
  let firstPairs = 0;
  let oldestFirst = 0;
  let lostPairs = 0;
  let weak = 0;
  let harmonic = 0;
  let product = 0;
  for (const [round, snapshot] of snapshots.entries()) {
    const available = ({ a, b }: Edge) => !served.has(a) && !served.has(b);
    const graph = snapshot.filter(available);
    const selection = allocate(n, graph, cap, policy);
    assert(selection.length <= cap);
    for (const e of selection) {
      assert(graph.includes(e) && available(e));
      served.add(e.a).add(e.b);
      firstRound[e.a] = firstRound[e.b] = round;
      weak += Math.min(e.ab, e.ba);
      harmonic += score(e, "harmonic");
      product += score(e, "product");
    }
    if (!round) {
      firstPairs = selection.length;
      firstWeak = weak;
      oldestFirst = [...served].filter((id) => id < 10).length;
      lostPairs =
        initialMax - selection.length - maximum(n, graph.filter(available));
      assert(lostPairs >= 0);
      if (policy.startsWith("preserve")) assert.equal(lostPairs, 0);
    }
  }
  return {
    served,
    firstRound,
    oldestFirst,
    lostPairs,
    firstWeak,
    firstPairs,
    weak,
    harmonic,
    product,
  };
}

export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
export const mean = (values: number[]) => sum(values) / values.length;
export function round(x: number) {
  const rounded = Number(x.toFixed(4));
  // Tiny negative paired differences can round to -0. JSON stores both as 0.
  return rounded === 0 ? 0 : rounded;
}
function paired(deltas: number[]) {
  const avg = mean(deltas);
  const variance = sum(deltas.map((v) => (v - avg) ** 2)) / (deltas.length - 1);
  const se = Math.sqrt(variance / deltas.length);
  return {
    people: round(avg),
    monteCarloSE: round(se),
    morePools: deltas.filter((v) => v > 0).length,
    tiedPools: deltas.filter((v) => v === 0).length,
    fewerPools: deltas.filter((v) => v < 0).length,
  };
}

export function benchmark(runs = 200) {
  if (!Number.isInteger(runs) || runs < 2)
    throw new Error("NEED_MULTIPLE_POOLS");
  const pools = Array.from({ length: runs }, (_, i) => pool(i));
  return {
    synthetic: true,
    version: 1,
    seed,
    runs,
    members: n,
    rounds,
    capacity: cap,
    scenarios: scenarios.map((scenario) => {
      const samples = pools.map((p) => {
        const snapshots = p[scenario];
        const max = maximum(n, snapshots[0]);
        const degree = Array<number>(n).fill(0);
        for (const { a, b } of snapshots[0]) {
          degree[a]++;
          degree[b]++;
        }
        const results = policies.map((policy) => {
          const result = simulate(snapshots, policy, max);
          if (scenario !== "changing" && policy.startsWith("preserve"))
            assert.equal(result.served.size, 2 * max);
          return result;
        });
        return { max, degree, results };
      });
      const countDegree = (d: number) =>
        sum(samples.map((s) => s.degree.filter((v) => v === d).length));
      const one = countDegree(1);
      return {
        scenario,
        initialMeanMaxPeople: round(2 * mean(samples.map((s) => s.max))),
        initialIsolated: countDegree(0),
        initialOneOption: one,
        results: policies.map((policy, i) => {
          const rows = samples.map((s) => s.results[i]);
          const firstPairs = sum(rows.map((r) => r.firstPairs));
          const changes = rows.map((r, j) => {
            const baseline = samples[j].results[0];
            let earlier = 0,
              later = 0,
              gained = 0,
              lost = 0;
            for (let id = 0; id < n; id++) {
              const before = baseline.firstRound[id],
                after = r.firstRound[id];
              if (after === before) continue;
              if (after === rounds) lost++;
              else if (before === rounds) gained++;
              else if (after > before) later++;
              else earlier++;
            }
            assert.equal(gained - lost, r.served.size - baseline.served.size);
            return { gained, lost, later, earlier };
          });
          const people = rows.map((r) => r.served.size);
          const pairs = sum(people) / 2;
          const oneServed = sum(
            rows.map(
              (r, j) =>
                [...r.served].filter((id) => samples[j].degree[id] === 1)
                  .length,
            ),
          );
          return {
            policy,
            totalPairs: pairs,
            meanPeople: round(mean(people)),
            meanOldestTenInFirst: round(mean(rows.map((r) => r.oldestFirst))),
            oneOptionServedShare: one ? round(oneServed / one) : null,
            meanLostPairsInFirst: round(mean(rows.map((r) => r.lostPairs))),
            meanWeakInFirst: firstPairs
              ? round(sum(rows.map((r) => r.firstWeak)) / firstPairs)
              : null,
            meanWeakUtility: pairs
              ? round(sum(rows.map((r) => r.weak)) / pairs)
              : null,
            meanHarmonic: pairs
              ? round(sum(rows.map((r) => r.harmonic)) / (100 * pairs))
              : null,
            meanProduct: pairs
              ? round(sum(rows.map((r) => r.product)) / (100 * pairs))
              : null,
            vsBatchWait: {
              ...paired(
                people.map((v, j) => v - samples[j].results[0].served.size),
              ),
              meanNewlyIncluded: round(mean(changes.map((p) => p.gained))),
              meanNewlyExcluded: round(mean(changes.map((p) => p.lost))),
              meanEarlier: round(mean(changes.map((p) => p.earlier))),
              meanLater: round(mean(changes.map((p) => p.later))),
            },
          };
        }),
      };
    }),
  };
}

if (import.meta.main) console.log(JSON.stringify(benchmark(), null, 2));
