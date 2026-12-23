// No member data, files or network. Run with node uptake.mjs.
import assert from "node:assert/strict";
import {
  bothWeeks,
  fixed,
  hosts,
  issues,
  near,
  one,
  plan,
  result,
  sum,
  threshold,
} from "./audience.mjs";

const signup = 2 / 3,
  followThrough = 0.75;
near(signup * followThrough, 0.5);
const rates = [0.05, 0.1, 0.15, 0.25];
const joint = (uptake, a = 200, b = 150, conversion = 0.5, extras = false) =>
  hosts(a, b, { joint: true, uptake, conversion, extras });
const floor = (x) => Math.min(x.active[6], x.active[7]);
function lowerBound(test, high) {
  let low = 0;
  assert.ok(!test(low) && test(high));
  while (high - low > 1) {
    const m = Math.floor((low + high) / 2);
    if (test(m)) high = m;
    else low = m;
  }
  return high;
}
// First two A waves. At most eight codes in each. Evaluate the organizer
// decision separately from the counterfactual full-run comparison.
function passes([first, second]) {
  let p = 0;
  for (const [a, x] of first.entries())
    for (const [b, y] of second.entries()) {
      p += x * y * sum(issues([[a + b, 0.5]], a + b).slice(5));
    }
  return p;
}
function describe(v, spend = 60, laterSignup = signup) {
  const codes = sum(v.codes),
    ready = sum(v.ready);
  const signups = v.codes.map((n, i) => n * (i < 2 ? signup : laterSignup));
  assert.ok(v.ready.every((n, i) => n <= signups[i]));
  return {
    codes: one(codes),
    signups: one(sum(signups)),
    ready: one(ready),
    active: v.active.slice(6).map(one),
    floorOdds: one(100 * bothWeeks(v)),
    rangeOdds: one(100 * bothWeeks(v, 40)),
    cash: [spend / ready, spend / v.active[7]].map((x) => x.toFixed(2)),
  };
}
const table = rates.map((u) => {
  const basic = hosts(60, 100, { uptake: u });
  const extra = joint(u, 60, 100);
  const large = joint(u);
  const minAudience = threshold(0.5, u);
  const slot = plan(minAudience, 0.5, u);
  assert.ok(floor(slot) >= 30 && floor(plan(minAudience - 1, 0.5, u)) < 30);
  const testSize = lowerBound(
    (n) => passes(hosts(n, 0, { uptake: u }).weekly) >= 0.8,
    500,
  );
  return [
    100 * u,
    100 * u * signup,
    100 * passes(basic.weekly),
    basic.active[7],
    extra.active[7],
    large.active[7],
    minAudience,
    testSize,
  ].map(one);
});
console.log(
  "Request % / signup % before caps / A passes % / W8 four each, joint, large / W3–8 minimum new DC / test visits for 80%",
);
console.table(table);
const basic = hosts(60, 100, { uptake: 0.1 });
const high = joint(0.1);
const trial = sum(high.codes.slice(0, 2));
console.log(
  "Larger test reach, requests, issued, signup, ready",
  [
    sum(high.reach.slice(0, 2)),
    sum(high.reach.slice(0, 2)) * 0.1,
    trial,
    trial * signup,
    trial * 0.5,
  ].map(one),
);
console.log(
  "Four each",
  describe(basic),
  "Gross and DC viewers",
  sum(basic.attendance),
  sum(basic.reach),
);
console.log("Both from W3", describe(joint(0.1, 60, 100)));
console.log(
  "Large combined",
  describe(high),
  "both A tests first ready",
  sum(high.ready.slice(0, 2)),
  passes(high.weekly),
);
console.log(
  "97 net per week",
  describe(plan(97, 0.5, 0.1)),
  "246 net",
  describe(plan(246, 0.5, 0.1)),
);
for (const r of [0.5, 0.6]) {
  const needed = lowerBound(
    (k) => floor(joint(k / 1000, 200, 150, r)) >= 30,
    500,
  );
  assert.equal(needed, r === 0.5 ? 277 : 203);
  console.log(
    "Later code-to-ready yield and minimum request %",
    r,
    needed / 10,
  );
}
console.log(
  "Large rooms at 21% and later yield 60%",
  describe(joint(0.21, 200, 150, 0.6), 60, 0.75),
);
const paid = joint(0.1, 200, 150, 0.5, true);
const referred = result(
  high.weekly.map((p, i) => {
    const extra = [0, 0, 0, 0, 2, 2, 1, 1][i];
    if (!extra) return p;
    const out = Array(23).fill(0);
    for (const [k, m] of p.entries()) out[Math.min(22, k + extra)] += m;
    return out;
  }),
);
console.log(
  "Six referrals then ten additional requests for $100",
  describe(referred),
  describe(paid, 160),
  "net paid ready",
  sum(paid.ready) - sum(referred.ready),
);

// Additional host-only distribution to fresh DC adults who did not attend.
// Upper case gives every email click to Shero. No repeat or cross-channel credit.
function withMail(n) {
  const rows = high.weekly.slice(0, 2);
  for (const week of [3, 4]) {
    const wave = issues(
      [
        [200, 0.6 * 0.75 * 0.7 * 0.1],
        [150, 0.4 * 0.75 * 0.8 * (week === 3 ? 1 : 0.7) * 0.1],
        [n, 0.0128 * 0.2],
      ],
      22,
    );
    rows.push(wave);
  }
  return result([...rows, ...Array(4).fill(rows[3])]);
}
const mail = lowerBound((n) => floor(withMail(n)) >= 30, 10000);
for (const n of [1000, mail])
  console.log("Fresh deliveries W3–8 each", n, describe(withMail(n)));

// Stress the separate signup and readiness steps even if all codes fill.
const fullCodes = [8, 8, 22, 22, 22, 22, 22, 22];
for (const s of [0.5, signup, 0.8]) {
  const rate = s * followThrough;
  const v = result(fullCodes.map(fixed), rate, undefined, rate);
  console.log(
    "Full weeks, signup share, 75% follow through, active",
    s,
    v.active.slice(6, 8).map(one),
  );
}
assert.deepEqual(
  table.map((row) => row.slice(-2)),
  [
    [495, 374],
    [246, 187],
    [163, 124],
    [97, 74],
  ],
);
assert.equal(mail, 6643);
assert.deepEqual(describe(plan(246, 0.5, 0.1)).active.slice(0, 2), [30, 32.3]);
assert.deepEqual(
  table.map((row) => row.slice(1, 6)),
  [
    [3.3, 0.6, 1.5, 2.8, 7.2],
    [6.7, 8.1, 3, 5.7, 14.2],
    [10, 26, 4.6, 8.5, 20.8],
    [16.7, 66.2, 7.6, 14.2, 31],
  ],
);
assert.deepEqual(describe(paid).active, [17.4, 19.6, 14.1]);
assert.equal(describe(plan(246, 0.5, 0.1)).rangeOdds, 43.2);
assert.equal(one(passes(high.weekly) * 100), 83.6);
assert.equal(60 + 90 + 100, 250);
assert.ok((13.5 + 2) * 60 + 22 * 12 <= 1200);
console.log("Signup and scale checks passed");
