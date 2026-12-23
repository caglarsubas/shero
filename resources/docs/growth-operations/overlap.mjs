// Aggregate, fictional audiences only. Run with node overlap.mjs.
import assert from "node:assert/strict";
import {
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
} from "./audience.mjs";

const middle = hosts(60, 100);
const together = hosts(60, 100, { joint: true });
// Compare the organizer floor with the earlier plan's higher pace.
const [first, second] = middle.weekly;
const bothFull = (p, q) => p[8] * q[8];
const test = issues([[50, 0.25]], 8);
let passed = 0;
for (const [i, p] of first.entries())
  for (const [j, q] of second.entries()) {
    const n = i + j;
    passed += p * q * sum(issues([[n, 0.5]], n).slice(5));
  }
const testRates = [passed, bothFull(first, second), bothFull(test, test)].map(
  (p) => one(100 * p),
);
assert.deepEqual(testRates, [66.2, 3.5, 91.2]);
console.log(
  "A reaches five newly ready / fills both waves / fills both with 50 fresh per wave, %",
  testRates,
);
const cases = {
  small: hosts(30, 20),
  middle,
  twoB: hosts(60, 100, { onlyTwoB: true }),
  disjoint: hosts(60, 100, { repeat: 0, cross: 0 }),
  noCross: hosts(60, 100, { cross: 0 }),
  halfCross: hosts(60, 100, { cross: 0.5 }),
  optimistic: hosts(60, 100, { conversion: 0.6, extras: true }),
  together,
  high: hosts(200, 150, { joint: true }),
};
console.log(
  "Case / gross / expected new DC / codes / first ready / W7 / W8 / W9 / first two ready",
);
for (const [key, v] of Object.entries(cases)) {
  console.log(
    key,
    ...[
      sum(v.attendance),
      sum(v.reach),
      sum(v.codes),
      sum(v.ready),
      ...v.active.slice(6),
      sum(v.ready.slice(0, 2)),
    ].map(one),
  );
}
console.log("Combined weekly audience", together.reach.map(one));
for (const [n, conversion] of [
  [88, 0.5],
  [97, 0.5],
  [72, 0.6],
  [97, 0.6],
  [100, 0.5],
]) {
  const t = plan(n, conversion);
  console.log(
    "Net per week / conversion / mean issues later / newly ready total / W7–9 / both 30+ % / both 30–40 %",
    n,
    conversion,
    avg(t.weekly[2]).toFixed(3),
    one(sum(t.ready)),
    ...t.active.slice(6).map(one),
    one(100 * bothWeeks(t)),
    one(100 * bothWeeks(t, 40)),
  );
}
for (const conversion of [0.5, 0.6])
  console.log(
    "Threshold by uptake 10%, 25%, 35%",
    conversion,
    [0.1, 0.25, 0.35].map((p) => threshold(conversion, p)),
  );
console.log(
  "Weak return W7–8",
  plan(97, 0.5, 0.25, [0.4, 0.2]).active.slice(6, 8).map(one),
);
console.log(
  "Capacity checks fixed 21, 22 and 22 with higher conversion",
  ...[
    result(later(21).map(fixed)),
    result(later(22).map(fixed)),
    result(later(22).map(fixed), 0.6),
  ].map((v) => v.active.slice(6, 8).map(one)),
);
console.log("Old 224 + 240 with 25% of smaller shared", 224 + 240 - 224 * 0.25);
near(sum(middle.reach), 158.1);
near(sum(together.reach), 267.3);
near(97 * 6 - sum(together.reach.slice(2)), 360.6);
assert.deepEqual(
  [plan(88), plan(97), plan(72, 0.6), plan(97, 0.6)].map((v) =>
    one(100 * bothWeeks(v, 40)),
  ),
  [35.8, 43.6, 41.6, 50.8],
);
near(sum(cases.disjoint.reach), 228);
assert.deepEqual(
  Object.values(cases).map((v) => v.active.slice(6, 8).map(one)),
  [
    [2.9, 2.5],
    [7.4, 7.6],
    [6.3, 4.5],
    [10.9, 11.7],
    [8.2, 8.7],
    [6.4, 5.9],
    [13.5, 15.4],
    [13.4, 14.2],
    [28.9, 31],
  ],
);
assert.deepEqual(
  [
    plan(88),
    plan(97),
    plan(72, 0.6),
    plan(97, 0.6),
    result(later(22).map(fixed)),
  ].map((v) => one(100 * bothWeeks(v))),
  [39.3, 49.1, 48.9, 88.4, 58.8],
);
for (const t of [middle, plan(97)])
  console.log(
    "At $60, cash per newly ready / per W8 active",
    (60 / sum(t.ready)).toFixed(2),
    (60 / t.active[7]).toFixed(2),
  );
assert.deepEqual(
  [72, 97].map((n) =>
    Math.ceil((n - 0.4 * 0.75 * 0.7 * 0.8 * 150) / (0.6 * 0.75 * 0.7)),
  ),
  [149, 228],
);
assert.deepEqual(
  [threshold(0.5), threshold(0.6), threshold(0.5, 0.1)],
  [97, 72, 246],
);
assert.deepEqual(
  result([8, 8, 15, 15, 17, 17, 21, 21].map(fixed), 0.6)
    .active.slice(6, 8)
    .map(one),
  [30.6, 34.2],
);
assert.equal(60 + 90 + 100, 250);
assert.equal((13.5 + 2) * 60 + 12 * 22, 1194);
assert.ok((13.5 + 2) * 60 + 12 * 23 > 1200);
assert.equal(
  one(100 * bothWeeks(result([12, 12, 21, 21, 21, 21, 21, 21].map(fixed)))),
  54.4,
);
console.log("Audience, uptake, capacity and activity checks passed");
