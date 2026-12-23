// Two DC partners. All rates are scenarios, with no live inputs. Run with Node.
import assert from "node:assert/strict";

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const round = (x) => Number(x.toFixed(1));
const profiles = {
  lower: [0.4, 0.2],
  middle: [0.55, 0.3],
  upper: [0.75, 0.5],
  previous: [0.9, 0.9 ** 4],
};

// Shares of the original first-ready cohort active at a given age.
// Interpolate geometrically and extend the same decay after week four.
function share([w1, w4], age) {
  if (age < 0) return 0;
  return age === 0 ? 1 : w1 * (w4 / w1) ** ((age - 1) / 3);
}

const stages = (n) => [12, 12, n, n, n, n, n, n];
const invitations = stages(21);
const hosts = ["A", "A", "B", "B", "A", "B", "A", "B"];
const referrals = [0, 0, 0, 0, 2, 2, 1, 1];
const byHost = (name) => hosts.filter((h) => h === name).length * 8;
assert.deepEqual([byHost("A"), byHost("B"), sum(referrals)], [32, 32, 6]);

function active(profile, codes, laterYield = 0.5) {
  // Include week nine without new invitations to expose dependence on acquisition.
  return Array.from({ length: 9 }, (_, week) =>
    sum(
      codes.map(
        (n, i) => n * (i < 2 ? 0.5 : laterYield) * share(profile, week - i),
      ),
    ),
  );
}
const firstFour = [12, 12, 12, 12, 4, 4, 4, 4];
const fewerSends = invitations.map((n, i) => (i < 4 ? n : n - 8));
for (const [name, profile] of Object.entries(profiles)) {
  const weekly = active(profile, invitations);
  const row = [
    active(profile, firstFour)[7],
    active(profile, stages(12))[7],
    ...active(profile, stages(15)).slice(6, 8),
    ...weekly.slice(6, 8),
  ].map(round);
  const expected = {
    lower: [7.4, 15.3, 18, 18.8, 24.5, 25.8],
    middle: [10.2, 19.7, 22.7, 24, 30.7, 32.8],
    upper: [15.9, 27.8, 31, 33.6, 41.4, 45.4],
  };
  if (expected[name]) assert.deepEqual(row, expected[name]);
  else assert.equal(row[0], 20.4);
  console.log(name, "baseline, repeat, 15 and 21 per week", row);
}

const middle = profiles.middle;
const week8 = (codes, rate) => active(middle, codes, rate)[7];
const main = active(middle, invitations);
console.log(
  "Middle, including week nine without new entrants",
  main.map(round),
);
assert.deepEqual(
  main.map(round),
  [6, 9.3, 16.5, 21.2, 25, 28.1, 30.7, 32.8, 24],
);
assert.equal(round(week8(fewerSends)), 23.3);
assert.equal(round(week8(invitations, 0.4)), 26.6);
assert.equal(round(week8(invitations, 0.62)), 40.1);
const withoutFriends = invitations.map((n, i) => n - referrals[i]);
assert.equal(round(week8(withoutFriends)), 31.2);
const contributors = [
  Array(8).fill(8),
  withoutFriends.map((n) => n - 8),
  referrals,
];
assert.deepEqual(
  contributors.map((c) => round(week8(c))),
  [13.1, 18.1, 1.6],
);
// Stress the unknown weeks after the last external comparison point.
for (const tail of [0, middle[1]]) {
  const value = sum(
    invitations.map((n, i) => (n / 2) * (i < 3 ? tail : share(middle, 7 - i))),
  );
  assert.equal(round(value), tail ? 34.7 : 28);
}
for (const target of [30, 35, 40]) {
  const lo = week8(invitations, 0);
  const minimumYield = (target - lo) / (week8(invitations, 1) - lo);
  const weekly = Math.ceil((21 * minimumYield) / 0.5);
  assert.ok(
    week8(stages(weekly - 1)) < target && week8(stages(weekly)) >= target,
  );
  console.log(
    "Week-eight target, yield %, or weekly codes at 50%",
    target,
    Math.ceil(1000 * minimumYield) / 10,
    weekly,
  );
}

// Fixed invitation counts, independent people, no returns after a lapse.
// Track just the event "at least 30" by capping each week's count at 30.
function chance(profile, codes) {
  const size = 31;
  const index = (a, b) => Math.min(a, 30) * size + Math.min(b, 30);
  let prob = new Float64Array(size ** 2);
  prob[0] = 1;
  for (const [i, n] of codes.entries()) {
    const p7 = share(profile, 6 - i) / 2;
    const p8 = share(profile, 7 - i) / 2;
    const both = Math.min(p7, p8);
    for (let k = 0; k < n; k++) {
      const next = new Float64Array(prob.length);
      prob.forEach((p, j) => {
        if (!p) return;
        const a = Math.floor(j / size);
        const b = j % size;
        next[j] += p * (1 - Math.max(p7, p8));
        next[index(a + 1, b + 1)] += p * both;
        next[index(a + 1, b)] += p * (p7 - both);
        next[index(a, b + 1)] += p * (p8 - both);
      });
      prob = next;
    }
  }
  assert.ok(Math.abs(sum(prob) - 1) < 1e-10);
  return [sum(prob.filter((_, j) => j % size === 30)), prob[index(30, 30)]];
}
const odds = chance(middle, invitations).map((p) => round(100 * p));
assert.deepEqual(odds, [74.8, 54.4]);
console.log(
  "At least 30 in week eight, and in both weeks, conditional %",
  odds,
);

for (const [n, batches] of [
  [15, 1],
  [21, 2],
]) {
  const organic = stages(n).map((v, i) => v - 8 - referrals[i]);
  const views = sum(organic) / (0.01 * 0.25);
  const founderMinutes = (9.5 + 2 * batches + 2) * 60 + n * 12;
  assert.ok(founderMinutes <= 20 * 60);
  assert.equal(views, n === 15 ? 17600 : 32000);
  console.log(
    n,
    "organic codes, views, peak founder minutes",
    organic,
    views,
    founderMinutes,
  );
}
assert.equal(sum(invitations), 150);
assert.equal(2 * 30 + 90 + 100, 250);
