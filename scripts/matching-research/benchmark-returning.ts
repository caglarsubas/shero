import assert from "node:assert/strict";
import { estimate } from "./benchmark-optional";
import { minutesPerPair } from "./continuous-workload";
import { day } from "./optional-fixtures";
import { asOf } from "./preference-fixtures";
import { direction } from "./preferences";
import { arms, five } from "./returning-model";
import {
  inputs,
  cases,
  design,
  groups,
  histories,
  masks,
  settings,
  type History,
} from "./returning-replay";
import { upperBound } from "./selective-model";
import { sum } from "./simulate";
type Pool = ReturnType<typeof inputs>;
type Row = ReturnType<typeof cases>[number];
const totals = <T extends Record<string, number>>(xs: T[]) =>
  Object.fromEntries(
    Object.keys(xs[0]).map((k) => [k, sum(xs.map((v) => v[k]))]),
  ) as T;

export function coverage(t: Pool) {
  return t.variants.map((v) => {
    const bin = [0, 0, 0, 0, 0],
      anchor = v.mask === "multiple" ? t.regular : t.anchors;
    if (v.affected.length)
      for (const [w, g] of t.fixed.slice(0, 6).entries())
        for (const { a, b } of g)
          for (const [i, j] of [
            [a, b],
            [b, a],
          ]) {
            if (
              !v.affected.includes(j) ||
              anchor.some((x) => x.i === j && x.partner === i)
            )
              continue;
            const d = direction(v.members[i], v.members[j], asOf + w * 7 * day);
            assert(d);
            const k = Math.round((1 - d.coverage) * 10) - 3;
            assert(k >= 0 && k < bin.length);
            bin[k]++;
          }
    return bin;
  });
}
function contrast(rs: Row[], key: keyof Row["comparisons"]) {
  return pairedAccess(rs.map((r) => r.comparisons[key]));
}
export function pairedAccess(
  data: Row["comparisons"][keyof Row["comparisons"]][],
) {
  const examples = Object.assign(
    {},
    ...data.map((x) => x.examples).reverse(),
  ) as Row["comparisons"][keyof Row["comparisons"]]["examples"];
  const access = Object.fromEntries(
    groups.map((g) => {
      const cs = data.map((r) => r.counts[g]),
        v = totals(cs);
      const exposed = cs.filter((c) => c.people > 0).length,
        affected = cs.filter((c) => c.firstLoss > 0).length;
      const people = cs.map((c) => c.people);
      const lossPools = cs.filter((c) => c.recovered + c.unresolved > 0).length;
      assert(
        v.firstLoss === v.delayed + v.missed &&
          v.firstGain === v.newOffer + v.earlier,
      );
      return [
        g,
        {
          ...v,
          exposed,
          affected,
          poolIncidence: affected / data.length,
          sparse: exposed < 30 || affected < 30,
          lossPools,
          poolUpper95: upperBound(data.length, affected),
          firstRecovery:
            affected < 2
              ? null
              : estimate(
                  cs.map((c) => c.recoveredFirstLoss),
                  cs.map((c) => c.firstLoss),
                ),
          firstRate: estimate(
            cs.map((c) => c.firstLoss),
            people,
          ),
          gainRate: estimate(
            cs.map((c) => c.firstGain),
            people,
          ),
          net: estimate(
            cs.map((c) => c.firstGain - c.firstLoss),
            people,
          ),
          recovery:
            lossPools < 2
              ? null
              : estimate(
                  cs.map((c) => c.recovered),
                  cs.map((c) => c.recovered + c.unresolved),
                ),
          waitDelta: estimate(
            cs.map((c) => c.waits - c.priorWaits),
            people,
          ),
        },
      ];
    }),
  );
  return { access, examples };
}
export function collect(setting: keyof typeof settings, h: History) {
  assert(Object.hasOwn(settings, setting) && histories.includes(h));
  const cap = settings[setting];
  const pools = Array.from({ length: design.pools }, (_, i) => {
    const t = inputs(design.first + i);
    return { rows: cases(t, cap, h), other: coverage(t) };
  });
  const panel = masks.map((mask, j) => {
    const rows = pools.map((p) => p.rows[j]);
    assert(rows.every((r) => r.mask === mask));
    const stats = Object.fromEntries(
      arms.map((k, i) => {
        const one = rows.map((r) => r.stats[i]);
        const v = totals(one);
        assert.equal(
          v.minutes / minutesPerPair + v.unfilled,
          cap * design.weeks * design.pools,
        );
        return [
          k,
          {
            ...v,
            teams: one.filter((x) => x.minutes > 0).length,
            fit: estimate(
              one.map((x) => x.weak),
              one.map((x) => x.reviewed),
            ),
            affected: one.filter((x) => x.switches > 0).length,
          },
        ];
      }),
    );
    const comparisons = Object.fromEntries(
      (Object.keys(rows[0].comparisons) as (keyof Row["comparisons"])[]).map(
        (k) => [k, contrast(rows, k)],
      ),
    );
    return {
      mask,
      masked: sum(rows.map((r) => r.people)),
      unchangedPools: rows.filter((r) => !r.people).length,
      otherWeights: pools[0].other[j].map((_, i) =>
        sum(pools.map((p) => p.other[j][i])),
      ),
      stats,
      comparisons,
    };
  });
  return {
    design,
    setting,
    history: h,
    minutesPerPair,
    budget: design.pools * cap * design.weeks * minutesPerPair,
    example: five(),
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
