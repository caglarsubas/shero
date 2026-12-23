// Synthetic DC acquisition scenarios. Run with node, no inputs or network.
import assert from "node:assert/strict";

const weeks = 8;
const issued = {
  partners: Array(weeks).fill(8),
  organic: [4, 4, 4, 4, 2, 2, 3, 3],
  friends: [0, 0, 0, 0, 2, 2, 1, 1],
};
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const round = (x) => Number(x.toFixed(1));
const perWeek = (plan) =>
  Array.from({ length: weeks }, (_, i) =>
    sum(Object.values(plan).map((codes) => codes[i])),
  );
const codes = perWeek(issued);
assert.deepEqual(codes, Array(weeks).fill(12));

// Weekly expected counts, no rounding until display. No reactivations.
function trajectory(invitations, ready = 0.5, retained = 0.9) {
  let active = 0;
  return invitations.map((n) => {
    active = retained * active + ready * n;
    return active;
  });
}
const end = (...args) => trajectory(...args).at(-1);
const series = trajectory(codes);
assert.equal(sum(codes), 96);
assert.equal(series.findIndex((n) => n >= 30) + 1, 7);
console.log("Weekly active", series.map(round));
const active = end(codes);
for (const [channel, path] of Object.entries(issued)) {
  console.log(
    channel,
    "issued, first ready, week 8 active",
    sum(path),
    sum(path) / 2,
    round(end(path)),
  );
}
assert.ok(
  Math.abs(sum(Object.values(issued).map((c) => end(c))) - active) < 1e-8,
);
assert.equal(sum(issued.partners) / 0.25, 256);
assert.equal(sum(issued.organic) / 0.25 / 0.01, 10400);
assert.equal(sum(issued.friends) / 0.6, 10);

// Hold the offer, week and common conversion rate constant across routes.
for (const target of [30, 35, 40]) {
  const weekly = Math.ceil(target / end(Array(weeks).fill(1)));
  const visits = weekly / 0.25;
  console.log(
    "Target, weekly codes, partner reach, social views, willing sharers",
    target,
    weekly,
    visits,
    visits / 0.01,
    Math.ceil(weekly / 0.6),
  );
  let threshold = 0;
  while (end(codes, 0.5, threshold / 1000) < target) threshold++;
  console.log(
    "Required weekly retention rounded up to 0.1 point",
    threshold / 10,
  );
}
for (const rate of [0.25, 0.1]) {
  const reach = Math.ceil(60 / (rate * 0.5));
  console.log(
    "60 first ready, total audience and sends of 32",
    rate,
    reach,
    Math.ceil(reach / 32),
  );
}

function missingHosts(n) {
  return perWeek({
    ...issued,
    partners: issued.partners.map((v, i) => (i < 2 * n ? v : 0)),
  });
}
const withoutLast = missingHosts(3);
const recovery = withoutLast.map((v, i) => (i >= 6 ? v + 4 : v));
const results = [
  active,
  end(missingHosts(2)),
  end(withoutLast),
  end(recovery),
  end(codes) - end(issued.organic) / 2,
  end(codes) - end(issued.friends),
  end(codes, 0.4),
  end(codes, 0.5, 0.85),
  end([...codes, 12], 0.5, 0.85),
  end(codes, 0.4, 0.85),
];
assert.deepEqual(
  results.map(round),
  [34.2, 20.4, 26.6, 30.4, 29.7, 31.7, 27.3, 29.1, 30.7, 23.3],
);
// Four extra codes in each of the last two weeks suffice. An even split
// of only three per week would fall short.
assert.ok(end(withoutLast) + 3 * 0.5 * (1 + 0.9) < 30);
assert.equal(sum(recovery) - sum(withoutLast), 8);
assert.equal(8 / 0.25 / 0.01, 3200);
console.log("Scenario active counts", results.map(round));

const partners = 4 * 15;
const research = 10 * 9;
const reserve = 100;
assert.equal(partners + research + reserve, 250);
for (const amount of [partners, partners + research]) {
  console.log(
    "Total, per newly ready, per active",
    amount,
    (amount / (sum(codes) * 0.5)).toFixed(2),
    (amount / active).toFixed(2),
  );
}
