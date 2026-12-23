import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { summarize } from "./benchmark-slot";
import { round } from "./immediate-scores";
import { sum } from "./simulate";
import { modes } from "./slot-model";
import { active, diagnostics } from "./slot-panels";
import { panels } from "./slot-references";
import type { compare, timing } from "./slot-work";

type Study = ReturnType<typeof summarize>;
type Match = ReturnType<typeof compare>;
type Access = ReturnType<typeof timing>;
function totals<T extends Record<string, number>>(xs: T[]): T {
  const keys = Object.keys(xs[0]);
  return Object.fromEntries(
    keys.map((k) => [k, sum(xs.map((t) => t[k]))]),
  ) as T;
}
function access(xs: Access[]) {
  const group = (k: "all" | "later" | "single" | "both" | "tail") =>
    totals(xs.map((t) => t[k]));
  return {
    all: group("all"),
    later: group("later"),
    single: group("single"),
    both: group("both"),
    tail: group("tail"),
    follow: totals(xs.map((t) => t.follow)),
    newOffers: sum(xs.map((t) => t.newOffers)),
    advanced: sum(xs.map((t) => t.advanced)),
    lossTeams: sum(xs.map((t) => t.lossTeams)),
    censored: sum(xs.map((t) => t.censored)),
  };
}
// Within each panel the block, not an individual or team, is the unit of
// cost matching. Add independent panel variances for the repeated-loss total.
export function aggregate(groups: Match[], arms: readonly string[]) {
  const basis = groups[0].basis;
  for (const g of groups) {
    assert.equal(g.basis, basis);
    assert.deepEqual(
      g.results.map((t) => t.arm),
      arms,
    );
    assert.equal(g.teams, g.fundedIds.length);
  }
  const teams = sum(groups.map((g) => g.teams));
  assert.equal(new Set(groups.flatMap((g) => g.fundedIds)).size, teams);
  const results = arms.map((arm, i) => {
    const records = groups.map((g) => g.results[i]);
    const effects = records.flatMap((r) => (r.effects ? [r.effects] : []));
    return {
      arm,
      funded: totals(records.map((r) => r.funded)),
      effects: effects.length ? totals(effects) : null,
    };
  });
  const comparisons = groups[0].comparisons.map(({ reference }, i) => {
    const records = groups.map((g) => g.comparisons[i]);
    assert(
      records.every((r) => r.reference === reference && r.variance !== null),
    );
    const delta = sum(records.map((r) => r.delta));
    const changedBlocks = sum(records.map((r) => r.changedBlocks));
    const se = Math.sqrt(sum(records.map((r) => r.variance ?? 0)));
    return {
      reference,
      delta,
      changedBlocks,
      se: round(se),
      interval:
        changedBlocks >= 10 && se > 0
          ? [round(delta - 1.96 * se), round(delta + 1.96 * se)]
          : null,
      access: access(records.map((r) => r.access)),
    };
  });
  return {
    teams,
    basis,
    minutes:
      basis === "prospective" ? null : sum(groups.map((g) => g.minutes ?? 0)),
    trace: totals(groups.map((g) => g.trace)),
    results,
    comparisons,
  };
}
export function archive() {
  const all = Object.entries(panels).map(([panel, d]) => {
    const path = new URL(
      `../../resources/docs/matching-research/slot-${panel}.json`,
      import.meta.url,
    );
    const p: Study = JSON.parse(readFileSync(path, "utf8"));
    assert(p.panel === panel && p.pools === d.pools && p.first === d.first);
    return p;
  });
  const paired = (k: "pairs" | "combined") =>
    active.slice(0, -1).map((arm, i) =>
      aggregate(
        all.map((p) => p[k][i]),
        [arm, "individual"],
      ),
    );
  return {
    shared: aggregate(
      all.map((p) => p.shared),
      active,
    ),
    pairs: paired("pairs"),
    combined: paired("combined"),
    prospective: aggregate(
      all.map((p) => p.prospective),
      active,
    ),
    controls: aggregate(
      all.map((p) => p.controls),
      diagnostics,
    ),
    versusRetain: Object.fromEntries(
      modes.map((k) => [k, access(all.map((p) => p.versusRetain[k]))]),
    ),
  };
}
if (import.meta.main) console.log(JSON.stringify(archive(), null, 2));
