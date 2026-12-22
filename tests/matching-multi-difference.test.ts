import { expect, test } from "vitest";
import {
  replay,
  type OfferResult,
  type Snapshot,
} from "../scripts/matching-research/dynamic";
import {
  observe,
  sample,
  validateModels,
} from "../scripts/matching-research/multi-evaluation";
import { outcomeWorld } from "../scripts/matching-research/multi-fixtures";
import {
  perTarget,
  type Model,
} from "../scripts/matching-research/multi-outcome";

// With calibrated scores of one vs zero, each paired loss difference is
// exactly +1 for a negative observation and -1 for a positive one.
function constant(name: Model["name"], value: number): Model {
  return {
    name,
    heads: perTarget(() => ({
      weights: null,
      platt: { slope: 0, intercept: value ? 750 : -750 },
      raw: () => 0.5,
      calibrated: () => value,
    })),
  };
}
const counts = perTarget(() => ({ count: 2, positive: 1 }));
const fits = {
  models: [constant("stack", 1), constant("statistical", 0)],
  baseRate: perTarget(() => 0.5),
  summary: { training: counts, calibration: counts, coefficients: [] },
};

function collect(pools: OfferResult[][]) {
  const data = sample();
  const pending: number[] = [];
  let ready = 0;
  for (const [i, labels] of pools.entries()) {
    const pool = outcomeWorld("test", i, "correlated", 5);
    const decisions: Snapshot[] = [];
    let next = 0;
    const history = replay(
      pool.w.tape,
      5,
      (s) => {
        decisions.push(s);
        return s.week === 0 ? s.reference.slice(0, labels.length) : [];
      },
      () => labels[next++],
    );
    expect(next).toBe(labels.length);
    for (const s of decisions.slice(0, -1))
      ready += s.ids.filter((id) => history.completed[id] !== s.week).length;
    pending.push(ready);
    observe(data, pool, decisions, history);
  }
  expect(data.poolEnds.readiness).toEqual(pending);
  return data;
}

test("Brier differences center pool totals by target-specific row counts, including empty pools", () => {
  const data = collect([["cancelled"], ["met", "noShow", "met"], ["declined"]]);
  expect(data.poolEnds.acceptance).toEqual([1, 4, 5]);
  expect(data.poolEnds.meeting).toEqual([1, 4, 5]);
  expect(data.poolEnds.cancellation).toEqual([1, 4, 4]);
  const [stack, statistical] = validateModels(fits, data).comparisons;
  const differences = stack.calibrated.brierMinusStatistical;
  // Conditional cancellation has pool totals [-1,+3,0] over four labels.
  // Centered totals [-1.5,+1.5,0] give sqrt(3/2 * 4.5) / 4.
  expect(differences.cancellation).toEqual({ delta: 0.5, se: 0.6495191 });
  expect(differences.acceptance).toEqual({ delta: -0.6, se: 0.4995998 });
  expect(differences.meeting.delta).toBe(0.2);
  // Raw scores always use the same calibrated statistical baseline.
  expect(stack.raw.brierMinusStatistical.cancellation).toEqual({
    delta: 0,
    se: 0.3247595,
  });
  for (const result of Object.values(
    statistical.calibrated.brierMinusStatistical,
  ))
    expect(result).toEqual({ delta: 0, se: 0 });
  data.poolEnds.cancellation.pop();
  expect(() => validateModels(fits, data)).toThrow();
});

test("one pool cannot identify a cluster SE and missing boundaries fail validation", () => {
  const data = collect([["met", "cancelled"]]);
  const { calibrated } = validateModels(fits, data).comparisons[0];
  expect(calibrated.brierMinusStatistical.acceptance).toEqual({
    delta: -1,
    se: null,
  });
  data.poolEnds.acceptance.pop();
  expect(() => validateModels(fits, data)).toThrow();
});
