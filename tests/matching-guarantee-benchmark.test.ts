import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import type { budgetBenchmark } from "../scripts/matching-research/benchmark-budget";
import type { guaranteeControls } from "../scripts/matching-research/benchmark-guarantee-controls";
import {
  cohorts,
  guaranteeBenchmark,
} from "../scripts/matching-research/benchmark-guarantee";
import {
  guaranteeController,
  guaranteeRules,
} from "../scripts/matching-research/guarantee";
import {
  type deadlineBenchmark,
  deadlineBlock,
} from "../scripts/matching-research/benchmark-guarantee-deadlines";
import {
  type Obligation,
  recoveryRounds,
} from "../scripts/matching-research/recovery-obligations";
import { budgetLimits } from "../scripts/matching-research/review-budget";
import { round } from "../scripts/matching-research/simulate";
import { staffingWorld } from "../scripts/matching-research/adaptive-fixtures";
import { prepare } from "../scripts/matching-research/benchmark-adaptive";
import { loadFit } from "../scripts/matching-research/benchmark-downstream";
import { simulate } from "../scripts/matching-research/benchmark-staffing";
import { predictor } from "../scripts/matching-research/downstream-model";
import { references } from "../scripts/matching-research/downstream-sample";
import { reviewRoster } from "../scripts/matching-research/review-roster";

type Saved = ReturnType<typeof guaranteeBenchmark>;
type Panel = Saved["panels"][number];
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
function row(p: Panel, n: string) {
  const r = p.results.find((x) => x.policy === n);
  assert(r);
  return r;
}

test("the new holdouts keep pool identities disjoint from each other, the earlier follow-up and staffing comparisons", () => {
  let end = 57000;
  for (const panel of [
    cohorts.standard,
    cohorts.stress,
    cohorts.confirmation,
    cohorts.replication,
  ]) {
    expect(panel.first).toBeGreaterThanOrEqual(end);
    end = panel.first + panel.pools;
  }
  expect(cohorts.open.first).toBe(cohorts.standard.first);
  expect(cohorts.tight.first).toBe(cohorts.standard.first);
  expect(() => guaranteeBenchmark("comparison", 1)).toThrow("INVALID_RUNS");
  expect(() => guaranteeBenchmark("replication", 201)).toThrow("INVALID_RUNS");
});

function verify(panel: Panel) {
  const { pools, staffed } = panel;
  const fixed = row(panel, "selectedGuard"),
    prior = row(panel, "adaptiveBudget");
  const baseline = prior.audit;
  assert(baseline);
  expect(panel).toMatchObject(cohorts[panel.panel]);
  expect(panel.results.filter((r) => r.audit).map((r) => r.policy)).toEqual([
    "adaptiveBudget",
    ...guaranteeRules,
  ]);
  expect(fixed.byGroup.all.entrants).toBe(40 * pools);
  expect(prior.byGroup.later.entrants).toBe(28 * pools);
  for (const r of panel.results) {
    const c = r.activity;
    expect(c.scheduled + c.expired).toBe(staffed);
    expect(c.saved).toBe(c.expired + c.usedExtra);
    expect(c.omittedLater + c.omittedOneWindow).toBe(0);
    expect(c.met + c.noShow + c.cancelled + c.declined).toBe(c.offered);
    for (const name of [
      "all",
      "later",
      "oneWindow",
      "both",
      "finalIntake",
      "afterShift",
    ] as const) {
      const f = fixed.byGroup[name],
        b = prior.byGroup[name],
        t = r.byGroup[name];
      expect(t.entrants).toBe(f.entrants);
      expect(t.missingPeople28).toBeLessThanOrEqual(t.missingPeople);
      expect(t.recoveredPeople28).toBeLessThanOrEqual(t.missingPeople28);
      expect(t.recoveredOfferWeeks28).toBeLessThanOrEqual(
        t.missingOfferWeeks28,
      );
      for (const k of ["Meeting", "Offer"] as const) {
        const key = k === "Meeting" ? "met28" : "offered28";
        expect(t[key] - f[key]).toBe(t[`gained${k}`] - t[`lost${k}`]);
        expect(t[`persistentLoss${k}`] + t[`newLoss${k}`]).toBe(t[`lost${k}`]);
        expect(t[`persistentLoss${k}`] + t[`restored${k}`]).toBe(b[`lost${k}`]);
        expect(t[`retainedGain${k}`] + t[`newGain${k}`]).toBe(t[`gained${k}`]);
        expect(t[`retainedGain${k}`] + t[`droppedGain${k}`]).toBe(
          b[`gained${k}`],
        );
      }
    }
    if (!r.audit) continue;
    const { work, decisions: d, common } = r.audit;
    expect(d.first + d.second).toBe(c.usedExtra);
    expect(d.second).toBeLessThanOrEqual(d.first);
    expect(d.maxMeeting).toBeLessThanOrEqual(budgetLimits.meeting);
    expect(d.maxOffer).toBeLessThanOrEqual(budgetLimits.offer);
    expect(d.previews).toBe(
      d.seen + d.edge + d.joint + d.withdrawals + d.reserved + d.isolated,
    );
    expect(d.dueServed + d.dueBlocked).toBe(d.dueAttempts);
    expect(d.exceptions).toBeLessThanOrEqual(d.dueServed);
    expect(d.dueServed).toBeLessThanOrEqual(work.all.shifted);
    if (r.policy !== "adaptiveBudget") expect(d.certified).toBe(c.usedExtra);
    if (r.policy === "keepOptions") expect(d.exceptions).toBe(0);
    if (r.policy === "noExposure") expect(work.exposure.opened).toBe(0);
    expect(common.common).toBeLessThanOrEqual(
      Math.min(work.all.opened, baseline.work.all.opened),
    );
    expect(common.addedOnTime + common.missedOnTime).toBeLessThanOrEqual(
      common.earlier + common.later,
    );
    expect(work.all.opened).toBe(
      work.exposure.opened +
        work.failedShift.opened +
        work.miss.opened +
        work.cancelled.opened +
        work.noShow.opened +
        work.displaced.opened,
    );
    for (const group of Object.values(work)) {
      expect(group.opened).toBe(
        group.withdrawn + group.delivered + group.unresolved,
      );
      expect(group.opened).toBe(group.people + group.repeat);
      expect(group.delivered).toBe(group.onTime + group.late);
      expect(group.escalated).toBe(
        group.overdue + group.withdrawnLate + group.late,
      );
      expect(group.eligibleBefore28).toBeGreaterThanOrEqual(
        group.deliveredBy28,
      );
      expect(group.peopleEscalated).toBeLessThanOrEqual(group.escalated);
    }
  }
  for (const ex of panel.examples) {
    for (const red of ex.redemptions) {
      const claim = ex.claims.find(
        (t) => t.id === red.id && t.closed === red.week,
      );
      assert(claim);
      expect(claim.shifted).toBe(true);
      expect(claim.status).toBe("offered");
      expect(claim.opened).toBeLessThan(red.week);
      expect(Math.min(claim.arrival + 3, claim.due)).toBeLessThanOrEqual(
        red.week,
      );
      expect(red.week).toBeLessThan(claim.arrival + 4);
    }
  }
  for (const c of panel.contrasts) {
    const b = row(panel, c.reference),
      t = row(panel, c.policy);
    expect(c.laterMet28.delta).toBe(
      round((t.byGroup.later.met28 - b.byGroup.later.met28) / pools),
    );
    const { higher, tied, lower } = c.laterLostMeeting;
    expect(higher + tied + lower).toBe(pools);
  }
}
for (const mode of [
  "confirmation",
  "replication",
  "retrospective",
  "comparison",
] as const) {
  test(`saved ${mode} reconciles every offer, loss, recovery deadline, and risk account`, () => {
    const x: Saved = read(`guarantee-${mode}`);
    expect(x.limits).toEqual(budgetLimits);
    expect(x.recoveryRounds).toBe(recoveryRounds);
    expect(x.panels.map((p) => p.panel)).toEqual(
      mode === "comparison" ? ["standard", "open", "tight", "stress"] : [mode],
    );
    for (const p of x.panels) verify(p);
  });
}
test("all common controls reproduce the broad and historical replays with passive obligation tracking", () => {
  const broad: ReturnType<typeof guaranteeControls> =
    read("guarantee-controls");
  const comparison: Saved = read("guarantee-comparison");
  const earlier: ReturnType<typeof budgetBenchmark> = read("budget-followUp");
  const prior: Saved = read("guarantee-retrospective");
  for (const p of comparison.panels) {
    if (p.panel !== "open" && p.panel !== "standard") continue;
    const base = broad[p.panel];
    expect(base.roster.staffed).toBe(p.staffed);
    expect(p.first).toBe(base.first);
    for (const t of p.results.slice(0, 4)) {
      const a = base.results.find((r) => r.policy === t.policy);
      expect(a).toMatchObject({
        met28: t.byGroup.all.met28,
        usedExtra: t.activity.usedExtra,
        laterMet28: t.byGroup.later.met28,
        laterLostMeeting: t.byGroup.later.lostMeeting,
        laterLostOffer: t.byGroup.later.lostOffer,
      });
    }
  }
  const original = earlier.panels[0],
    p = prior.panels[0];
  expect(p.first).toBe(original.first);
  expect(p.pools).toBe(original.pools);
  for (const t of p.results.slice(0, 4)) {
    const ref = original.results.find((r) => r.policy === t.policy);
    assert(ref);
    expect(t.activity.usedExtra).toBe(ref.counts.usedExtra);
    for (const g of [
      "all",
      "later",
      "oneWindow",
      "both",
      "finalIntake",
    ] as const) {
      const r = ref.byGroup[g];
      expect(t.byGroup[g]).toMatchObject({
        met28: r.met28,
        offered28: r.offered28,
        gainedMeeting: r.gainedMeeting,
        lostMeeting: r.lostMeeting,
        lostOffer: r.lostOffer,
      });
    }
  }
});

test("deadline diagnostics use stable IDs, consider both weeks and exclude later opportunities", () => {
  const record: Obligation = {
    id: 15,
    arrival: 0,
    oneWindow: true,
    opened: 0,
    due: 2,
    reason: "miss",
    status: "open",
    escalated: true,
    absent: 0,
    blocked: 0,
    noEdge: 0,
  };
  const edge = { a: 0, b: 1 };
  const decisions = [0, 1, 2, 3].map((week) => ({
    week,
    ids: [4, 15, 9, 2],
    waits: [24, 18, 10, 2],
    edges: [edge, { a: 0, b: 2 }, { a: 2, b: 3 }],
    reference: [edge],
    deferred: [],
    capacity: 1,
  }));
  const rounds = decisions.map(() => ({ selected: [{ a: 2, b: 9 }] }));
  const reason = () => deadlineBlock(record, decisions, rounds);
  expect(reason()).toBe("fullBatch");
  rounds[2].selected = [{ a: 4, b: 9 }];
  expect(reason()).toBe("fullBatch");
  decisions[1].ids[1] = 20;
  expect(reason()).toBe("partnersTaken");
  decisions[2].edges.shift();
  expect(reason()).toBe("noPartner");
  decisions[2].ids[1] = 20;
  expect(reason()).toBe("neverReady");
  rounds[1].selected = [{ a: 9, b: 15 }];
  expect(reason).toThrow();
});

test("deadline audit accounts for every missed target including subsequent exits and late offers", () => {
  const report: ReturnType<typeof deadlineBenchmark> = read(
    "guarantee-deadlines",
  );
  expect(report.panels.map((p) => p.panel)).toEqual([
    "confirmation",
    "replication",
  ]);
  for (const p of report.panels) {
    const saved: Saved = read(`guarantee-${p.panel}`);
    expect(p).toMatchObject(cohorts[p.panel]);
    expect(p.results.map((r) => r.policy)).toEqual([
      "adaptiveBudget",
      "individual",
    ]);
    for (const r of p.results) {
      const audit = row(saved.panels[0], r.policy).audit;
      assert(audit);
      for (const key of ["all", "later", "both"] as const) {
        const { escalated, neverReady, noPartner, partnersTaken, fullBatch } =
          r[key];
        expect(escalated).toBe(audit.work[key].escalated);
        expect(neverReady + noPartner + partnersTaken + fullBatch).toBe(
          escalated,
        );
      }
    }
  }
});

test("a failed recovery offer on the saved staffing tape starts a new clock for the same member", () => {
  const saved: Saved = read("guarantee-comparison");
  const example = saved.panels[0].examples.find((e) => e.pool === 60313);
  assert(example);
  const study = prepare(),
    fit = loadFit();
  const pool = staffingWorld(example.pool, "correlated");
  const roster = reviewRoster(
    example.pool,
    pool.w.tape.weeks.length,
    "standard",
  );
  const c = guaranteeController(
    pool,
    study,
    predictor(fit.summary.heads),
    fit.cut.lossMax,
    "individual",
  );
  const { history } = simulate(
    pool,
    roster,
    references(study).previous,
    study,
    c.gate,
    c,
  );
  const claims = c.book.report().filter((o) => o.id === 15);
  expect(c.redemptions).toEqual(example.redemptions);
  expect(claims).toEqual(example.claims);
  expect(claims).toMatchObject([
    { reason: "miss", opened: 1, due: 3, closed: 3, shifted: true },
    { reason: "failedShift", opened: 3, due: 5, closed: 5, shifted: false },
  ]);
  expect(history.first[15]).toBe(3);
  const week = history.rounds[3];
  expect(
    [...(week.declined ?? []), ...week.cancelled, ...(week.noShow ?? [])].some(
      (p) => p.a === 15 || p.b === 15,
    ),
  ).toBe(true);
  expect(history.rounds[5].selected.some((p) => p.a === 15 || p.b === 15)).toBe(
    true,
  );
}, 120000);
