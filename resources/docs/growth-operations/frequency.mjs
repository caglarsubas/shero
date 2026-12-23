// DC local dates as printed, independent of time of day or the host machine.
// These are calendar observations, never an assumption of access or delivery.
import assert from "node:assert/strict";
import { avg, fixed, issues, one, sum } from "./audience.mjs";
import { better, model, odds } from "./cohorts.mjs";

function calendar(monday, a, b) {
  const start = Date.parse(monday);
  assert.equal(new Date(start).getUTCDay(), 1);
  const weeks = Array(10).fill("");
  for (const [host, dates] of [
    ["A", a],
    ["B", b],
  ]) {
    assert.equal(dates.length, new Set(dates).size);
    for (const date of dates) {
      const i = Math.floor((Date.parse(date) - start) / 604800000);
      assert.ok(i >= 0 && i < weeks.length);
      weeks[i] += host;
    }
  }
  return weeks;
}
const original = calendar(
  "2026-09-28",
  ["2026-10-02"],
  ["2026-10-01", "2026-11-12"],
);
const alternative = calendar(
  "2026-12-28",
  [
    "2026-12-28",
    "2027-01-06",
    "2027-01-10",
    "2027-01-12",
    "2027-01-16",
    "2027-01-17",
  ],
  ["2026-12-30", "2027-01-14", "2027-01-20", "2027-02-05", "2027-02-10"],
);
assert.deepEqual(original, ["AB", "", "", "", "", "", "B", "", "", ""]);
assert.deepEqual(alternative, [
  "AB",
  "AA",
  "AAAB",
  "B",
  "",
  "B",
  "B",
  "",
  "",
  "",
]);

const cap = (i) => (i < 2 ? 8 : 22);
function events(weeks, a, b, uptake = 0.1) {
  const visits = { A: 0, B: 0 };
  // Deduplicate the union in each week. Charge same-week overlap to B,
  // irrespective of which date came first. Repeats also apply within weeks.
  return weeks.map((list, i) => {
    const groups = Array.from(list, (host) => {
      const isA = host === "A";
      const first = visits[host]++ === 0;
      const fresh = (isA ? 0.6 : 0.4 * 0.8) * 0.75 * (first ? 1 : 0.7);
      return [isA ? a : b, fresh * uptake];
    });
    return issues(groups, cap(i));
  });
}
const filled = (weeks) => weeks.map((v, i) => fixed(v ? cap(i) : 0));
const strong = (weekly) => model(weekly, better, 0.75);
const cut = (v) => v.active.slice(-3, -1);
const pair = (v) => cut(v).map(one);
const totals = (v) =>
  [sum(v.codes), sum(v.signups), sum(v.ready.slice(0, -1)), ...cut(v)].map(one);
function report(name, v) {
  console.log(
    name,
    "codes, signup, first ready by close, final two active",
    totals(v),
    "weekly codes",
    v.codes.map(one).join(" "),
    "active incl. next week",
    v.active.map(one).join(" "),
  );
}
const high = events(original, 200, 150);
const frequent = events(alternative, 20, 20);
const stagger = ["A", "A", "", "B", "A", "B", "A", "B", "A", "B"];
for (const [label, dist] of [
  ["Original", high],
  ["Alternative", frequent],
  ["Double small", events(alternative, 40, 40)],
  ["Stagger", events(stagger, 200, 150)],
  ["Original filled", filled(original)],
  ["Alternative filled", filled(alternative)],
]) {
  report(label, model(dist));
  report(label + " improved", strong(dist));
}
report(
  "Stagger with improved uptake too",
  strong(events(stagger, 200, 150, 0.21)),
);
const path = (wave, count = 7) => [
  fixed(8),
  fixed(8),
  fixed(0),
  ...Array(count).fill(wave),
];
const target = path(fixed(20));
const improved = strong(target);
const central = model(target);
const weak = model(target, better, 0.75, [0.4, 0.2]);
for (const [name, v] of [
  ["19 codes", strong(path(fixed(19)))],
  ["20 codes", improved],
  ["20 central", central],
  ["20 weak returns", weak],
  ["22 central", model(path(fixed(22)))],
  ["22 central extended", model(path(fixed(22), 11))],
]) {
  report(name, v);
  console.log(
    "P both 30–40, both >=30",
    ...[40, Infinity].map((n) => one(100 * odds(v, v.weekly.length - 1, n))),
  );
}
const requireReach = (n, rate) => strong(path(issues([[n, rate]], 22)));
const clears = (v) => Math.min(...cut(v)) >= 30;
for (const [rate, threshold] of [
  [0.05, 408],
  [0.1, 204],
  [0.21, 96],
]) {
  const m = requireReach(threshold, rate);
  assert.ok(!clears(requireReach(threshold - 1, rate)) && clears(m));
  report("Fresh viewers " + threshold + " at " + rate, m);
  console.log(
    "Weekly mean codes",
    avg(m.weekly[3]),
    "P 30–40",
    one(100 * odds(m, 9, 40)),
  );
}
const repeatA = 200 * 0.6 * 0.75 * 0.7;
const repeatB = 150 * 0.4 * 0.8 * 0.75 * 0.7;
const repeatReach = repeatA + repeatB;
// Planning gaps against expected viewers, not guaranteed denominators.
const gaps = [0, repeatA, repeatB, repeatReach].map((n) => Math.ceil(204 - n));
assert.deepEqual(gaps, [204, 141, 179, 116]);
console.log("Additional fresh viewers needed, neither / A / B / both", gaps);
console.log(
  "Fresh repeat reach, email recipients if 1.28% click and 20% request",
  repeatReach,
  Math.ceil(20 / (0.0128 * 0.2)),
);
console.log(
  "Cost per W10 ready, per W10 active",
  ...[sum(improved.ready.slice(0, -1)), improved.active[9]].map((n) =>
    (60 / n).toFixed(2),
  ),
);

// Optimize the smaller cutoff over every subset of W4–10. Filling a week
// maximizes both expectations, so partial weeks cannot improve this bound.
const best = Array(8).fill(0);
const possible = [];
for (let mask = 0; mask < 128; mask++) {
  const counts = Array.from({ length: 7 }, (_, i) =>
    mask & (1 << i) ? 22 : 0,
  );
  const n = counts.filter(Boolean).length;
  const v = strong([8, 8, 0, ...counts].map(fixed));
  best[n] = Math.max(best[n], Math.min(...cut(v)));
  if (clears(v)) possible.push(counts.flatMap((k, i) => (k ? [] : [i + 4])));
}
console.log(
  "Best smaller active cutoff by number of full weeks",
  best.map(one),
  "feasible missed weeks",
  possible,
);
assert.deepEqual(possible, [[5], [4], []]);
assert.deepEqual(best.slice(5).map(one), [27.6, 31.1, 34]);
assert.deepEqual(totals(model(high)), [10.4, 6.9, 4, 0.9, 0.7]);
assert.deepEqual(totals(model(frequent)), [5.9, 3.9, 2.3, 0.5, 0.4]);
assert.deepEqual(
  totals(model(events(alternative, 40, 40))),
  [11.7, 7.8, 4.5, 1, 0.8],
);
assert.deepEqual(
  totals(model(events(stagger, 200, 150))),
  [43.3, 28.8, 16.5, 6, 5.5],
);
assert.deepEqual(
  totals(strong(events(stagger, 200, 150, 0.21))),
  [79, 59.3, 40.5, 16.1, 14.9],
);
assert.deepEqual(totals(strong(filled(original))), [30, 22.5, 15.5, 5.9, 4.8]);
assert.deepEqual(
  totals(strong(filled(alternative))),
  [104, 78, 53.9, 16.2, 13.2],
);
assert.deepEqual(totals(improved), [156, 117, 79.2, 31, 32.9]);
assert.deepEqual(totals(central), [156, 104, 58.8, 23, 24.5]);
assert.deepEqual(pair(weak), [24.6, 25.8]);
assert.deepEqual(pair(model(path(fixed(22)))), [25.3, 26.8]);
assert.deepEqual(pair(model(path(fixed(22), 11))), [30.1, 30.8]);
assert.ok(!clears(strong(path(fixed(19)))) && clears(improved));
assert.deepEqual(
  [improved, requireReach(204, 0.1), central].map((v) =>
    one(100 * odds(v, 9, 40)),
  ),
  [48.9, 41.1, 4.2],
);
assert.equal(one(repeatReach), 88.2);
assert.equal(15.5 * 60 + 20 * 12, 1170);
assert.equal(15.5 * 60 + 22 * 12, 1194);
assert.equal(15 + 45 + 90 + 100, 250);
console.log("Frequency and calendar checks passed");
