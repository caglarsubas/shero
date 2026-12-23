import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { summarize } from "./benchmark-loss";
import { round } from "./immediate-scores";
import { arms, diagnostics, direct } from "./loss-ledger";
import { panels } from "./loss-references";
import { modes, primary } from "./loss-rule";
import { totals, type Match } from "./loss-work";
import { sum } from "./simulate";

export function aggregate(groups: Match[], order: readonly string[]) {
  assert(groups.length > 0);
  const basis = groups[0].basis;
  for (const g of groups) {
    assert.equal(g.basis, basis);
    assert.deepEqual(
      g.results.map((x) => x.arm),
      order,
    );
    assert.equal(g.teams, g.fundedIds.length);
  }
  const teams = sum(groups.map((t) => t.teams));
  assert.equal(new Set(groups.flatMap((t) => t.fundedIds)).size, teams);
  const results = order.map((arm, i) => {
    const records = groups.map((t) => t.results[i]);
    const effects = records.flatMap((t) => (t.effects ? [t.effects] : []));
    return {
      arm,
      funded: totals(records.map((t) => t.funded)),
      effects: effects.length ? totals(effects) : null,
    };
  });
  const comparisons = order.slice(0, -1).map((reference, i) => {
    const rows = groups.map((t) => t.comparisons[i]);
    assert(rows.every((t) => t.variance !== null && t.reference === reference));
    const delta = sum(rows.map((t) => t.delta)),
      changedBlocks = sum(rows.map((t) => t.changedBlocks));
    const se = Math.sqrt(sum(rows.map((t) => t.variance ?? 0)));
    assert.equal(
      delta,
      results[results.length - 1].funded.repeated - results[i].funded.repeated,
    );
    return {
      reference,
      delta,
      changedBlocks,
      se: round(se),
      interval:
        changedBlocks >= 10 && se > 0
          ? [round(delta - 1.96 * se), round(delta + 1.96 * se)]
          : null,
      access: totals(rows.map((t) => t.access)),
    };
  });
  return {
    basis,
    teams,
    minutes:
      basis === "prospective" ? null : sum(groups.map((t) => t.minutes ?? 0)),
    results,
    comparisons,
  };
}
export function archive() {
  const all = Object.entries(panels).map(([panel, d]) => {
    const url = new URL(
      `../../resources/docs/matching-research/loss-${panel}.json`,
      import.meta.url,
    );
    const p: ReturnType<typeof summarize> = JSON.parse(
      readFileSync(url, "utf8"),
    );
    assert(
      p.panel === panel &&
        p.first === d.first &&
        p.pools === d.pools &&
        p.sensitivity.orders.length === 32,
    );
    return p;
  });
  const pairs = (basis: "pairs" | "combined") =>
    arms.slice(0, -1).map((k, i) =>
      aggregate(
        all.map((t) => t[basis][i]),
        [k, primary],
      ),
    );
  const orders = all[0].sensitivity.orders.map((_, i) => {
    const rows = all.map((t) => t.sensitivity.orders[i]);
    return {
      minutes: sum(rows.map((r) => r.minutes)),
      replaced: sum(rows.map((r) => r.replaced)),
      repeats: arms.map((_, j) => sum(rows.map((t) => t.repeats[j]))),
    };
  });
  const range = (xs: number[]) => [Math.min(...xs), Math.max(...xs)];
  const sensitivity = {
    minutes: range(orders.map((t) => t.minutes)),
    replaced: range(orders.map((t) => t.replaced)),
    delta: arms
      .slice(0, -1)
      .map((_, j) =>
        range(orders.map((t) => t.repeats[arms.length - 1] - t.repeats[j])),
      ),
  };
  return {
    trace: totals(all.map((t) => t.trace)),
    shared: aggregate(
      all.map((t) => t.shared),
      arms,
    ),
    pairs: pairs("pairs"),
    combined: pairs("combined"),
    prospective: aggregate(
      all.map((t) => t.prospective),
      arms,
    ),
    diagnostics: aggregate(
      all.map((t) => t.diagnostics),
      diagnostics,
    ),
    versusRetain: Object.fromEntries(
      modes.map((k) => [k, totals(all.map((t) => t.versusRetain[k]))]),
    ),
    direct: direct.slice(0, -1).map((before, i) => {
      const v = all.map((t) => t.direct[i]);
      assert(v.every((x) => x.before === before));
      const group = (k: "loss" | "gain") => ({
        existing: totals(v.map((t) => t[k].existing)),
        future: totals(v.map((t) => t[k].future)),
      });
      return {
        before,
        exposed: sum(v.map((t) => t.exposed)),
        different: sum(v.map((t) => t.different)),
        loss: group("loss"),
        gain: group("gain"),
      };
    }),
    sensitivity,
  };
}
if (import.meta.main) console.log(JSON.stringify(archive(), null, 2));
