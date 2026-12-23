import assert from "node:assert/strict";
import { minutesPerPair } from "./continuous-workload";
import { checks, designs, masks, weeks, active } from "./optional-fixtures";
import { policies, rules } from "./optional-model";
import { groups, simulate } from "./optional-replay";
import { n, seed, sum } from "./simulate";

type Pool = ReturnType<typeof simulate>;
type Series = Pool["results"][number];
type Scenario = keyof typeof designs;
export const design = {
  synthetic: true,
  seed,
  n,
  weeks,
  active,
  minutesPerPair,
  designs,
  rules,
  policies,
  masks,
};
const round = (x: number) => Number(x.toFixed(7)) || 0;
function totals<T extends Record<string, number>>(data: T[]) {
  return Object.fromEntries(
    Object.keys(data[0]).map((k) => [k, sum(data.map((r) => r[k]))]),
  ) as T;
}
// A pool is the unit of resampling. For a ratio, the residual is its
// numerator minus the estimated aggregate rate times that pool's exposure.
export function estimate(x: number[], weights = x.map(() => 1)) {
  assert(
    x.length === weights.length &&
      weights.every((v) => Number.isSafeInteger(v) && v >= 0),
  );
  const denom = sum(weights);
  if (!denom) return null;
  const rate = sum(x) / denom,
    m = x.length;
  const se =
    m > 1
      ? Math.sqrt(
          (m / (m - 1)) * sum(x.map((v, i) => (v - rate * weights[i]) ** 2)),
        ) / denom
      : null;
  return {
    value: round(rate),
    se: se === null ? null : round(se),
    interval:
      se === null ? null : [round(rate - 1.96 * se), round(rate + 1.96 * se)],
  };
}
function paired(rows: Series[], key: "full" | "wait") {
  const data = rows.map((r) => r[key]);
  const access = Object.fromEntries(
    groups.map((g) => {
      const v = data.map((x) => x.change[g]);
      const exposed = v.filter((x) => x.people).length;
      const losses = v.filter((x) => x.firstLoss).length;
      const n = v.map((x) => x.people);
      const change = totals(v);
      assert.equal(change.firstLoss, change.recovered + change.unresolved);
      assert.equal(change.day28, change.recovered);
      return [
        g,
        {
          ...change,
          exposed,
          lossPools: losses,
          sparse: exposed < 30,
          sparseRecovery: losses < 30,
          distinctDelta: estimate(
            v.map((x) => x.distinctGain - x.distinctLoss),
            n,
          ),
          waitingDelta: estimate(
            v.map((x) => x.waitLoss - x.waitGain),
            n,
          ),
          soleMissDelta: estimate(
            v.map((x) => x.soleLoss - x.soleGain),
            n,
          ),
          recovery: estimate(
            v.map((x) => x.recovered),
            v.map((x) => x.firstLoss),
          ),
          repeatedRate: estimate(
            v.map((x) => x.repeated),
            n,
          ),
        },
      ];
    }),
  );
  return {
    fitDelta: estimate(
      data.map((r) => r.weaker),
      rows.map((r) => r.metrics.reviews),
    ),
    unservedDelta: estimate(data.map((r) => r.unserved)),
    access,
  };
}
export function summarize(s: Scenario, samples: Pool[]) {
  const d = designs[s];
  assert(samples.length === d.pools);
  const order = masks.flatMap((mask) => policies.map((k) => [mask, k]));
  for (const [i, p] of samples.entries()) {
    assert.equal(p.index, d.first + i);
    assert.deepEqual(
      p.results.map((x) => [x.mask, x.k]),
      order,
    );
    assert(
      p.results.every(
        (x) => x.metrics.minutes === p.results[0].metrics.minutes,
      ),
    );
  }
  const minutes = sum(samples.map((p) => p.results[0].metrics.minutes));
  const result = samples[0].results.map(({ mask, k }, i) => {
    const rows = samples.map((p) => p.results[i]);
    const m = totals(rows.map((r) => r.metrics));
    assert.equal(m.minutes, minutes);
    const rank = totals(rows.map((r) => r.rank));
    const example = rows.find((r) => r.example)?.example ?? null;
    return {
      mask,
      k,
      ...m,
      meanWeaker: round(m.weaker / m.reviews),
      rank,
      full: paired(rows, "full"),
      wait: paired(rows, "wait"),
      example,
    };
  });
  const baseline = result[0];
  for (const r of result) {
    assert.equal(r.reviews, baseline.reviews);
    if (r.k === "wait") assert.equal(r.full.access.all.firstLoss, 0);
  }
  return {
    scenario: s,
    ...d,
    minutes,
    identicalTeams: samples.filter((p) => p.results[0].metrics.minutes > 0)
      .length,
    maskSize: sum(samples.map((p) => p.size)),
    withoutTarget: samples.filter((p) => !p.size).length,
    result,
  };
}
export function collect(s: Scenario) {
  if (!Object.hasOwn(designs, s)) throw new Error("UNKNOWN_OPTIONAL_SCENARIO");
  const d = designs[s];
  return summarize(
    s,
    Array.from({ length: d.pools }, (_, i) =>
      simulate(d.first + i, d.capacity),
    ),
  );
}
export function report(
  ordinary: ReturnType<typeof collect>,
  constrained: ReturnType<typeof collect>,
) {
  assert(
    ordinary.scenario === "ordinary" && constrained.scenario === "constrained",
  );
  return { design, checks: checks(), ordinary, constrained };
}
if (import.meta.main) {
  const s = process.argv[2] as Scenario | undefined;
  console.log(
    JSON.stringify(
      s ? collect(s) : report(collect("ordinary"), collect("constrained")),
      null,
      2,
    ),
  );
}
