// Shared synthetic model for the audience and signup scenarios.
import assert from "node:assert/strict";

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const avg = (p) => sum(p.map((value, count) => value * count));
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, [x, y].join(" vs "));
const one = (x) => Number(x.toFixed(1));
const fixed = (n) => [...Array(n).fill(0), 1];
const later = (n) => [8, 8, ...Array(6).fill(n)];
const reachRate = (age, [w1, w4]) =>
  age < 0 ? 0 : age === 0 ? 1 : w1 * (w4 / w1) ** ((age - 1) / 3);

// Split weekly demand into independent groups. Stop at the issue limit.
// No carrying excess requests into a later week.
function issues(groups, cap, extra = 0) {
  const p = Array(cap + 1).fill(0);
  p[Math.min(cap, extra)] = 1;
  for (const [size, rate] of groups) {
    assert.ok(Number.isInteger(size) && size >= 0 && rate >= 0 && rate <= 1);
    for (let k = 0; k < size; k++) {
      for (let n = cap; n > 0; n--) {
        p[n] = (n === cap ? p[n] : p[n] * (1 - rate)) + p[n - 1] * rate;
      }
      p[0] *= 1 - rate;
    }
  }
  near(sum(p), 1);
  return p;
}

function result(
  weekly,
  yieldLater = 0.5,
  curve = [0.55, 0.3],
  yieldEarly = 0.5,
) {
  const codes = weekly.map(avg);
  const rate = (i) => (i < 2 ? yieldEarly : yieldLater);
  const ready = codes.map((n, i) => n * rate(i));
  const active = Array.from({ length: 9 }, (_, w) =>
    sum(ready.map((n, i) => n * reachRate(w - i, curve))),
  );
  return { weekly, codes, ready, active, rate, curve };
}

// A is shown first, so assign all modeled cross-host duplicates to B.
// The repeat fraction refers to any previous touch by that same host.
function hosts(
  a,
  b,
  {
    joint = false,
    repeat = 0.3,
    cross = 0.2,
    uptake = 0.25,
    conversion = 0.5,
    extras = false,
    onlyTwoB = false,
  } = {},
) {
  const reach = [],
    attendance = [];
  let aAll = 0,
    bShared = 0;
  const rows = Array.from({ length: 8 }, (_, i) => {
    const hasA = joint || [0, 1, 4, 6].includes(i);
    const hasB =
      (joint ? i >= 2 : [2, 3, 5, 7].includes(i)) && (!onlyTwoB || i < 4);
    const aNew = 0.6 * 0.75 * (i === 0 ? 1 : 1 - repeat);
    const bNew = 0.4 * 0.75 * (i === 2 ? 1 : 1 - repeat);
    aAll += hasA ? a * aNew : 0;
    bShared += hasB ? b * bNew * cross : 0;
    assert.ok(bShared <= aAll + 1e-9);
    const waves = [
      [hasA ? a : 0, aNew],
      [hasB ? b : 0, bNew * (1 - cross)],
    ];
    attendance.push(sum(waves.map(([n]) => n)));
    reach.push(sum(waves.map(([n, r]) => n * r)));
    return issues(
      waves.map(([n, r]) => [n, r * uptake]),
      i < 2 ? 8 : 22,
      extras ? [0, 0, 0, 0, 2, 2, 6, 6][i] : 0,
    );
  });
  return { ...result(rows, conversion), reach, attendance };
}

// Condition on the first two tests actually delivering eight invitations each.
// Later input is measured new DC adults per week, after all deductions.
function plan(n, conversion = 0.5, uptake = 0.25, curve, cap = 22) {
  return result(
    [fixed(8), fixed(8), ...Array(6).fill(issues([[n, uptake]], cap))],
    conversion,
    curve,
  );
}
function threshold(conversion, uptake = 0.25) {
  const works = (n) =>
    Math.min(...plan(n, conversion, uptake).active.slice(6, 8)) >= 30;
  let low = 0,
    high = 500;
  assert.ok(!works(low) && works(high));
  while (high - low > 1) {
    const n = Math.floor((high + low) / 2);
    if (works(n)) high = n;
    else low = n;
  }
  return high;
}

// Preserve counts up to 40, pooling larger counts in one overflow bucket.
// A ready person may lapse but never reactivates.
function bothWeeks({ weekly, rate, curve }, max = Infinity) {
  return jointCounts(
    weekly,
    (i) => {
      const first = rate(i) * reachRate(6 - i, curve);
      const second = rate(i) * reachRate(7 - i, curve);
      return [first, second, Math.min(first, second)];
    },
    max,
  );
}

// Each invitation contributes to either, both or neither cutoff. Delayed
// first readiness can add someone at the second cutoff only.
function jointCounts(weekly, probabilities, max = Infinity) {
  const index = (x, y) => 42 * Math.min(x, 41) + Math.min(y, 41);
  let joint = new Float64Array(42 * 42);
  joint[0] = 1;
  for (const [i, dist] of weekly.entries()) {
    const [first, second, both] = probabilities(i);
    const neither = 1 - first - second + both;
    assert.ok(
      both >= 0 && both <= Math.min(first, second) && neither >= -1e-12,
    );
    const mixture = new Float64Array(joint.length);
    for (const [count, prob] of dist.entries()) {
      if (count > 0) {
        const step = new Float64Array(joint.length);
        joint.forEach((p, j) => {
          if (!p) return;
          const x = Math.floor(j / 42),
            y = j % 42;
          step[j] += p * neither;
          step[index(x + 1, y + 1)] += p * both;
          step[index(x + 1, y)] += p * (first - both);
          step[index(x, y + 1)] += p * (second - both);
        });
        joint = step;
      }
      if (prob) joint.forEach((p, j) => (mixture[j] += prob * p));
    }
    joint = mixture;
  }
  near(sum(joint), 1);
  const ok = (n) => n >= 30 && n <= max;
  return sum(joint.filter((_, j) => ok(Math.floor(j / 42)) && ok(j % 42)));
}

export {
  reachRate,
  jointCounts,
  sum,
  avg,
  near,
  one,
  fixed,
  later,
  issues,
  result,
  hosts,
  plan,
  threshold,
  bothWeeks,
};
