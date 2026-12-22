import { expect, test } from "vitest";
import { targets } from "../scripts/matching-research/multi-language";
import {
  estimators,
  perTarget,
  type Model,
} from "../scripts/matching-research/multi-outcome";
import { selectOutcomes } from "../scripts/matching-research/outcome-selection";

function models(scores = [0.5, 0.2, 0.4, 0.6, 0.8]): Model[] {
  return estimators.map((name, i) => ({
    name,
    heads: perTarget(() => ({
      weights: null,
      platt: { slope: 1, intercept: 0 },
      raw: () => {
        throw new Error("selection must use calibrated probabilities");
      },
      calibrated: (input) => {
        if ("label" in input) throw new Error("label passed to predictor");
        return scores[i];
      },
    })),
  }));
}
function rows(count: number, positive: number) {
  return Array.from({ length: count }, (_, i) => ({
    structured: [0],
    language: [0.2, 0.3, 0.4],
    label: i < positive,
  }));
}
const regime = (n: number, k: number) => perTarget(() => rows(n, k));

test("each outcome selects its own frozen head using calibrated validation risks", () => {
  const candidates = models().reverse();
  const split = () => perTarget((t) => rows(50, (targets.indexOf(t) + 1) * 10));
  const { model, decisions } = selectOutcomes(candidates, {
    normal: split(),
    stress: split(),
  });
  expect(model.name).toBe("selected");
  expect(targets.map((t) => decisions[t].winner)).toEqual([
    "laya",
    "semif",
    "decider",
    "stack",
  ]);
  for (const t of targets) {
    const winner = candidates.find((c) => c.name === decisions[t].winner);
    expect(model.heads[t]).toBe(winner?.heads[t]);
    expect(decisions[t].fallback).toBe(false);
    expect(decisions[t].risks.map((r) => r.name)).toEqual(estimators);
  }
  expect(JSON.parse(JSON.stringify(decisions))).toEqual(decisions);
});

test("normal and stress have equal weight despite a tenfold difference in sample size", () => {
  const { decisions } = selectOutcomes(models(), {
    normal: regime(500, 50),
    stress: regime(50, 45),
  });
  const result = decisions.meeting;
  expect(result.counts).toEqual({
    normal: { count: 500, positive: 50, negative: 450 },
    stress: { count: 50, positive: 45, negative: 5 },
  });
  // Pooling observations would favor 0.2. The two regimes together favor 0.5.
  expect(result.winner).toBe("statistical");
  expect(result.fallback).toBe(false);
  const laya = result.risks[1];
  expect(laya.normal).toBeCloseTo(0.1, 12);
  expect(laya.stress).toBeCloseTo(0.58, 12);
  expect(laya.mean).toBeCloseTo(0.34, 12);
});

test("strict unrounded improvement wins and exact ties follow estimator order", () => {
  const validation = { normal: regime(50, 25), stress: regime(50, 25) };
  const tie = selectOutcomes(
    models([0.5, 0.5, 0.5, 0.5, 0.5]).reverse(),
    validation,
  );
  expect(tie.decisions.readiness.winner).toBe("statistical");
  const close = selectOutcomes(
    models([0.5001, 0.5, 0.5, 0.5, 0.5]).reverse(),
    validation,
  );
  const { winner, risks } = close.decisions.readiness;
  expect(winner).toBe("laya");
  expect(risks[0].mean).toBeCloseTo(0.25000001, 12);
  expect(risks[1].mean).toBe(0.25);
});

test("insufficient support in either regime falls back only on the affected outcomes", () => {
  const normal = regime(50, 5);
  const stress = regime(50, 5);
  normal.readiness = rows(49, 5);
  stress.acceptance = rows(50, 4);
  normal.cancellation = rows(50, 46);
  const { decisions } = selectOutcomes(models(), { normal, stress });
  for (const t of ["readiness", "acceptance", "cancellation"] as const) {
    expect(decisions[t]).toMatchObject({
      winner: "statistical",
      fallback: true,
    });
  }
  expect(decisions.meeting).toMatchObject({ winner: "laya", fallback: false });
  stress.meeting = [];
  const empty = selectOutcomes(models(), { normal, stress }).decisions.meeting;
  expect(empty).toMatchObject({ winner: "statistical", fallback: true });
  expect(empty.risks[0]).toEqual({
    name: "statistical",
    normal: 0.25,
    stress: null,
    mean: null,
  });
});

test("invalid candidates or evidence fail even when the support threshold is unmet", () => {
  const validation = { normal: regime(2, 1), stress: regime(2, 1) };
  const check = (candidates: Model[]) => selectOutcomes(candidates, validation);
  const valid = models();
  expect(() => check(valid.slice(1))).toThrow("INVALID_CANDIDATES");
  expect(() => check([...valid.slice(1), valid[2]])).toThrow(
    "INVALID_CANDIDATES",
  );
  expect(() =>
    check([...valid.slice(1), { ...valid[0], name: "selected" }]),
  ).toThrow("INVALID_CANDIDATES");
  const missing = models();
  Reflect.deleteProperty(missing[1].heads, "meeting");
  expect(() => check(missing)).toThrow("INVALID_HEAD");
  for (const p of [NaN, Infinity, -0.1, 1.1])
    expect(() => check(models([0, 0, 0, 0, p]))).toThrow("INVALID_PREDICTION");
  validation.stress.cancellation[0].label = 0 as unknown as boolean;
  expect(() => check(valid)).toThrow("INVALID_VALIDATION");
});
