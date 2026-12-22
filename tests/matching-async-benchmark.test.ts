import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  asyncBenchmark,
  asyncPanels,
} from "../scripts/matching-research/benchmark-async";
import {
  asyncRules,
  caps,
  costs,
  workload,
  type AsyncRule,
} from "../scripts/matching-research/async-renewal";
import { riskCohorts } from "../scripts/matching-research/async-risk";
import type { asyncControls } from "../scripts/matching-research/benchmark-async-controls";
import { clockRules } from "../scripts/matching-research/benchmark-clock";
import { guaranteeRules } from "../scripts/matching-research/guarantee";
import { outreachRules } from "../scripts/matching-research/renewal";
import { budgetLimits } from "../scripts/matching-research/review-budget";
import { n, round, seed } from "../scripts/matching-research/simulate";

type Panel = ReturnType<typeof asyncBenchmark>;
type Name = keyof typeof asyncPanels;
function read<T>(key: string): T {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/async-${key}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
const saved = (k: Name) => read<Panel>(k);
const rules = Object.keys(asyncRules) as AsyncRule[];
function result(p: Panel, policy: string) {
  const r = p.results.find((x) => x.policy === policy);
  assert(r);
  return r;
}
test("loss fitting and validation precede all decision panels and fresh pools do not overlap", () => {
  let end = riskCohorts.validation.first + riskCohorts.validation.pools;
  for (const k of [
    "standard",
    "stress",
    "confirmation",
    "replication",
    "pressure",
  ] as const) {
    const cfg = asyncPanels[k];
    expect(cfg.first).toBeGreaterThanOrEqual(end);
    end = cfg.first + cfg.pools;
  }
  expect(() => asyncBenchmark("open", 201)).toThrow("INVALID_RUNS");
  expect(() => asyncBenchmark("standard", 1)).toThrow("INVALID_RUNS");
  expect(() => asyncBenchmark("unknown" as never)).toThrow("INVALID_PANEL");
});
for (const key of Object.keys(asyncPanels) as Name[]) {
  test(`${key} conserves staff time, risk and every offer against all three references`, () => {
    const p = saved(key);
    expect(p).toMatchObject({
      panel: key,
      synthetic: true,
      seed,
      members: n,
      ...asyncPanels[key],
      caps,
      costs,
      workload: workload[asyncPanels[key].load],
      lossTraining: riskCohorts,
      limits: budgetLimits,
    });
    const base = result(p, "firstDispatch"),
      instant = result(p, "protectCredit"),
      reserved = result(p, "reserved");
    const broad = key === "standard" || key === "open";
    expect(p.results.map((x) => x.policy)).toEqual([
      "adaptiveBudget",
      ...(broad
        ? [...guaranteeRules, ...Object.keys(clockRules), ...outreachRules]
        : ["individual", "firstDispatch", "combined", "protectCredit"]),
      ...rules,
    ]);
    for (const name of rules) {
      const r = result(p, name),
        q = r.queue,
        l = r.poolsWithLoss,
        c = r.contact,
        a = r.activity;
      const { limit, staff } = asyncRules[name];
      expect(q.proposed).toBe(q.riskBlocked + q.workloadBlocked + q.sent);
      expect(q.sent).toBe(c.requests);
      expect(q.prompts).toBe(c.prompts);
      expect(q.prompts).toBe(q.timely + q.late + q.silent);
      expect(q.timely).toBe(c.confirm + c.decline);
      expect(q.late).toBe(q.lateYes + q.lateDecline);
      expect(q.afterWeek).toBeLessThanOrEqual(q.late);
      expect(q.sent).toBe(q.incomplete + q.reviewed + q.unreviewed + q.closed);
      expect(q.reviewed).toBe(q.stale + q.approved);
      expect(c.confirmed).toBe(q.reviewed + q.unreviewed + q.closed);
      expect(q.approved).toBe(c.offered);
      expect(c.offered).toBe(c.met + c.declined + c.noShow + c.cancelled);
      expect(c.full + c.omittedLater + c.omittedOneWindow).toBe(0);
      expect(q.minutes).toBe(
        costs.case * q.sent +
          costs.perPrompt * q.prompts +
          costs.verify * q.reviewed,
      );
      if (staff !== "unlimited") {
        expect(q.maxWeekly).toBeLessThanOrEqual(p.workload.full);
        expect(q.maxRolling).toBeLessThanOrEqual(p.workload.rolling);
      }
      if (staff === "reserve") expect(q.unreviewed).toBe(0);
      if (limit) {
        expect(q.maxOffer).toBeLessThanOrEqual(caps[limit].offer);
        expect(q.maxMeeting).toBeLessThanOrEqual(caps[limit].meeting);
        expect(q.maxAccess).toBeLessThanOrEqual(caps[limit].access);
      } else expect(q.riskBlocked).toBe(0);
      expect(Math.max(l.offer, l.meeting, l.access)).toBeLessThanOrEqual(
        l.activated,
      );
      expect(l.activated).toBeLessThanOrEqual(q.approved);
      if (name === "terminalOnly") {
        expect(l.offer + l.meeting + l.access).toBe(0);
        expect(
          r.vsFirstDispatch.all.lostOffer + r.vsFirstDispatch.all.lostMeeting,
        ).toBe(0);
      }
      expect(a.scheduled + a.expired).toBe(p.staffed);
      expect(a.saved).toBe(a.usedExtra + a.expired);
      expect(a.usedExtra).toBe(r.decisions.certified);
      expect(r.decisions.maxMeeting).toBeLessThanOrEqual(budgetLimits.meeting);
      expect(r.decisions.maxOffer).toBeLessThanOrEqual(budgetLimits.offer);
      for (const [ref, d] of [
        [base, r.vsFirstDispatch.later],
        [reserved, r.vsReserved],
        [instant, r.vsInstant],
      ] as const) {
        expect(d.met28 - ref.byGroup.later.met28).toBe(
          d.gainedMeeting - d.lostMeeting,
        );
        expect(d.offered28 - ref.byGroup.later.offered28).toBe(
          d.gainedOffer - d.lostOffer,
        );
      }
      for (const group of ["all", "later", "both"] as const) {
        const b = r.blocked[group],
          w = r.work[group],
          previous = base.blocked[group];
        expect(b.people).toBe(previous.people);
        expect(b.baseOverdueOpen).toBe(previous.baseOverdueOpen);
        expect(b.overdueDelivered).toBeLessThanOrEqual(b.overdueCommon);
        expect(b.overdueMet).toBeLessThanOrEqual(b.overdueDelivered);
        expect(b.trialMet28 - previous.baseMet28).toBe(
          b.gainedMeeting28 - b.lostMeeting28,
        );
        expect(w.opened).toBe(w.delivered + w.unresolved + w.withdrawn);
        expect(w.calendarEscalated).toBe(
          w.calendarOverdue + w.calendarLate + w.calendarWithdrawnLate,
        );
      }
    }
    for (const c of p.contrasts) {
      const x = result(p, c.policy),
        b = result(p, c.reference);
      for (const z of [
        c.laterMet28,
        c.laterLostMeeting,
        c.blockedMet28,
        c.overdueDelivered,
        c.protectedLossPools,
      ]) {
        expect(z.higher + z.lower + z.tied).toBe(p.pools);
        expect(z.se).toBeGreaterThanOrEqual(0);
      }
      expect(c.laterMet28.delta).toBe(
        round((x.byGroup.later.met28 - b.byGroup.later.met28) / p.pools),
      );
      expect(c.blockedMet28.delta).toBe(
        round((x.blocked.all.trialMet28 - b.blocked.all.trialMet28) / p.pools),
      );
    }
  });
}
test("the 108 standard and 118 open controls agree with the independent readiness replay", () => {
  const controls = read<ReturnType<typeof asyncControls>>("controls");
  for (const k of ["standard", "open"] as const) {
    const p = saved(k);
    expect(p.staffed).toBe(controls[k].roster.staffed);
    for (const policy of ["selectedGuard", "adaptiveBudget"]) {
      const r = result(p, "adaptiveBudget");
      const { activity, all, later, both } =
        policy === "selectedGuard"
          ? p.fixed
          : { activity: r.activity, ...r.byGroup };
      const c = controls[k].results.find((x) => x.policy === policy);
      expect(c).toMatchObject({
        meetings: activity.met,
        scheduled: activity.scheduled,
        usedExtra: activity.usedExtra,
        met28: all.met28,
        offered28: all.offered28,
        laterMet28: later.met28,
        laterLostMeeting: later.lostMeeting,
        laterLostOffer: later.lostOffer,
        bothMet28: both.met28,
      });
    }
  }
});
test("delay, workload and cutoff checks leave the old policies unchanged, expired replies never match", () => {
  const standard = saved("standard");
  for (const k of ["slow", "busy", "short", "expired"] as const) {
    const p = saved(k);
    expect(p.fixed).toEqual(standard.fixed);
    for (const name of [
      "firstDispatch",
      "protectCredit",
      "combined",
      "adaptiveBudget",
    ]) {
      // The asynchronous reference changes when its staffing or timing
      // changes. Check the join to that panel, then compare absolute results.
      const { vsReserved, ...actual } = result(p, name);
      const { vsReserved: original, ...expected } = result(standard, name);
      expect(actual).toEqual(expected);
      for (const [panel, d] of [
        [p, vsReserved],
        [standard, original],
      ] as const) {
        const ref = result(panel, "reserved").byGroup.later;
        expect(d.met28 - ref.met28).toBe(d.gainedMeeting - d.lostMeeting);
        expect(d.offered28 - ref.offered28).toBe(d.gainedOffer - d.lostOffer);
      }
    }
  }
  const expired = saved("expired"),
    base = result(expired, "firstDispatch");
  for (const name of rules) {
    const r = result(expired, name);
    expect(r.queue.lateYes).toBeGreaterThan(0);
    expect(r.queue.timely + r.queue.reviewed + r.queue.approved).toBe(0);
    expect(r.activity).toEqual(base.activity);
    expect(r.work).toEqual(base.work);
    expect(r.byGroup).toEqual(base.byGroup);
  }
});
test("a fresh replay reproduces the first asynchronous cases without consulting future labels", () => {
  const p = asyncBenchmark("standard", 24),
    frozen = saved("standard");
  expect(p.examples.length).toBeGreaterThan(0);
  expect(p.examples).toEqual(frozen.examples.slice(0, p.examples.length));
  expect(result(p, "balancedCap").queue.riskBlocked).toBeGreaterThan(0);
}, 120000);
