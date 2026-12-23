// Two partners in each scenario. Public counts are proxies, never permission.
import assert from "node:assert/strict";
import { fixed, issues, near, one, sum } from "./audience.mjs";
import { better, middle, model, odds, product } from "./cohorts.mjs";

const strong = (weekly) => model(weekly, better, 0.75);
const dc = (size, second = false) =>
  Math.floor(size * 0.54 * (second ? 0.8 : 1));
const community = [dc(2784), dc(959, true)];
const editions = [dc(6000), dc(3710, true)];
const even = (n, k) =>
  Array.from({ length: k }, (_, i) => Math.floor(n / k) + Number(i < n % k));
const intake = [8, 8, 0, ...Array(7).fill(22)];
function slices([a, b], first = 120) {
  assert.ok(a >= 2 * first);
  const counts = [first, first, 0, ...even(a - 2 * first + b, 7)];
  near(sum(counts), a + b);
  return counts;
}
const distinct = (sizes, rate) =>
  sizes.map((n, i) => issues([[n, rate]], intake[i]));
const pool = slices(community);
const summary = (v) =>
  [
    sum(v.codes),
    sum(v.signups),
    sum(v.ready.slice(0, 10)),
    ...v.active.slice(8, 10),
  ].map(one);
const report = (label, v) => {
  console.log(
    label,
    "codes / signups / first ready through W10 / active W9 W10",
    summary(v),
    "weekly codes",
    v.codes.map(one).join(" "),
  );
};
function gate(v) {
  const [a, b] = v.weekly;
  return sum(
    a.map(
      (x, i) =>
        x *
        sum(
          b.map(
            (y, j) =>
              y * sum(issues([[i + j, v.signup * v.d14]], i + j).slice(5)),
          ),
        ),
    ),
  );
}
const show = (name) => (v) => {
  report(name, v);
  console.log(
    "Mature first-ready W1-2, P pass, P W9/10 in range (full run)",
    one(sum(v.signups.slice(0, 2)) * v.d14),
    one(100 * gate(v)),
    one(100 * odds(v, 9, 40)),
  );
};
console.log("DC pools, slices", community, editions, pool);
const mail = 0.0128,
  request = 0.2;
const allLinks = distinct(pool, mail * request);
const direct = (visible) => distinct(pool, visible * 0.1);
for (const [tag, weekly] of [
  ["community, all clicks", allLinks],
  ["community, 25% click share", distinct(pool, mail * 0.25 * request)],
  ["community, half notice", direct(0.5)],
  ["community, 90% notice", direct(0.9)],
  ["community, everyone sees", direct(1)],
]) {
  show(tag)(model(weekly));
  show(tag + " stronger")(strong(weekly));
}
function passes(v) {
  return Math.min(...v.active.slice(8, 10)) >= 30;
}
function minUnits(fn, hi) {
  let lo = 0;
  assert.ok(!fn(lo) && fn(hi));
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fn(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}
const bps = minUnits((n) => passes(strong(distinct(pool, n / 10000))), 1000);
console.log("Request rate basis points first meeting goal", bps);
show("threshold")(strong(distinct(pool, bps / 10000)));

// First Shero link click per person. A is split into equal halves for tests.
// From W4 the same A and B lists receive each issue. A already had one send.
// In each week the first-click counts are binomial. Across weeks they share
// readers, so compute expectations only and do not apply the independent odds.
function repeat(share, sticky = false) {
  const [a, b] = editions;
  const first = (rate, prior) =>
    rate * share * (sticky ? Number(!prior) : (1 - rate * share) ** prior);
  const clicks = [];
  const weekly = intake.map((cap, i) => {
    const groups =
      i < 2
        ? [[a / 2, first(0.046, 0)]]
        : !cap
          ? []
          : [
              [a, first(0.046, i - 2)],
              [b, first(0.0337, i - 3)],
            ];
    clicks.push(sum(groups.map(([n, p]) => n * p)));
    return issues(
      groups.map(([n, p]) => [n, p * request]),
      cap,
    );
  });
  assert.ok(sum(clicks) <= a + b);
  return { clicks, weekly };
}
for (const [share, sticky] of [
  [0.25, true],
  [0.25, false],
  [0.5, false],
  [1, false],
]) {
  const { clicks, weekly } = repeat(share, sticky);
  console.log(
    "Issue click share, fixed clickers, new DC clicks",
    share,
    sticky,
    clicks.map(one),
  );
  report("Repeat middle", model(weekly));
  report("Repeat stronger", strong(weekly));
}
const necessary = minUnits(
  (n) => passes(strong(repeat(n / 10000).weekly)),
  10000,
);
console.log("Minimum share of all issue clickers in basis points", necessary);
const welcome = (1983 * 7) / 61;
console.log(
  "Weekly additions, synthetic DC adds, requests",
  welcome,
  welcome * 0.54,
  welcome * 0.54 * 0.0337 * request,
);

// Consider buying one presenting slot from an alternate B after A passes. A contributes no
// other codes that week, giving B the full capacity as an optimistic bound.
const paidN = dc(2000, true);
for (const rate of [mail, 0.02]) {
  const weekly = intake.map((cap, i) =>
    i === 8 ? issues([[paidN, rate * request]], cap) : fixed(0),
  );
  for (const v of [model(weekly), strong(weekly)]) {
    report("Paid " + rate, v);
    console.log(
      "W9 paid ready, dollars per ready",
      sum(v.ready),
      (100 / sum(v.ready)).toFixed(2),
    );
  }
}
for (const [reg, stages] of [
  [2 / 3, middle],
  [0.75, better],
]) {
  const yieldRate = reg * product(stages[1]);
  console.log(
    "Codes, DC clicks for five in expectation",
    Math.ceil(5 / yieldRate),
    Math.ceil(5 / (yieldRate * request)),
  );
}

// Transform every wave into a distribution of eventual D14 completions.
// Conditioning on this status leaves a D7/D14 early share. Subtract the
// paths that would stop below five, preserving correlation between cutoffs.
function gatedBand(v) {
  const thin = (d) => {
    const dist = d.map(() => 0);
    d.forEach((p, n) =>
      issues([[n, v.signup * v.d14]], n).forEach((q, j) => (dist[j] += p * q)),
    );
    near(sum(dist), 1);
    return dist;
  };
  const weekly = v.weekly.map(thin);
  const conditional = { ...v, weekly, signup: 1, d7: v.d7 / v.d14, d14: 1 };
  const full = odds(v, 9, 40);
  near(odds(conditional, 9, 40), full);
  let lost = 0,
    fail = 0;
  for (let a = 0; a < 5; a++) {
    for (let b = 0; b < 5 - a; b++) {
      const p = weekly[0][a] * weekly[1][b];
      const fallback = [fixed(a), fixed(b), ...weekly.slice(2)];
      lost += p * odds({ ...conditional, weekly: fallback }, 9, 40);
      fail += p;
    }
  }
  near(1 - fail, gate(v));
  assert.ok(lost >= 0 && lost <= fail && lost <= full + 1e-10);
  return full - lost;
}
// Private referrals are six distinct extra requests after deduplication,
// subject to the same issue cap, no referral priority or reward.
function mix(rate, start = 7, sizes = pool) {
  return sizes.map((n, i) =>
    issues([[n, rate]], intake[i], i + 1 >= start && i + 1 < start + 3 ? 2 : 0),
  );
}
const mixed = mix(0.08);
const trial = strong(mixed);
show("Six referrals W7–9 at 8%")(trial);
const missed = strong(mix(0.08, 8));
const less = strong(
  mix(0.08, 7, slices(community.map((n) => Math.floor(n * 0.75)))),
);
const lowReturn = model(mixed, better, 0.75, [0.4, 0.2]);
const chance = gatedBand(trial);
const neededMix = minUnits((n) => passes(strong(mix(n / 10000))), 1000);
console.log(
  "Joint first source passing & active band %, minimum request rate bps",
  100 * chance,
  neededMix,
);
for (const [label, v] of [
  ["Middle with six", model(mixed)],
  ["Referrals one week later", missed],
  ["Three quarters contactable", less],
  ["Lower activity", lowReturn],
  ["No referrals", strong(direct(0.8))],
  ["10% viewers with six", strong(mix(0.05))],
]) {
  report(label, v);
}
console.log(
  "Active W11 without more, cost per first ready and W10 active at $60 and $150",
  trial.active[10],
  ...[60, 150].map((s) =>
    [sum(trial.ready.slice(0, -1)), trial.active[9]].map((n) =>
      (s / n).toFixed(2),
    ),
  ),
);
// Allow one paid placement at an ideal date filling every spare place and
// ten distinct private referrals (one each). Limits hold for any fixed date.
const base = strong(direct(0.5));
const vacancies = Math.max(...base.codes.map((n, i) => intake[i] - n));
const largest =
  Math.max(base.d7, base.d7 * base.activity[0] + base.d14 - base.d7) *
  base.signup;
const upper = base.active[8] + (10 + vacancies) * largest;
console.log(
  "Best mean spare places, maximal contribution per code, upper bound W9",
  vacancies,
  largest,
  upper,
);

assert.deepEqual(community, [1503, 414]);
assert.deepEqual(editions, [3240, 1602]);
assert.equal(one((100 * 204 * 7) / (sum(community) - 240)), 85.2);
assert.equal((sum(community.map((n) => Math.floor(n * 0.75))) - 240) / 7, 171);
assert.equal(Math.ceil(240 * 0.08), 20);
assert.deepEqual(pool, [120, 120, 0, 240, 240, 240, 240, 239, 239, 239]);
assert.deepEqual(summary(model(allLinks)), [4.9, 3.3, 1.8, 0.7, 0.8]);
assert.deepEqual(
  summary(model(repeat(0.25).weekly)),
  [75.7, 50.4, 28.5, 11.2, 11.8],
);
assert.deepEqual(
  summary(strong(repeat(0.25).weekly)),
  [75.7, 56.7, 38.4, 15.1, 15.9],
);
assert.deepEqual(
  summary(strong(repeat(0.25, true).weekly)).slice(-2),
  [0.9, 0.8],
);
assert.deepEqual(summary(strong(repeat(0.5).weekly)).slice(-2), [27.9, 29.3]);
assert.deepEqual([bps, neededMix, necessary], [852, 796, 5601]);
assert.deepEqual(summary(trial), [148.7, 111.5, 75.5, 30.1, 31.5]);
assert.deepEqual(summary(model(mixed)).slice(-2), [22.3, 23.4]);
assert.deepEqual(
  [missed, less, lowReturn, base].map((v) => summary(v).slice(-2)),
  [
    [29.8, 31.9],
    [23.5, 24.2],
    [24, 24.7],
    [18.7, 19.8],
  ],
);
assert.deepEqual(
  [gate(trial), odds(trial, 9, 40), chance].map((x) => one(100 * x)),
  [94.1, 40.6, 38.4],
);
assert.deepEqual([one(trial.active[10]), one(upper)], [24.7, 27.5]);
assert.equal(60 + 90 + 100, 250);
assert.equal(15.5 * 60 + 22 * 12, 1194);
assert.equal(paidN, 864);

// A second, proposed scale screen requires 20 requests across both tests.
// When that happens at most one test can fall below its eight-code limit.
// Split into disjoint cases so the two weeks remain independent within each.
function screen(v, rate) {
  const d = issues([[120, rate]], 20);
  const short = d.slice(0, 8).map((p, k) => p * sum(d.slice(20 - k)));
  const partial = sum(short);
  const all = sum(d.map((p, k) => p * sum(d.slice(20 - k))));
  const first = short.map((x) => x / partial);
  function candidate(a, b) {
    return { ...v, weekly: [a, b, ...v.weekly.slice(2)] };
  }
  const paths = [
    [all - 2 * partial, candidate(fixed(8), fixed(8))],
    [partial, candidate(first, fixed(8))],
    [partial, candidate(fixed(8), first)],
  ];
  near(all, issues([[240, rate]], 20)[20]);
  return [
    all,
    sum(paths.map(([p, x]) => p * gate(x))),
    sum(paths.map(([p, x]) => p * gatedBand(x))),
  ];
}
const screened = screen(trial, 0.08);
console.log(
  "20 requests, both screens, both screens and both active counts",
  screened,
);
assert.deepEqual(
  screened.map((p) => one(100 * p)),
  [45.8, 44.4, 18.2],
);
assert.equal(one((100 * screened[2]) / screened[1]), 41.1);
console.log("Newsletter, community and gated growth checks passed");
