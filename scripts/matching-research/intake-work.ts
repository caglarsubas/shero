import assert from "node:assert/strict";
import { followUp } from "./continuous-trial";
import {
  minutes,
  permutation,
  teamsPerBlock,
  type Accounting,
} from "./continuous-workload";
import { round } from "./immediate-scores";
import type { Row } from "./intake-panels";
import type { Policy } from "./intake-rule";
import { sum } from "./simulate";
import { measures, type Counts } from "./slot-references";
import { mask, timeline } from "./slot-work";
import { affected, record } from "./screened-impact";
import { totals } from "./loss-work";

export const comparisons = {
  guarded: ["current", "conditional"],
  beforeEvidence: ["limitsCurrent", "limitsConditional"],
  forecastOnly: ["qualifiedCurrent", "qualifiedConditional"],
  open: ["openCurrent", "openConditional"],
  pooling: ["openPooled", "openConditional"],
} as const;
export type Pair = keyof typeof comparisons;

export function funding(rows: Row[], pair: Pair, basis: Accounting, order = 0) {
  if (
    !rows.length ||
    rows.length % teamsPerBlock ||
    !Object.hasOwn(comparisons, pair) ||
    !["outreach", "combined"].includes(basis) ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  )
    throw Error("INVALID_INTAKE_BLOCK");
  const [old, next] = comparisons[pair];
  return Array.from({ length: rows.length / teamsPerBlock }, (_, j) => {
    const block = rows.slice(j * teamsPerBlock, (j + 1) * teamsPerBlock);
    const costs = block.map((r) =>
      [old, next].map((k) => minutes(r.outcomes[k].counts, basis)),
    );
    assert(
      costs.every(
        (t) =>
          t.length === 2 && t.every((v) => Number.isSafeInteger(v) && v > 0),
      ),
    );
    const chosen = mask(costs, permutation(block[0].id, order));
    assert.equal(sum(costs.map((c, i) => (chosen[i] ? c[0] - c[1] : 0))), 0);
    return chosen;
  }).flat();
}
export function tally(rows: Row[], k: Policy) {
  return Object.fromEntries(
    measures.map((x) => [x, sum(rows.map((t) => t.outcomes[k].counts[x]))]),
  ) as Counts;
}
export function compare(
  rows: Row[],
  weeks: number,
  pair: Pair,
  basis: Accounting = "outreach",
) {
  const [a, b] = comparisons[pair],
    on = funding(rows, pair, basis);
  const selected = rows.filter((_, i) => on[i]);
  const old = tally(selected, a),
    next = tally(selected, b);
  const ordinary =
    basis === "combined"
      ? sum(rows.map((r, i) => (on[i] ? 0 : minutes(r.ordinary.counts, basis))))
      : 0;
  assert.equal(minutes(old, basis), minutes(next, basis));
  const access = timeline(
    rows,
    on,
    weeks,
    (r) => r.outcomes[a].first,
    (r) => r.outcomes[b].first,
  );
  const loss = affected(),
    gain = affected();
  let changed = 0,
    comparable = 0,
    differentSlots = 0,
    identical = 0;
  for (const r of selected) {
    const x = r.picks[a],
      y = r.picks[b];
    if (x?.i === y?.i && x?.index === y?.index) {
      if (x && y) identical++;
      assert.deepEqual(r.outcomes[a], r.outcomes[b]);
      continue;
    }
    changed++;
    if (x && y && x.i !== y.i) {
      differentSlots++;
      continue;
    }
    const i = x?.i ?? y?.i;
    assert(i !== undefined);
    comparable++;
    for (const [j, [w, single]] of r.people.entries()) {
      const old = r.outcomes[a].first[j],
        next = r.outcomes[b].first[j];
      record(
        loss,
        w,
        !!single,
        old,
        next,
        r.weeks[i],
        true,
        weeks,
        weeks + followUp,
      );
      record(
        gain,
        w,
        !!single,
        next,
        old,
        r.weeks[i],
        true,
        weeks,
        weeks + followUp,
      );
    }
  }
  if (pair === "open" || pair === "pooling" || pair === "forecastOnly") {
    assert(
      differentSlots === 0 &&
        old.swaps === next.swaps &&
        changed + identical === old.swaps,
    );
  }
  if (!differentSlots) {
    assert.equal(loss.all.delayed, access.all.delayed);
    assert.equal(loss.all.missed, access.all.missed);
    assert.equal(
      gain.all.delayed + gain.all.missed,
      access.newOffers + access.advanced,
    );
  }
  const split = (v: typeof loss) => {
    const changes = (x: typeof loss.all) => x.delayed + x.missed;
    return {
      existing: changes(v.all) - changes(v.future),
      future: changes(v.future),
      existingSingle: changes(v.single) - changes(v.futureSingle),
      futureSingle: changes(v.futureSingle),
    };
  };
  const ids = selected.map((t) => t.id);
  const diff = Array.from({ length: rows.length / teamsPerBlock }, (_, j) => {
    let n = 0;
    for (let i = j * teamsPerBlock; i < (j + 1) * teamsPerBlock; i++)
      if (on[i])
        n +=
          rows[i].outcomes[b].counts.repeated -
          rows[i].outcomes[a].counts.repeated;
    return n;
  });
  const delta = next.repeated - old.repeated;
  assert.equal(sum(diff), delta);
  return {
    pair,
    basis,
    teams: ids.length,
    fundedIds: ids,
    minutes: minutes(old, basis) + ordinary,
    ordinary,
    old,
    next,
    identical,
    changed,
    comparable,
    differentSlots,
    loss: split(loss),
    gain: split(gain),
    access,
    delta,
    changedBlocks: diff.filter((t) => t !== 0).length,
    variance:
      diff.length > 1
        ? round(
            (diff.length / (diff.length - 1)) *
              sum(diff.map((t) => (t - delta / diff.length) ** 2)),
          )
        : null,
  };
}
export type Comparison = ReturnType<typeof compare>;
export function aggregate(groups: Comparison[]) {
  assert(groups.length > 0);
  const { basis, pair } = groups[0];
  const ids = groups.flatMap((g) => g.fundedIds);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of groups) {
    assert(
      g.pair === pair && g.basis === basis && g.teams === g.fundedIds.length,
    );
    assert(
      minutes(g.old, basis) + g.ordinary === g.minutes &&
        minutes(g.next, basis) + g.ordinary === g.minutes,
    );
  }
  const count = (
    k:
      | "minutes"
      | "ordinary"
      | "changed"
      | "identical"
      | "comparable"
      | "differentSlots"
      | "delta"
      | "changedBlocks",
  ) => sum(groups.map((g) => g[k]));
  const delta = count("delta"),
    changedBlocks = count("changedBlocks");
  const se = groups.every((g) => g.variance !== null)
    ? Math.sqrt(sum(groups.map((g) => g.variance ?? 0)))
    : null;
  const access = (k: "all" | "later" | "single" | "both" | "tail") =>
    totals(groups.map((g) => g.access[k]));
  return {
    pair,
    basis,
    teams: ids.length,
    minutes: count("minutes"),
    ordinary: count("ordinary"),
    old: totals(groups.map((g) => g.old)),
    next: totals(groups.map((g) => g.next)),
    changed: count("changed"),
    identical: count("identical"),
    comparable: count("comparable"),
    differentSlots: count("differentSlots"),
    loss: totals(groups.map((g) => g.loss)),
    gain: totals(groups.map((g) => g.gain)),
    access: {
      all: access("all"),
      later: access("later"),
      single: access("single"),
      both: access("both"),
      tail: access("tail"),
      follow: totals(groups.map((g) => g.access.follow)),
      ...totals(
        groups.map(
          ({ access: { newOffers, advanced, censored, lossTeams } }) => ({
            newOffers,
            advanced,
            censored,
            lossTeams,
          }),
        ),
      ),
    },
    delta,
    changedBlocks,
    interval:
      se && changedBlocks >= 10
        ? [round(delta - 1.96 * se), round(delta + 1.96 * se)]
        : null,
  };
}
export function sensitivity(rows: Row[]) {
  return Array.from({ length: 32 }, (_, order) => {
    const on = funding(rows, "guarded", "outreach", order);
    const selected = rows.filter((_, j) => on[j]);
    return {
      teams: selected.length,
      minutes: sum(selected.map((t) => t.outcomes.conditional.counts.minutes)),
      repeatChange: sum(
        selected.map(
          (t) =>
            t.outcomes.conditional.counts.repeated -
            t.outcomes.current.counts.repeated,
        ),
      ),
    };
  });
}
