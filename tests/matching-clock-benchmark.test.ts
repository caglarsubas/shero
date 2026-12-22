import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  clockBenchmark,
  clockPanels,
  clockRules,
} from "../scripts/matching-research/benchmark-clock";
import type { clockControls } from "../scripts/matching-research/benchmark-clock-controls";
import type { guaranteeBenchmark } from "../scripts/matching-research/benchmark-guarantee";
import { staffingWorld } from "../scripts/matching-research/adaptive-fixtures";
import { prepare } from "../scripts/matching-research/benchmark-adaptive";
import { loadFit } from "../scripts/matching-research/benchmark-downstream";
import { simulate } from "../scripts/matching-research/benchmark-staffing";
import { predictor } from "../scripts/matching-research/downstream-model";
import { references } from "../scripts/matching-research/downstream-sample";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import {
  guaranteeController,
  guaranteeRules,
} from "../scripts/matching-research/guarantee";
import { budgetLimits } from "../scripts/matching-research/review-budget";
import { recoveryRounds } from "../scripts/matching-research/recovery-obligations";
import { n, round, seed } from "../scripts/matching-research/simulate";

type Panel = ReturnType<typeof clockBenchmark>;
function read<T>(name: string): T {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
const saved = (p: keyof typeof clockPanels) => read<Panel>(`clock-${p}`);
function row(p: Panel, name: string) {
  const result = p.results.find((r) => r.policy === name);
  assert(result);
  return result;
}

test("separate confirmation, replication and follow-up samples leave all earlier cohorts behind", () => {
  let next = 69000;
  for (const panel of [
    "standard",
    "stress",
    "confirmation",
    "replication",
    "followUp",
  ] as const) {
    const p = clockPanels[panel];
    expect(p.first).toBeGreaterThanOrEqual(next);
    next = p.first + p.pools;
  }
  expect(() => clockBenchmark("standard", 1)).toThrow("INVALID_RUNS");
  expect(() => clockBenchmark("open", 201)).toThrow("INVALID_RUNS");
  expect(() => clockBenchmark("unknown" as never)).toThrow("INVALID_PANEL");
});

for (const key of Object.keys(clockPanels) as (keyof typeof clockPanels)[]) {
  test(`the ${key} replay reconciles deadlines, holds, member outcomes and risk charges`, () => {
    const p = saved(key);
    expect(p).toMatchObject({
      ...clockPanels[key],
      panel: key,
      synthetic: true,
      seed,
      members: n,
      limits: budgetLimits,
      recoveryRounds,
    });
    const previous = row(p, "individual");
    expect(p.results.map((r) => r.policy)).toEqual([
      "adaptiveBudget",
      ...(["standard", "historical", "open"].includes(key)
        ? guaranteeRules
        : ["individual", "reserveDue"]),
      ...Object.keys(clockRules),
    ]);
    for (const r of p.results) {
      const d = r.decisions,
        a = r.activity,
        t = r.reservation;
      expect(a.saved).toBe(a.usedExtra + a.expired);
      expect(a.scheduled + a.expired).toBe(p.staffed);
      expect(a.omittedLater + a.omittedOneWindow).toBe(0);
      expect(d.first + d.second).toBe(a.usedExtra);
      if (r.policy !== "adaptiveBudget") expect(d.certified).toBe(a.usedExtra);
      expect(d.maxMeeting).toBeLessThanOrEqual(budgetLimits.meeting);
      expect(d.maxOffer).toBeLessThanOrEqual(budgetLimits.offer);
      expect(t.heldShifted).toBeLessThanOrEqual(t.heldServed);
      expect(t.heldServed).toBeLessThanOrEqual(t.held);
      expect(t.heldCreditUsed).toBeLessThanOrEqual(t.held);
      expect(t.targeted).toBe(t.firstChance + t.secondChance + t.laterChance);
      expect(t.targeted).toBe(d.dueServed);
      expect(t.targeted).toBeLessThanOrEqual(r.work.all.shifted);
      expect(t.repairedReleases).toBeLessThanOrEqual(t.repairs);
      expect(t.earlyExceptions).toBeLessThanOrEqual(
        Math.min(t.early, d.exceptions),
      );
      if (r.policy === "eligibleDispatch" || r.policy === "firstDispatch")
        expect(t.held).toBe(0);
      for (const w of Object.values(r.work)) {
        expect(w.opened).toBe(w.delivered + w.withdrawn + w.unresolved);
        expect(w.delivered).toBe(w.eligibleLate + w.eligibleOnTime);
        expect(w.delivered).toBe(w.calendarLate + w.calendarOnTime);
        expect(w.calendarOnTime + w.calendarLateButEligibleOnTime).toBe(
          w.eligibleOnTime,
        );
        expect(w.eligibleEscalated).toBe(
          w.eligibleLate + w.eligibleOverdue + w.eligibleWithdrawnLate,
        );
        expect(w.calendarEscalated).toBe(
          w.calendarLate + w.calendarOverdue + w.calendarWithdrawnLate,
        );
        expect(w.eligibleEscalated).toBeLessThanOrEqual(w.calendarEscalated);
        expect(w.eligiblePending).toBe(w.noChance + w.oneChance);
        expect(w.unresolved).toBe(w.eligiblePending + w.eligibleOverdue);
        expect(w.unresolved).toBe(w.calendarPending + w.calendarOverdue);
        expect(
          w.calendarEscalatedNoChance + w.calendarEscalatedOneChance,
        ).toBeLessThanOrEqual(w.calendarEscalated);
      }
      for (const g of ["later", "both"] as const) {
        const v = r.byGroup[g],
          d = g === "later" ? r.laterVsIndividual : r.bothVsIndividual;
        expect(v.met28 - p.fixed[g].met28).toBe(
          v.gainedMeeting - v.lostMeeting,
        );
        expect(v.offered28 - p.fixed[g].offered28).toBe(
          v.gainedOffer - v.lostOffer,
        );
        expect(v.met28 - previous.byGroup[g].met28).toBe(
          d.gainedMeeting - d.lostMeeting,
        );
        expect(v.offered28 - previous.byGroup[g].offered28).toBe(
          d.gainedOffer - d.lostOffer,
        );
      }
      const c = r.vsIndividual;
      expect(c.common).toBeLessThanOrEqual(
        Math.min(previous.work.all.opened, r.work.all.opened),
      );
      expect(c.addedDelivery).toBeLessThanOrEqual(c.earlier);
      expect(c.missedDelivery).toBeLessThanOrEqual(c.later);
      expect(c.addedCalendarOnTime).toBeLessThanOrEqual(c.earlier);
      expect(c.missedCalendarOnTime).toBeLessThanOrEqual(c.later);
    }
    for (const [name, check] of [
      ["eligibleReserved", p.holdEffect.eligible],
      ["firstAvailable", p.holdEffect.first],
    ] as const) {
      const t = row(p, name).reservation;
      expect(check.held).toBe(t.held);
      expect(check.changedCurrentOffer).toBeLessThanOrEqual(check.held);
      expect(check.earlier + check.later).toBeLessThanOrEqual(check.held);
      expect(check.addedByExpiry).toBeLessThanOrEqual(t.heldServed);
      expect(check.lostByExpiry).toBeLessThanOrEqual(check.later);
    }
    for (const c of p.contrasts) {
      const r = row(p, c.policy),
        b = row(p, c.reference);
      expect(c.laterMet28.delta).toBe(
        round((r.byGroup.later.met28 - b.byGroup.later.met28) / p.pools),
      );
      expect(c.calendarOnTime.delta).toBe(
        round(
          (r.work.all.calendarOnTime - b.work.all.calendarOnTime) / p.pools,
        ),
      );
      const { higher, tied, lower } = c.eligibleOnTime;
      expect(higher + tied + lower).toBe(p.pools);
    }
  });
}

test("historical individual guarantees and broad budget controls match independent replays", () => {
  const p = saved("historical"),
    prior = read<ReturnType<typeof guaranteeBenchmark>>("guarantee-comparison")
      .panels[0];
  expect(p.first).toBe(prior.first);
  expect(p.pools).toBe(prior.pools);
  for (const name of ["adaptiveBudget", ...guaranteeRules]) {
    const b = prior.results.find((r) => r.policy === name);
    assert(b?.audit);
    const r = row(p, name);
    expect(r.activity).toEqual(b.activity);
    expect(r.byGroup).toEqual(b.byGroup);
    expect(r.decisions).toEqual(b.audit.decisions);
    expect(r.work.all.calendarOnTime).toBe(b.audit.work.all.onTime);
    expect(r.work.all.calendarEscalated).toBe(b.audit.work.all.escalated);
  }
  const broad = read<ReturnType<typeof clockControls>>("clock-controls");
  for (const key of ["standard", "open"] as const) {
    const p = saved(key),
      r = row(p, "adaptiveBudget");
    expect(p.staffed).toBe(broad[key].roster.staffed);
    expect(
      broad[key].results.find((v) => v.policy === "adaptiveBudget"),
    ).toMatchObject({
      usedExtra: r.activity.usedExtra,
      met28: r.byGroup.all.met28,
      laterMet28: r.byGroup.later.met28,
      laterLostOffer: r.byGroup.later.lostOffer,
      laterLostMeeting: r.byGroup.later.lostMeeting,
    });
  }
});

test("a single-window member receives an early replacement after cancellation on the saved pool", () => {
  const ex = saved("standard").examples.find((e) => e.pool === 70053);
  assert(ex?.prior);
  const pool = staffingWorld(ex.pool, "correlated"),
    study = prepare(),
    fit = loadFit();
  const roster = reviewRoster(ex.pool, pool.w.tape.weeks.length, "standard");
  for (const reserved of [false, true]) {
    const c = guaranteeController(
      pool,
      study,
      predictor(fit.summary.heads),
      fit.cut.lossMax,
      "individual",
      reserved ? clockRules.eligibleReserved : {},
    );
    const { history } = simulate(
      pool,
      roster,
      references(study).previous,
      study,
      c.gate,
      c,
    );
    const claim = c.book.report().find((r) => r.id === 15 && r.opened === 1);
    expect(claim).toEqual(reserved ? ex.claim : ex.prior);
    expect(claim).toMatchObject({
      oneWindow: true,
      reason: "cancelled",
      due: 3,
    });
    if (reserved) {
      expect(c.redemptions).toContainEqual({
        week: 2,
        id: 15,
        exception: true,
      });
      expect(
        history.rounds[2].selected.some((e) => e.a === 15 || e.b === 15),
      ).toBe(true);
      expect(claim).toMatchObject({
        closed: 2,
        status: "offered",
        blocked: 0,
        escalated: false,
      });
    } else
      expect(claim).toMatchObject({
        closed: 7,
        status: "withdrawn",
        escalated: true,
      });
  }
}, 120000);
