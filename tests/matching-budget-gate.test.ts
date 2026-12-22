import assert from "node:assert/strict";
import { test, expect } from "vitest";
import { staffingWorld } from "../scripts/matching-research/adaptive-fixtures";
import { prepare } from "../scripts/matching-research/benchmark-adaptive";
import { loadFit } from "../scripts/matching-research/benchmark-downstream";
import { simulate } from "../scripts/matching-research/benchmark-staffing";
import { budgetGate } from "../scripts/matching-research/budget-gate";
import { predictor } from "../scripts/matching-research/downstream-model";
import { references } from "../scripts/matching-research/downstream-sample";
import {
  type Opening,
  reviewBudget,
} from "../scripts/matching-research/review-budget";
import { reviewRoster } from "../scripts/matching-research/review-roster";

test("a budget sees stable IDs, previous interventions and the current queue without access to the event tape or future evidence", () => {
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads);
  const { previous } = references(study);
  let defer = 0,
    follow = 0,
    affected = 0;
  for (let i = 42000; i < 42200; i++) {
    const pool = staffingWorld(i, "correlated");
    const roster = reviewRoster(i, 11, "standard");
    const budget = reviewBudget("adaptiveBudget", fit.cut.lossMax);
    const seen: Opening[] = [];
    const live = simulate(
      pool,
      roster,
      previous,
      study,
      (s, ordinary, extra, offered) => {
        // Give the predictor only the visible slice of the fixture. The
        // resolver and all weeks of potential outcomes are unavailable.
        const now = {
          ...pool,
          get resolve(): never {
            throw new Error("OUTCOME_LEAK");
          },
          visible: pool.visible.map((week, j) =>
            j === s.week ? week : undefined,
          ) as typeof pool.visible,
          w: {
            ...pool.w,
            tape: {
              ...pool.w.tape,
              get weeks(): never {
                throw new Error("EVENT_LEAK");
              },
              arrival: pool.w.tape.arrival.map((t, id) =>
                s.ids.includes(id) ? t : NaN,
              ),
            },
          },
        };
        const gate = budgetGate(now, study, predict, (o) => {
          seen.push(o);
          return budget.decide(o);
        });
        return gate(s, ordinary, extra, offered);
      },
    );
    const control = reviewBudget("adaptiveBudget", fit.cut.lossMax);
    const reference = simulate(
      pool,
      roster,
      previous,
      study,
      budgetGate(pool, study, predict, control.decide),
    );
    assert.deepEqual(live.history, reference.history);
    assert.deepEqual(control.summary(), budget.summary());
    for (const o of seen) {
      const before = live.history.rounds.slice(0, o.week);
      for (const p of o.recipients) {
        expect(p.offered).toBe(
          before.some((r) =>
            r.selected.some((e) => e.a === p.id || e.b === p.id),
          ),
        );
        expect(p.arrival).toBe(pool.w.tape.arrival[p.id]);
      }
      const release = live.releases?.find((r) => r.week === o.week);
      if (release) {
        assert.deepEqual(
          o.recipients.map((p) => p.id),
          release.recipients,
        );
        assert.deepEqual(o.affected, release.neighbors);
        affected += o.affected.length;
      }
    }
    defer += budget.summary().afterDeferral;
    follow += budget.summary().second;
  }
  expect(defer).toBeGreaterThan(0);
  expect(follow).toBeGreaterThan(0);
  expect(affected).toBeGreaterThan(0);
}, 180000);
