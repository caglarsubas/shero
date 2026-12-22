import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  clockPanels,
  clockRules,
} from "../scripts/matching-research/benchmark-clock";
import {
  renewalBenchmark,
  renewalPanels,
} from "../scripts/matching-research/benchmark-renewal";
import type { renewalControls } from "../scripts/matching-research/benchmark-renewal-controls";
import { guaranteeRules } from "../scripts/matching-research/guarantee";
import {
  contactLimits,
  outreachRules,
  responseRates,
} from "../scripts/matching-research/renewal";
import { budgetLimits } from "../scripts/matching-research/review-budget";
import { n, round, seed } from "../scripts/matching-research/simulate";

type Panel = ReturnType<typeof renewalBenchmark>;
type Name = keyof typeof renewalPanels;
function file<T>(name: string): T {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/renewal-${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
const load = (key: Name) => file<Panel>(key);
function find(p: Panel, name: string) {
  const r = p.results.find((r) => r.policy === name);
  assert(r);
  return r;
}
test("fresh histories for both main samples and the subsequent credit comparison", () => {
  let end = clockPanels.followUp.first + clockPanels.followUp.pools;
  for (const k of [
    "standard",
    "stress",
    "confirmation",
    "replication",
    "followUp",
  ] as const) {
    const d = renewalPanels[k];
    expect(d.first).toBeGreaterThanOrEqual(end);
    end = d.first + d.pools;
  }
  expect(() => renewalBenchmark("unknown" as never)).toThrow("INVALID_PANEL");
  expect(() => renewalBenchmark("open", 201)).toThrow("INVALID_RUNS");
  expect(() => renewalBenchmark("standard", 1)).toThrow("INVALID_RUNS");
});
for (const k of Object.keys(renewalPanels) as Name[]) {
  test(`${k} preserves staffing, deadlines, consent limits and same-person reach`, () => {
    const p = load(k),
      base = find(p, "firstDispatch");
    expect(p).toMatchObject({
      ...renewalPanels[k],
      panel: k,
      seed,
      members: n,
      synthetic: true,
      limits: budgetLimits,
      contactLimits,
      rates: responseRates[renewalPanels[k].scenario],
    });
    const broad = k === "standard" || k === "open";
    expect(p.results.map((r) => r.policy)).toEqual([
      "adaptiveBudget",
      ...(broad
        ? [...guaranteeRules, ...Object.keys(clockRules)]
        : ["individual", "firstDispatch"]),
      ...outreachRules,
    ]);
    for (const r of p.results) {
      const a = r.activity,
        c = r.contact;
      expect(a.scheduled + a.expired).toBe(p.staffed);
      expect(a.saved).toBe(a.usedExtra + a.expired);
      expect(a.met + a.declined + a.cancelled + a.noShow).toBe(a.offered);
      expect(a.omittedLater + a.omittedOneWindow).toBe(0);
      expect(r.decisions.maxMeeting).toBeLessThanOrEqual(budgetLimits.meeting);
      expect(r.decisions.maxOffer).toBeLessThanOrEqual(budgetLimits.offer);
      if (r.policy !== "adaptiveBudget")
        expect(r.decisions.certified).toBe(a.usedExtra);
      expect(c.requests).toBe(c.renewals + c.coordinations);
      expect(c.requests).toBeLessThanOrEqual(p.pools * 11);
      expect(c.prompts).toBe(c.renewals + 2 * c.coordinations);
      expect(c.prompts).toBe(c.confirm + c.silent + c.decline);
      expect(c.prompts).toBeLessThanOrEqual(c.people * contactLimits.perMember);
      expect(c.confirmed).toBe(c.renewConfirmed + c.coordinateConfirmed);
      expect(c.offered).toBe(c.renewOffered + c.coordinateOffered);
      expect(c.met).toBe(c.renewMet + c.coordinateMet);
      expect(c.met + c.cancelled + c.noShow + c.declined).toBe(c.offered);
      expect(c.offered).toBeLessThanOrEqual(c.confirmed);
      if (r.policy !== "anyCapacity") {
        expect(c.full + c.omittedLater + c.omittedOneWindow).toBe(0);
        expect(c.offered).toBe(c.confirmed);
      }
      for (const g of ["all", "later", "both"] as const) {
        const b = r.blocked[g],
          ref = base.blocked[g],
          w = r.work[g],
          v = r.vsFirstDispatch[g];
        expect(b.people).toBe(ref.people);
        expect(b.blocked).toBe(ref.blocked);
        expect(b.blocked).toBe(b.common + b.unmatched);
        expect(b.blocked).toBe(b.baseDelivered + b.baseOpen + b.baseWithdrawn);
        expect(b.baseOverdueOpen).toBe(ref.baseOverdueOpen);
        expect(b.overdueCommon).toBeLessThanOrEqual(b.baseOverdueOpen);
        expect(b.overdueDelivered).toBeLessThanOrEqual(b.overdueCommon);
        expect(b.overdueMet).toBeLessThanOrEqual(b.overdueDelivered);
        expect(b.common).toBe(
          b.trialDelivered + b.trialOpen + b.trialWithdrawn,
        );
        expect(b.trialDelivered - b.commonBaseDelivered).toBe(
          b.addedDelivery - b.missedDelivery,
        );
        expect(b.trialMet28 - ref.baseMet28).toBe(
          b.gainedMeeting28 - b.lostMeeting28,
        );
        expect(b.trialOffered28 - ref.baseOffered28).toBe(
          b.gainedOffer28 - b.lostOffer28,
        );
        expect(w.opened).toBe(w.delivered + w.withdrawn + w.unresolved);
        expect(w.delivered).toBe(w.calendarOnTime + w.calendarLate);
        expect(w.delivered).toBe(w.eligibleOnTime + w.eligibleLate);
        expect(w.calendarEscalated).toBe(
          w.calendarOverdue + w.calendarLate + w.calendarWithdrawnLate,
        );
        expect(v.met28).toBe(r.byGroup[g].met28);
        expect(v.met28 - base.byGroup[g].met28).toBe(
          v.gainedMeeting - v.lostMeeting,
        );
        expect(v.offered28 - base.byGroup[g].offered28).toBe(
          v.gainedOffer - v.lostOffer,
        );
      }
    }
    for (const contrast of p.contrasts) {
      const r = find(p, contrast.policy),
        ref = find(p, contrast.reference);
      for (const d of [
        contrast.laterMet28,
        contrast.blockedMet28,
        contrast.overdueDelivered,
        contrast.prompts,
      ]) {
        expect(d.higher + d.tied + d.lower).toBe(p.pools);
        expect(d.se).toBeGreaterThanOrEqual(0);
      }
      expect(contrast.blockedMet28.delta).toBe(
        round(
          (r.blocked.all.trialMet28 - ref.blocked.all.trialMet28) / p.pools,
        ),
      );
      expect(contrast.laterMet28.delta).toBe(
        round((r.byGroup.later.met28 - ref.byGroup.later.met28) / p.pools),
      );
    }
  });
}
test("prior controls and the extended world agree on fixed and adaptive reviews", () => {
  const controls = file<ReturnType<typeof renewalControls>>("controls");
  for (const k of ["standard", "open"] as const) {
    const p = load(k);
    expect(controls[k].roster.staffed).toBe(p.staffed);
    for (const policy of ["selectedGuard", "adaptiveBudget"]) {
      const ref = controls[k].results.find((r) => r.policy === policy);
      assert(ref);
      const previous = find(p, "adaptiveBudget");
      const { activity, all, later, both } =
        policy === "selectedGuard"
          ? p.fixed
          : { activity: previous.activity, ...previous.byGroup };
      expect(ref).toMatchObject({
        scheduled: activity.scheduled,
        usedExtra: activity.usedExtra,
        meetings: activity.met,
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
test("weak responses share the main calendar and no confirmations leave all outcomes unchanged", () => {
  const low = load("low"),
    normal = load("confirmation");
  expect(low.fixed).toEqual(normal.fixed);
  expect(find(low, "firstDispatch")).toEqual(find(normal, "firstDispatch"));
  const silent = load("silent"),
    ref = find(silent, "firstDispatch");
  for (const rule of outreachRules) {
    const r = find(silent, rule);
    expect(r.contact.prompts).toBeGreaterThan(0);
    expect(r.contact.confirmed + r.contact.offered + r.contact.met).toBe(0);
    expect(r.activity).toEqual(ref.activity);
    expect(r.work).toEqual(ref.work);
    expect(r.byGroup).toEqual(ref.byGroup);
  }
});
test("fresh replays reproduce the first saved renewal and coordination meetings", () => {
  const fresh = renewalBenchmark("standard", 79);
  const saved = load("standard");
  expect(fresh.examples.filter((e) => e.met)).toHaveLength(2);
  expect(fresh.examples).toEqual(saved.examples);
  expect(find(fresh, "anyCapacity").contact.fullOmittedLater).toBeGreaterThan(
    0,
  );
}, 120000);
