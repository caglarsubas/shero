// Shared synthetic assumptions for first readiness and delayed weekly activity.
import assert from "node:assert/strict";
import { avg, jointCounts, near, reachRate, sum } from "./audience.mjs";

const product = (xs) => xs.reduce((v, p) => v * p, 1);
// Cumulative conditional shares at each age, not independent marginals.
// Intake / verification started / all checks cleared / confirmed availability.
const lower = [
  [0.55, 0.75, 0.8, 0.8],
  [0.6, 0.8, 0.85, 0.85],
];
const middle = [
  [0.7, 0.85, 0.9, 0.9],
  [0.75, 0.9, 0.95, 0.9],
];
const better = [
  [0.8, 0.9, 0.9, 0.9],
  [0.85, 0.95, 0.95, 0.9],
];
const previous = [[0.75], [0.75]];
const immediate = [[1], [1]];
const initialSignup = 2 / 3;
const curve = [0.55, 0.3];

// Each wave starts on a weekly boundary. Late arrivals enter the next week's
// active pool at age zero. All earlier cohorts use the same survival curve.
function model(
  weekly,
  stages = middle,
  signup = initialSignup,
  activity = curve,
  tail = Infinity,
) {
  const [d7, d14] = stages.map(product);
  assert.ok(d7 <= d14 && d14 <= 1);
  const codes = weekly.map(avg);
  const signups = codes.map((n) => n * signup);
  const ready = Array.from(
    { length: codes.length + 1 },
    (_, i) => (signups[i] || 0) * d7 + (signups[i - 1] || 0) * (d14 - d7),
  );
  near(sum(ready), sum(signups) * d14);
  const active = ready.map((_, w) =>
    sum(
      ready.map((r, i) => (w - i > tail ? 0 : r * reachRate(w - i, activity))),
    ),
  );
  return { weekly, signups, ready, active, codes, d7, d14, signup, activity };
}
function odds(v, week, max = Infinity) {
  const { weekly, signup, d7, d14, activity } = v;
  const rate = (age) => reachRate(age, activity);
  return jointCounts(
    weekly,
    (i) => {
      const age = week - 1 - i;
      const ontime = signup * d7,
        later = signup * (d14 - d7);
      const first = ontime * rate(age) + later * rate(age - 1);
      const second = ontime * rate(age + 1) + later * rate(age);
      const both =
        (age >= 0 ? ontime * rate(age + 1) : 0) +
        (age >= 1 ? later * rate(age) : 0);
      return [first, second, both];
    },
    max,
  );
}

export {
  product,
  lower,
  middle,
  better,
  previous,
  immediate,
  initialSignup,
  curve,
  model,
  odds,
};
