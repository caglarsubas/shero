import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  budgetBenchmark,
  budgetCohorts,
} from "../scripts/matching-research/benchmark-budget";
import type { budgetControls } from "../scripts/matching-research/benchmark-budget-controls";
import type { releaseBenchmark } from "../scripts/matching-research/benchmark-release";
import {
  budgetLimits,
  budgetRules,
  followUpRules,
} from "../scripts/matching-research/review-budget";
import { round } from "../scripts/matching-research/simulate";
import { loadFit } from "../scripts/matching-research/benchmark-downstream";

const read = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
type Saved = ReturnType<typeof budgetBenchmark>;
type Panel = Saved["panels"][number];
function row(panel: Panel, name: string) {
  const r = panel.results.find((x) => x.policy === name);
  assert(r);
  return r;
}
function validate(panel: Panel) {
  const { pools, results, staffed, incremental } = panel;
  const rules =
    panel.panel === "followUp"
      ? [...budgetRules, ...followUpRules]
      : budgetRules;
  expect(panel).toMatchObject(budgetCohorts[panel.panel]);
  expect(new Set(results.map((r) => r.policy)).size).toBe(5 + rules.length);
  expect(results.filter((r) => r.decisions).map((r) => r.policy)).toEqual(
    rules,
  );
  const fixed = row(panel, "selectedGuard"),
    prior = row(panel, "protectedOpening"),
    ref = row(panel, "lossOnly");
  const trial = row(panel, "adaptiveBudget"),
    once = row(panel, "adaptiveOnce");
  expect(trial.byGroup.all.entrants).toBe(pools * 40);
  expect(trial.byGroup.later.entrants).toBe(pools * 28);
  expect(incremental?.pools ?? 0).toBe(trial.decisions?.second);
  expect(trial.counts.usedExtra - once.counts.usedExtra).toBe(
    incremental?.pools ?? 0,
  );
  for (const group of ["all", "later", "both"] as const) {
    const extra = incremental?.[group];
    expect(trial.byGroup[group].met28 - once.byGroup[group].met28).toBe(
      extra ? extra.gainedMeeting - extra.lostMeeting : 0,
    );
    expect(trial.byGroup[group].offered28 - once.byGroup[group].offered28).toBe(
      extra ? extra.gainedOffer - extra.lostOffer : 0,
    );
  }
  for (const r of results) {
    const { counts: c, decisions: d } = r;
    expect(c.scheduled + c.expired).toBe(staffed);
    expect(c.saved).toBe(c.expired + c.usedExtra);
    expect(c.offered).toBe(c.cancelled + c.noShow + c.declined + c.meetings);
    expect(c.laterPlacesLost + c.oneWindowPlacesLost).toBe(0);
    expect(c.claims).toBe(c.reoffered + c.exited + c.unresolved);
    if (d) {
      expect(c.usedExtra).toBe(d.first + d.second);
      expect(d.second).toBeLessThanOrEqual(d.first);
      expect(d.seen).toBe(
        c.usedExtra +
          d.limit +
          d.reserve +
          d.noTarget +
          d.threshold +
          d.cumulative,
      );
      if (r.policy !== "repeatLoss") {
        expect(d.maxMeeting).toBeLessThanOrEqual(budgetLimits.meeting);
        expect(d.maxOffer).toBeLessThanOrEqual(budgetLimits.offer);
      }
    }
    for (const group of [
      "all",
      "later",
      "oneWindow",
      "both",
      "afterRelease",
      "finalIntake",
    ] as const) {
      const t = r.byGroup[group],
        f = fixed.byGroup[group],
        p = prior.byGroup[group],
        b = ref.byGroup[group];
      expect(t.entrants).toBe(f.entrants);
      for (const kind of ["Meeting", "Offer"] as const) {
        const key = kind === "Meeting" ? "met28" : "offered28";
        expect(t[key] - f[key]).toBe(t[`gained${kind}`] - t[`lost${kind}`]);
        expect(t[key] - b[key]).toBe(t[`netVsLossOnly${kind}`]);
        expect(t[`netVsLossOnly${kind}`]).toBe(
          t[`gainedVsLossOnly${kind}`] - t[`lostVsLossOnly${kind}`],
        );
        expect(t[`forgoneGain${kind}`]).toBe(p[`recoveredGain${kind}`]);
        expect(t[`recoveredGain${kind}`]).toBeLessThanOrEqual(
          t[`forgoneGain${kind}`],
        );
        expect(t[`lost${kind}`] - b[`lost${kind}`]).toBe(
          t[`reintroducedLoss${kind}`] +
            t[`newLoss${kind}`] -
            t[`restoredPersistentLoss${kind}`] -
            t[`restoredNewLoss${kind}`],
        );
      }
    }
  }
  if (panel.panel === "followUp") {
    for (const name of followUpRules) {
      const follow = row(panel, name);
      expect(follow.decisions?.first).toBe(ref.counts.usedExtra);
      expect(follow.decisions?.second).toBe(
        follow.counts.usedExtra - ref.counts.usedExtra,
      );
    }
    const strict = row(panel, "reservedBudget");
    const cap = loadFit().cut.lossMax;
    expect(strict.decisions?.maxMeeting).toBeLessThanOrEqual(cap);
    expect(strict.decisions?.maxOffer).toBeLessThanOrEqual(2 * cap);
  }
  for (const contrast of panel.contrasts) {
    const a = row(panel, contrast.policy),
      b = row(panel, contrast.reference);
    expect(contrast.laterMet28.delta).toBe(
      round((a.byGroup.later.met28 - b.byGroup.later.met28) / pools),
    );
    const { higher, tied, lower } = contrast.laterLostMeeting;
    expect(higher + tied + lower).toBe(pools);
  }
}

test("development, diagnostic and held-out pools do not overlap", () => {
  const c = budgetCohorts;
  let end = 41000;
  for (const p of [
    c.standard,
    c.stress,
    c.confirmation,
    c.development,
    c.followUp,
  ]) {
    expect(p.first).toBeGreaterThanOrEqual(end);
    end = p.first + p.pools;
  }
  expect(c.open.first).toBe(c.standard.first);
  expect(c.tight.first).toBe(c.standard.first);
  expect(() => budgetBenchmark("confirmation", 1)).toThrow("INVALID_RUNS");
  expect(() => budgetBenchmark("comparison", 201)).toThrow("INVALID_RUNS");
});
for (const mode of [
  "development",
  "confirmation",
  "comparison",
  "followUp",
] as const) {
  test(`saved ${mode} reconciles risk accounts, budgets and the individual changes`, () => {
    const x: Saved = read(`budget-${mode}`);
    expect(x.mode).toBe(mode);
    expect(x.limits).toEqual(budgetLimits);
    expect(x.lossMax).toBe(loadFit().cut.lossMax);
    expect(x.panels.map((p) => p.panel)).toEqual(
      mode === "comparison"
        ? ["standard", "open", "tight", "stress", "retrospective"]
        : [mode],
    );
    for (const p of x.panels) validate(p);
  });
}
test("historical losses and forgone gains match the earlier follow-up and the common arms agree with the broad benchmark", () => {
  const data: Saved = read("budget-comparison");
  const broad: ReturnType<typeof budgetControls> = read("budget-controls");
  const old: ReturnType<typeof releaseBenchmark> = read("downstream-release");
  for (const p of data.panels) {
    if (p.panel === "standard" || p.panel === "open") {
      const panel = broad[p.panel];
      expect(p.first).toBe(panel.first);
      expect(p.staffed).toBe(panel.roster.staffed);
      for (const r of p.results.filter((x) => !x.decisions)) {
        expect(panel.results.find((a) => a.policy === r.policy)).toMatchObject({
          usedExtra: r.counts.usedExtra,
          met28: r.byGroup.all.met28,
          laterMet28: r.byGroup.later.met28,
          laterLostOffer: r.byGroup.later.lostOffer,
          laterLostMeeting: r.byGroup.later.lostMeeting,
        });
      }
    }
    if (p.panel === "retrospective") {
      expect(p.first).toBe(old.first);
      expect(p.pools).toBe(old.pools);
      const oldLoss = old.results.find((r) => r.policy === "lossOnly");
      assert(oldLoss);
      const ref = row(p, "lossOnly").byGroup;
      const a = oldLoss.laterVsProtected;
      expect(ref.later.met28).toBe(oldLoss.counts.laterMet28);
      expect(ref.later.forgoneGainMeeting).toBe(a.forgoneGainMeeting);
      expect(ref.afterRelease.entrants).toBe(a.afterReleaseEntrants);
      expect(ref.afterRelease.lostMeeting).toBe(
        a.previousLostMeetingAfterRelease -
          a.avoidedMeetingAfterRelease +
          a.newLossMeetingAfterRelease,
      );
    }
  }
});
