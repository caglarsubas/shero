// Synthetic signups, first readiness and weekly activity. No tracking or I/O.
import assert from "node:assert/strict";
import {
  fixed,
  hosts,
  issues,
  near,
  one,
  reachRate,
  sum,
} from "./audience.mjs";

import {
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
} from "./cohorts.mjs";

const after = (stages) =>
  stages.reduce((counts, p) => [...counts, counts.at(-1) * p], [100]);
for (const stages of [lower, middle, better]) {
  const [early, late] = stages.map(after);
  assert.ok(early.every((x, i) => x <= late[i]));
  console.log("Per 100, D7 and cumulative D14", early.map(one), late.map(one));
}
const ordinary = hosts(60, 100, { uptake: 0.1 }).weekly;
const joint = (uptake, a = 200, b = 150, extras = false) =>
  hosts(a, b, { joint: true, uptake, extras }).weekly;
const large = joint(0.1);
const full = (limit = 22, weeks = 8) => [
  fixed(8),
  fixed(8),
  ...Array(weeks - 2).fill(fixed(limit)),
];
const extend = (weekly, n) => [
  ...weekly,
  ...Array(n - weekly.length).fill(weekly.at(-1)),
];

function pass(v, proportion) {
  const [a, b] = v.weekly;
  let chance = 0;
  a.forEach((p, i) =>
    b.forEach((q, j) => {
      chance +=
        p * q * sum(issues([[i + j, v.signup * proportion]], i + j).slice(5));
    }),
  );
  return chance;
}
function report(name, v, spend = 60) {
  const w = v.codes.length;
  const byClose = sum(v.ready.slice(0, w));
  console.log(
    name,
    "codes / signups / ready by close / after D14 / W7 onward / $ per ready and active at close",
    ...[sum(v.codes), sum(v.signups), byClose, sum(v.ready)].map(one),
    v.active.slice(6).map(one).join(" "),
    (spend / byClose).toFixed(2),
    (spend / v.active[w - 1]).toFixed(2),
  );
}
const combined = joint(0.1, 60, 100);
const paid = joint(0.1, 200, 150, true);
const aggressive = joint(0.21);
for (const [name, waves] of Object.entries({
  ordinary,
  combined,
  large,
  paid,
  aggressive,
  full: full(),
})) {
  const spend = name === "paid" ? 160 : 60;
  report(name, model(waves), spend);
  console.log(
    "W8 lower / middle / better / previous",
    ...[lower, middle, better, previous].map((s) =>
      one(model(waves, s).active[7]),
    ),
  );
}
const base = model(large);
for (const v of [
  model(ordinary),
  base,
  model(large, previous),
  model(full()),
]) {
  const early = sum(v.signups.slice(0, 2));
  console.log(
    "First two waves: signups, ready, chance of five by each age",
    ...[
      early,
      early * v.d7,
      early * v.d14,
      100 * pass(v, v.d7),
      100 * pass(v, v.d14),
    ].map(one),
  );
}
const fullNow = model(full());
const highReach = model([
  fixed(8),
  fixed(8),
  ...Array(6).fill(issues([[246, 0.1]], 22)),
]);
report("246 new/wk", highReach);
report("All issued become ready, large", model(large, immediate, 1));
report("Large, no late", model(large, [middle[0], middle[0]]));
const withFriends = large.map((p, i) => {
  const counts = Array(p.length).fill(0);
  const extra = [0, 0, 0, 0, 2, 2, 1, 1][i];
  p.forEach((m, n) => (counts[Math.min(counts.length - 1, n + extra)] += m));
  return counts;
});
const paidLift = sum(model(paid).ready) - sum(model(withFriends).ready);
console.log("Net incremental ready from paid, by D14", paidLift);
const fullLate = model(full(), [[0], [1]]);
const needSignup = (initialSignup * 30) / fullNow.active[6];
const needReady = fullNow.d14 + (30 - fullNow.active[6]) / fullLate.active[6];
console.log("Minimum signup / D14 with D7 fixed", needSignup, needReady);
for (const n of [28, 29]) {
  const v = model(full(n));
  console.log(
    "Capacity, minutes, W7-8",
    n,
    15.5 * 60 + n * 12,
    v.active.slice(6, 8).map(one),
  );
}
const long = model(full(22, 13));
const scale = model(extend(aggressive, 10), better, 0.75);
// If the second wave needs the whole D14 window, keep week three empty.
const hold = model(
  [...scale.weekly.slice(0, 2), fixed(0), ...scale.weekly.slice(2)],
  better,
  0.75,
);
const schedule = model(extend(large, 13));
report("Full extension", long);
report("Upper case W10", scale);
report("Upper case W11, week 3 held", hold);
report("Large extension", schedule);
for (const v of [long, scale, hold]) {
  const first = v.weekly.length - 1;
  console.log(
    "Cutoffs, chance both >=30, both 30–40, if nobody active after age 4, weaker curve",
    first,
    one(100 * odds(v, first)),
    one(100 * odds(v, first, 40)),
    model(v.weekly, v === long ? middle : better, v.signup, curve, 4)
      .active.slice(first - 1, first + 1)
      .map(one),
    model(v.weekly, v === long ? middle : better, v.signup, [0.4, 0.2])
      .active.slice(first - 1, first + 1)
      .map(one),
  );
}
console.log(
  "Stepwise W9–10",
  ...[
    [0.1, initialSignup, middle],
    [0.21, initialSignup, middle],
    [0.21, 0.75, middle],
    [0.21, 0.75, better],
  ].map(([u, s, d]) =>
    model(extend(joint(u), 10), d, s)
      .active.slice(8, 10)
      .map(one),
  ),
);
console.log(
  "Ten signup waves, final week 11 includes late completions only",
  sum(scale.signups),
  scale.ready.map(one),
);
console.log(
  "First four weeks of rolling activity age coefficients",
  [0, 1, 2, 3, 4].map((i) => reachRate(i, curve)),
);
near(product(middle[0]), 0.48195);
near(product(middle[1]), 0.577125);
assert.deepEqual(
  model(large, previous).active.slice(6, 8).map(one),
  [13.4, 14.2],
);
assert.deepEqual(fullNow.active.slice(6, 8).map(one), [23.6, 25.5]);
assert.deepEqual(
  [ordinary, combined, large, paid, aggressive].map((w) =>
    model(w).active.slice(6, 8).map(one),
  ),
  [
    [2.3, 2.3],
    [4.1, 4.3],
    [10.2, 10.8],
    [12.9, 14.8],
    [19.7, 21.2],
  ],
);
assert.deepEqual(
  [
    pass(base, base.d7),
    pass(base, base.d14),
    odds(scale, 9, 40),
    odds(long, 12, 40),
  ].map((x) => one(x * 100)),
  [42.6, 60.1, 40.3, 40.7],
);
assert.deepEqual(scale.active.slice(8).map(one), [30.2, 31.5, 24.7]);
assert.deepEqual(
  [needSignup, needReady].map((x) => Math.ceil(x * 1000) / 10),
  [84.9, 74.8],
);
assert.deepEqual(hold.active.slice(9, 11).map(one), [29.9, 31.3]);
assert.ok(model(full(28)).active[6] < 30 && model(full(29)).active[6] >= 30);
assert.equal(paidLift.toFixed(2), "3.84");
assert.equal(15.5 * 60 + 29 * 12, 1278);
assert.ok(
  long.active[10] < 30 && long.active[11] >= 30 && long.active[12] >= 30,
);
assert.ok(needReady > fullNow.d14 && needSignup > initialSignup);
assert.equal(15.5 * 60 + 22 * 12, 1194);
assert.equal(60 + 100 + 90, 250);
console.log("Readiness and delay checks passed");
