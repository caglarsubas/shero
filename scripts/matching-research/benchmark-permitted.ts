import assert from "node:assert/strict";
import { benefits, compareAll, total } from "./benchmark-last";
import { estimate } from "./benchmark-optional";
import { minutesPerPair } from "./continuous-workload";
import {
  compare,
  inspect,
  unchanged,
  type View,
  type Pool,
} from "./last-replay";
import { replay, policies, hands, type Policy } from "./permitted-model";
import {
  design as previous,
  histories,
  inputs,
  masks,
  settings,
  type History,
} from "./returning-replay";
import { sum } from "./simulate";
export const design = {
  ...previous,
  first: 1360000,
  policies,
  rule: "Keep the waiting roster, lock nonfinal wait pairs and maximize strict gains on authorized final alternatives",
} as const;
export function assess(t: Pool, v: View, h: History, cap: number, k: Policy) {
  const rounds = replay(v.members, t[h], cap, h, k);
  const result = inspect(t, v, cap, rounds);
  const count = (test: (r: (typeof rounds)[number]) => boolean) =>
    rounds.filter(test).length;
  const { minutes, unfilled, feasible, switches, strict, actualGain, ties } =
    result.stats;
  const rejected = rounds.filter((r) => r.offered && r.veto !== "switch");
  const stats = {
    minutes,
    unfilled,
    feasible,
    switches,
    strict,
    actualGain,
    ties,
    supported: count((r) => r.offered),
    permitted: count((r) => r.found),
    skipped: count((r) => r.skipped),
    rejected: rejected.length,
    tooFewFinal: rejected.filter((r) => r.finalPairs < 2).length,
    noSupportedChange: rejected.filter((r) => r.finalPairs >= 2 && !r.found)
      .length,
  };
  assert.equal(
    stats.rejected,
    stats.tooFewFinal + stats.noSupportedChange + stats.skipped,
  );
  if (k === "permitted") assert.equal(stats.switches, stats.permitted);
  if (k === "both")
    assert.equal(stats.switches + stats.skipped, stats.permitted);
  if (k === "protected") assert.equal(stats.switches, stats.supported);
  return { ...result, stats };
}
export function cases(t: Pool, h: History, cap: number) {
  const [complete] = t.variants;
  const run = (v: View) => policies.map((k) => assess(t, v, h, cap, k));
  const full = run(complete);
  return t.variants.map((v) => {
    const runs = v === complete ? full : run(v);
    const [wait, , veto, allowed] = runs;
    assert.deepEqual(wait.path.partner, full[0].path.partner);
    const current = new Set(allowed.strict),
      old = new Set(veto.strict);
    return runs.map((r, i) => {
      const k = policies[i];
      const vsWait = compare(t, v, r.path, wait.path),
        vsFull = compare(t, v, r.path, full[i].path),
        vsVeto = compare(t, v, r.path, veto.path);
      if (k === "permitted" || k === "both") {
        unchanged(vsWait);
        unchanged(vsFull);
        unchanged(vsVeto);
        assert.equal(vsWait.counts.all.directionalLoss, 0);
        assert.equal(r.stats.minutes, wait.stats.minutes);
      }
      for (const [g, b] of Object.entries(r.byGroup))
        assert.equal(b.people, vsWait.counts[g].people);
      return {
        k,
        stats: r.stats,
        benefit: r.byGroup,
        vsWait,
        vsFull,
        vsVeto,
        masked: v.affected.length,
        additional: allowed.strict.filter((i) => !old.has(i)).length,
        missing: veto.strict.filter((i) => !current.has(i)).length,
      };
    });
  });
}
export function collect(setting: keyof typeof settings, h: History) {
  assert(Object.hasOwn(settings, setting) && histories.includes(h));
  const cap = settings[setting];
  const pools = Array.from({ length: design.pools }, (_, i) =>
    cases(inputs(design.first + i), h, cap),
  );
  const panel = masks.map((mask, j) => {
    const pairs = pools.map((p) => p[j][3]);
    const added = sum(pairs.map((p) => p.additional)),
      lost = sum(pairs.map((p) => p.missing));
    const arms = policies.map((k, i) => {
      const rs = pools.map((p) => p[j][i]);
      const stats = total(rs.map((r) => r.stats)),
        switched = rs.map((r) => !!r.stats.switches);
      assert.equal(
        stats.minutes / minutesPerPair + stats.unfilled,
        design.weeks * cap * design.pools,
      );
      return {
        k,
        stats,
        benefit: benefits(rs.map((t) => t.benefit)),
        switchingPools: switched.filter(Boolean).length,
        switchesPerPool: estimate(rs.map((r) => r.stats.switches)),
        missedPools: rs.filter((r) => r.stats.skipped > 0).length,
        vsWait: compareAll(
          rs.map((r) => r.vsWait),
          switched,
        ),
        vsFull: compareAll(
          rs.map((r) => r.vsFull),
          switched,
        ),
        vsVeto: compareAll(
          rs.map((r) => r.vsVeto),
          switched,
        ),
      };
    });
    assert.equal(
      added - lost,
      arms[3].benefit.all.strict - arms[2].benefit.all.strict,
    );
    return {
      mask,
      masked: sum(pairs.map((p) => p.masked)),
      added,
      lost,
      net: estimate(
        pairs.map((p) => p.additional - p.missing),
        pairs.map((p) => p.benefit.all.people),
      ),
      arms,
    };
  });
  return {
    design,
    setting,
    history: h,
    cap,
    budget: design.weeks * design.pools * cap * minutesPerPair,
    hands: hands(),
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
