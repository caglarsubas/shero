import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  caps,
  costs,
  workload,
} from "../scripts/matching-research/async-renewal";
import {
  sharedBenchmark,
  sharedPanels,
} from "../scripts/matching-research/benchmark-shared";
import type { sharedPrior } from "../scripts/matching-research/benchmark-shared-controls";
import { sharedCohorts } from "../scripts/matching-research/shared-risk";
import {
  sharedRules,
  shifts,
  teamSize,
  type SharedRule,
} from "../scripts/matching-research/shared-types";
import { n, round, seed } from "../scripts/matching-research/simulate";

type Panel = ReturnType<typeof sharedBenchmark>;
type Name = keyof typeof sharedPanels;
function read<T>(name: string): T {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/shared-${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
const saved = (name: Name) => read<Panel>(name);
const controls = [
  "adaptiveBudget",
  "individual",
  "firstDispatch",
  "protectCredit",
  "reserved",
  "balancedCap",
];
function row(panel: Panel, name: string) {
  const r = panel.results.find((x) => x.policy === name);
  assert(r);
  return r;
}

test("teams are complete and fresh panels exclude training, validation and each other", () => {
  const { validation } = sharedCohorts;
  let end = validation.first + validation.pools;
  for (const k of [
    "standard",
    "pressure",
    "confirmation",
    "replication",
    "scarce",
  ] as const) {
    const { first, pools } = sharedPanels[k];
    expect(first).toBeGreaterThanOrEqual(end);
    end = first + pools;
  }
  for (const size of [0, 4, 9, 200.5, 404, NaN])
    expect(() => sharedBenchmark("standard", size)).toThrow("INVALID_RUNS");
  expect(() => sharedBenchmark("slow" as never)).toThrow("INVALID_PANEL");
});

for (const name of ["standard", "open", "busy", "tight", "pressure"] as const) {
  test(`${name} reproduces all six independent comparators including named members' outcomes`, () => {
    const p = saved(name),
      ref = read<ReturnType<typeof sharedPrior>>(`prior-${name}`);
    expect([p.first, p.pools, p.staffed, p.fixed]).toEqual([
      ref.first,
      ref.pools,
      ref.staffed,
      ref.fixed,
    ]);
    for (const policy of controls) {
      const a = row(p, policy),
        b = ref.results.find((r) => r.policy === policy);
      assert(b);
      for (const field of [
        "activity",
        "decisions",
        "contact",
        "byGroup",
        "work",
        "blocked",
        "vsFirstDispatch",
      ] as const)
        expect(a[field]).toEqual(b[field]);
      expect(a.minutes).toBe(b.queue.minutes);
    }
  });
}
for (const name of Object.keys(sharedPanels) as Name[]) {
  test(`${name} conserves minutes, approvals, risk and matched outcomes for each team policy`, () => {
    const p = saved(name);
    expect(p).toMatchObject({
      panel: name,
      synthetic: true,
      seed,
      members: n,
      ...sharedPanels[name],
      teamSize,
      teams: p.pools / teamSize,
      training: sharedCohorts,
      shifts,
      caps,
      costs,
      workload: workload[p.load],
    });
    expect(p.results.map((x) => x.policy)).toEqual([
      ...controls,
      ...Object.keys(sharedRules),
    ]);
    const base = row(p, "firstDispatch");
    for (const policy of Object.keys(sharedRules) as SharedRule[]) {
      const r = row(p, policy),
        d = r.desk,
        c = r.contact,
        l = r.loss;
      assert(d);
      const rule = sharedRules[policy];
      expect(d.proposed).toBe(d.sent + d.workloadBlocked + d.riskBlocked);
      expect(d.sent).toBe(d.incomplete + d.approved + d.unreviewed + d.stale);
      expect(d.sent).toBe(c.requests);
      expect(d.prompts).toBe(d.sent + d.coordSent);
      expect(d.prompts).toBe(d.timely + d.late + d.silent);
      expect([
        d.prompts,
        d.timelyYes,
        d.timelyDecline,
        d.coordApproved,
        d.approved,
      ]).toEqual([
        c.prompts,
        c.confirm,
        c.decline,
        c.coordinateOffered,
        c.offered,
      ]);
      expect(d.approved + d.stale + d.unreviewed).toBe(c.confirmed);
      expect(c.offered).toBe(c.met + c.cancelled + c.noShow + c.declined);
      expect(c.full + c.omitted + c.omittedLater + c.omittedOneWindow).toBe(0);
      expect(d.handoffMinutes).toBe(d.crossShift);
      expect(d.setupMinutes).toBe(
        d.sent * costs.case + d.prompts * costs.perPrompt,
      );
      expect(d.reviewMinutes).toBe(
        d.reviewed * costs.verify + d.handoffMinutes + d.partial * 2,
      );
      expect(r.minutes).toBe(d.setupMinutes + d.reviewMinutes);
      expect(d.peakWeekly).toBeLessThanOrEqual(teamSize * p.workload.full);
      expect(d.peakRolling).toBeLessThanOrEqual(teamSize * p.workload.rolling);
      if (!rule.split) expect(d.crossShift + d.partial).toBe(0);
      if (policy === "local") expect(d.borrowed).toBe(0);
      if (rule.limit) {
        const limit = caps[rule.limit];
        expect(d.maxOffer).toBeLessThanOrEqual(limit.offer);
        expect(d.maxMeeting).toBeLessThanOrEqual(limit.meeting);
        expect(d.maxAccess).toBeLessThanOrEqual(limit.access);
      } else expect(d.riskBlocked).toBe(0);
      expect(l.activated + l.repeatActivated).toBe(d.approved);
      expect(l.repeatActivated).toBe(d.repeat);
      expect(l.repeated).toBeLessThanOrEqual(d.repeat);
      expect(
        Math.max(l.repeatAccess, l.repeatOffer, l.repeatMeeting),
      ).toBeLessThanOrEqual(l.repeated);
      expect(Math.max(l.offer, l.meeting, l.access)).toBeLessThanOrEqual(
        l.activated,
      );
      expect(r.activity.scheduled + r.activity.expired).toBe(p.staffed);
      for (const k of ["all", "later", "both"] as const) {
        const b = r.blocked[k],
          w = r.work[k];
        expect(b.people).toBe(base.blocked[k].people);
        expect(b.trialMet28 - b.baseMet28).toBe(
          b.gainedMeeting28 - b.lostMeeting28,
        );
        expect(b.overdueDelivered).toBeLessThanOrEqual(b.overdueCommon);
        expect(b.overdueMet).toBeLessThanOrEqual(b.overdueDelivered);
        expect(w.opened).toBe(w.delivered + w.unresolved + w.withdrawn);
      }
      for (const [compare, delta] of [
        ["balancedCap", r.vsDedicated],
        ["local", r.vsLocal],
        ["together", r.vsTogether],
        ["priority", r.vsPriority],
        ["firstDispatch", r.vsFirstDispatch.later],
      ] as const) {
        const prior = row(p, compare).byGroup.later;
        expect(delta.met28 - prior.met28).toBe(
          delta.gainedMeeting - delta.lostMeeting,
        );
        expect(delta.offered28 - prior.offered28).toBe(
          delta.gainedOffer - delta.lostOffer,
        );
        expect(delta.met28).toBe(r.byGroup.later.met28);
      }
    }
    for (const contrast of p.contrasts) {
      const a = row(p, contrast.policy),
        b = row(p, contrast.reference);
      for (const v of [
        contrast.blockedMet28,
        contrast.laterMet28,
        contrast.protectedLossPools,
        contrast.minutes,
        contrast.coordinated,
      ]) {
        expect(v.higher + v.tied + v.lower).toBe(p.teams);
        expect(v.se).toBeGreaterThanOrEqual(0);
      }
      expect(contrast.laterMet28.delta).toBe(
        round((a.byGroup.later.met28 - b.byGroup.later.met28) / p.pools),
      );
      expect(contrast.minutes.delta).toBe(
        round((a.minutes - b.minutes) / p.pools),
      );
    }
  });
}
test("busy teams can finish a joint review beyond the local limit and incur real handoff costs", () => {
  for (const name of ["busy", "scarce"] as const) {
    const p = saved(name),
      pooled = row(p, "priority");
    expect(row(p, "local").contact.coordinateOffered).toBe(0);
    expect(row(p, "balancedCap").contact.coordinateOffered).toBe(0);
    expect(pooled.contact.coordinateOffered).toBeGreaterThan(0);
    expect(pooled.desk?.borrowed).toBeGreaterThan(0);
    expect(pooled.desk?.crossShift).toBeGreaterThan(0);
    expect(pooled.desk?.partial).toBeGreaterThan(0);
  }
});
test("a fresh two-team run reproduces the saved event trace", () => {
  const run = sharedBenchmark("standard", 8);
  expect(run.examples.length).toBeGreaterThan(0);
  expect(run.examples).toEqual(
    saved("standard").examples.slice(0, run.examples.length),
  );
}, 120000);
