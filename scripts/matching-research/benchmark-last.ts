import assert from "node:assert/strict";
import { estimate } from "./benchmark-optional";
import { pairedAccess } from "./benchmark-returning";
import { minutesPerPair } from "./continuous-workload";
import { controls, controlsByHand } from "./last-model";
import { cases, type compare, type inspect } from "./last-replay";
import {
  design as previous,
  groups,
  inputs,
  histories,
  masks,
  settings,
  type History,
} from "./returning-replay";
import { upperBound } from "./selective-model";
import { sum } from "./simulate";
export const design = {
  ...previous,
  first: 1350000,
  controls,
  scope:
    "all ten openings, four from arrival for timely access and four more after a loss",
} as const;
export const total = <T extends Record<string, number>>(rs: T[]) =>
  Object.fromEntries(
    Object.keys(rs[0]).map((k) => [k, sum(rs.map((r) => r[k]))]),
  ) as T;
type Observation = ReturnType<typeof compare>;
type Audit = ReturnType<typeof inspect>;
function exposure(data: Observation[]) {
  const n = data.length,
    first = data.filter((t) => t.counts.all.firstLoss).length,
    timing = data.filter((r) => r.timing).length;
  return {
    pools: n,
    first,
    timing,
    firstUpper95: n ? upperBound(n, first) : null,
    timingUpper95: n ? upperBound(n, timing) : null,
  };
}
export function compareAll(data: Observation[], switched: boolean[]) {
  assert.equal(data.length, switched.length);
  return {
    ...pairedAccess(data),
    all: exposure(data),
    switched: exposure(data.filter((_, i) => switched[i])),
    graphPools: data.filter((r) => r.graphs).length,
    changedGraphs: sum(data.map((r) => r.graphs)),
    differentRosters: sum(data.map((r) => r.timing)),
    firstDivergence: data.find((r) => r.witness)?.witness ?? null,
  };
}
export function benefits(rows: Audit["byGroup"][]) {
  return Object.fromEntries(
    groups.map((g) => {
      const xs = rows.map((r) => r[g]);
      return [
        g,
        {
          ...total(xs),
          rate: estimate(
            xs.map((t) => t.strict),
            xs.map((t) => t.people),
          ),
        },
      ];
    }),
  );
}
export function collect(setting: keyof typeof settings, h: History) {
  assert(Object.hasOwn(settings, setting) && histories.includes(h));
  const cap = settings[setting];
  const pools = Array.from({ length: design.pools }, (_, i) =>
    cases(inputs(design.first + i), h, cap),
  );
  const panel = masks.map((mask, j) => ({
    mask,
    masked: sum(pools.map((p) => p[j][0].affected)),
    arms: controls.map((k, i) => {
      const rows = pools.map((p) => p[j][i]);
      assert(rows.every((r) => r.mask === mask && r.k === k));
      const stats = total(rows.map((r) => r.stats)),
        switched = rows.map((r) => !!r.stats.switches);
      assert.equal(
        stats.minutes / minutesPerPair + stats.unfilled,
        design.weeks * cap * design.pools,
      );
      const prior = pools.map((p) => p[j][controls.indexOf("protected")]);
      return {
        k,
        stats,
        switched: switched.filter(Boolean).length,
        switchRate: estimate(switched.map(Number)),
        benefit: benefits(rows.map((r) => r.benefit)),
        vsWait: compareAll(
          rows.map((r) => r.vsWait),
          switched,
        ),
        vsFull: compareAll(
          rows.map((r) => r.vsFull),
          switched,
        ),
        vsProtected: {
          firstLossDifference: estimate(
            rows.map(
              (r, t) =>
                r.vsWait.counts.all.firstLoss -
                prior[t].vsWait.counts.all.firstLoss,
            ),
          ),
          switchDifference: estimate(
            rows.map((r, t) => r.stats.switches - prior[t].stats.switches),
          ),
        },
      };
    }),
  }));
  return {
    design,
    setting,
    history: h,
    cap,
    budget: design.weeks * design.pools * cap * minutesPerPair,
    controls: controlsByHand(),
    panel,
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      collect(
        process.argv[2] as keyof typeof settings,
        process.argv[3] as History,
      ),
      null,
      2,
    ),
  );
